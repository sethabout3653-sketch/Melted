import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ExternalLink,
  Mic,
  MicOff,
  PhoneOff,
  Search,
  Send,
  Volume2,
  AudioLines,
  ChevronDown,
} from 'lucide-react';
import {
  ASSISTANT_VOICE_OPTIONS,
  generateAssistantReply,
  type AssistantMemory,
  type AssistantMessage,
  type AssistantSettings,
  type AssistantSource,
  type AssistantVoiceId,
} from '../services/localAssistantEngine';
import { StreamingSpeechPlayer, transcribeAudioBlob } from '../services/voiceStreamService';
import { smoothEase } from '../utils/animations';

type VoicePhase = 'connecting' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'muted' | 'error';

interface LiveVoiceOverlayProps {
  settings: AssistantSettings;
  memory: AssistantMemory;
  history: AssistantMessage[];
  onChangeVoice: (voiceId: AssistantVoiceId) => void;
  onUpdateMemory: (memory: AssistantMemory) => void;
  onSaveTurn: (userText: string, assistantMsg: AssistantMessage) => void;
  onClose: () => void;
}

function getSpeechRecognitionCtor(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

export const LiveVoiceOverlay: React.FC<LiveVoiceOverlayProps> = ({
  settings,
  memory,
  history,
  onChangeVoice,
  onUpdateMemory,
  onSaveTurn,
  onClose,
}) => {
  const [phase, setPhase] = useState<VoicePhase>('connecting');
  const [muted, setMuted] = useState(false);
  const [useRecorderFallback, setUseRecorderFallback] = useState<boolean>(() => !getSpeechRecognitionCtor());
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  const [liveUserText, setLiveUserText] = useState('');
  const [liveAiText, setLiveAiText] = useState('');
  const [searchingQuery, setSearchingQuery] = useState<string | null>(null);
  const [recentSources, setRecentSources] = useState<AssistantSource[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);

  const mountedRef = useRef(true);
  const phaseRef = useRef<VoicePhase>('connecting');
  const mutedRef = useRef(false);
  const historyRef = useRef<AssistantMessage[]>(history);
  const memoryRef = useRef<AssistantMemory>(memory);
  const settingsRef = useRef<AssistantSettings>(settings);

  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const finalTranscriptRef = useRef('');
  const interimTranscriptRef = useRef('');

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const vadSpeakingRef = useRef(false);
  const vadSilenceStartRef = useRef<number>(0);

  const chatAbortRef = useRef<AbortController | null>(null);
  const playerRef = useRef<StreamingSpeechPlayer | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    memoryRef.current = memory;
  }, [memory]);

  useEffect(() => {
    settingsRef.current = settings;
    playerRef.current?.setVoice(settings.voiceId);
  }, [settings]);

  const setPhaseSafe = useCallback((next: VoicePhase) => {
    phaseRef.current = next;
    if (mountedRef.current) setPhase(next);
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const stopRecognition = useCallback(() => {
    clearSilenceTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {}
    }
  }, [clearSilenceTimer]);

  const stopRecorder = useCallback((discard = false) => {
    const mr = mediaRecorderRef.current;
    if (!mr) return;
    if (discard) {
      mr.ondataavailable = null;
      mr.onstop = null;
      recordedChunksRef.current = [];
    }
    try {
      if (mr.state !== 'inactive') mr.stop();
    } catch {}
    mediaRecorderRef.current = null;
    if (mountedRef.current) setIsRecordingClip(false);
  }, []);

  const stopSpeakingAndThinking = useCallback(() => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    if (playerRef.current) {
      playerRef.current.stop();
      playerRef.current.dispose();
      playerRef.current = null;
    }
    setSearchingQuery(null);
  }, []);

  // Forward ref for cyclic startListening <-> handleUserUtterance
  const startListeningRef = useRef<() => void>(() => {});

  const handleUserUtterance = useCallback(
    async (rawUtterance: string) => {
      const utterance = rawUtterance.trim();
      if (!utterance || !mountedRef.current) {
        if (!mutedRef.current && mountedRef.current) {
          startListeningRef.current();
        }
        return;
      }

      stopRecognition();
      stopRecorder(true);
      stopSpeakingAndThinking();

      setErrorText(null);
      setLiveUserText(utterance);
      setLiveAiText('');
      setRecentSources([]);
      setSearchingQuery(null);
      setPhaseSafe('thinking');

      const controller = new AbortController();
      chatAbortRef.current = controller;

      const player = new StreamingSpeechPlayer({
        voiceId: settingsRef.current.voiceId,
        rate: 7,
        onSpeakingChange: (speaking) => {
          if (!mountedRef.current || controller.signal.aborted) return;
          if (speaking) {
            setPhaseSafe('speaking');
          }
        },
        onError: (msg) => {
          if (!mountedRef.current || controller.signal.aborted) return;
          setErrorText(msg);
        },
      });
      playerRef.current = player;

      try {
        const result = await generateAssistantReply(
          utterance,
          historyRef.current,
          settingsRef.current,
          memoryRef.current,
          controller.signal,
          {
            voiceMode: true,
            onSearching: (queries) => {
              if (!mountedRef.current || controller.signal.aborted) return;
              setSearchingQuery(queries[0] || 'the web');
            },
            onDelta: (partial) => {
              if (!mountedRef.current || controller.signal.aborted) return;
              setSearchingQuery(null);
              setLiveAiText(partial);
              // Real-time sentence-level TTS streaming as tokens arrive!
              player.pushFullText(partial);
            },
          }
        );

        if (!mountedRef.current || controller.signal.aborted) return;

        if (result.updatedMemory) {
          onUpdateMemory(result.updatedMemory);
        }

        const assistantMsg: AssistantMessage = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          role: 'assistant',
          content: result.content,
          createdAt: Date.now(),
          sources: result.sources,
          searchQueries: result.searchQueries,
          action: result.action,
        };

        setLiveAiText(result.content);
        setRecentSources(result.sources ?? []);
        onSaveTurn(utterance, assistantMsg);

        // Flush tail text into speech queue and wait for final spoken syllable
        player.flush(result.content);
        await player.waitUntilDone();

        if (!mountedRef.current || controller.signal.aborted) return;

        // Cleanly loop back to listening hands-free
        if (!mutedRef.current) {
          startListeningRef.current();
        } else {
          setPhaseSafe('muted');
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || !mountedRef.current) return;
        const msg = typeof err?.message === 'string' && err.message.trim() ? err.message.trim() : 'Connection hiccup — try speaking again.';
        setErrorText(msg);
        setPhaseSafe('listening');
        window.setTimeout(() => {
          if (mountedRef.current && !mutedRef.current && phaseRef.current === 'listening') {
            startListeningRef.current();
          }
        }, 900);
      } finally {
        if (chatAbortRef.current === controller) {
          chatAbortRef.current = null;
        }
      }
    },
    [onSaveTurn, onUpdateMemory, setPhaseSafe, stopRecognition, stopRecorder, stopSpeakingAndThinking]
  );

  // Start MediaRecorder fallback clip (used automatically if browser lacks Web SpeechRecognition)
  const startFallbackRecording = useCallback(() => {
    const stream = mediaStreamRef.current;
    if (!stream || !mountedRef.current || mutedRef.current) return;
    stopRecorder(true);

    try {
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const mr = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      recordedChunksRef.current = [];
      vadSpeakingRef.current = false;
      vadSilenceStartRef.current = 0;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      mr.onstop = async () => {
        if (!mountedRef.current) return;
        const chunks = recordedChunksRef.current.splice(0, recordedChunksRef.current.length);
        if (mountedRef.current) setIsRecordingClip(false);
        if (chunks.length === 0 || phaseRef.current === 'muted') return;

        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        if (blob.size < 1200) {
          if (!mutedRef.current && mountedRef.current) startListeningRef.current();
          return;
        }

        setPhaseSafe('transcribing');
        try {
          const text = await transcribeAudioBlob(blob);
          if (!mountedRef.current) return;
          if (text) {
            void handleUserUtterance(text);
          } else if (!mutedRef.current) {
            startListeningRef.current();
          }
        } catch (e: any) {
          if (!mountedRef.current) return;
          setErrorText(e?.message || 'Could not transcribe that — try again.');
          if (!mutedRef.current) {
            window.setTimeout(() => startListeningRef.current(), 700);
          }
        }
      };

      mediaRecorderRef.current = mr;
      mr.start(200);
      setIsRecordingClip(true);
      setPhaseSafe('listening');
    } catch {
      setErrorText('Microphone recording is unavailable in this browser.');
      setPhaseSafe('error');
    }
  }, [handleUserUtterance, setPhaseSafe, stopRecorder]);

  const startListening = useCallback(() => {
    if (!mountedRef.current) return;
    if (mutedRef.current) {
      setPhaseSafe('muted');
      return;
    }

    stopRecognition();
    stopRecorder(true);
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    setLiveUserText('');
    setErrorText(null);

    const SpeechRecCtor = getSpeechRecognitionCtor();
    if (useRecorderFallback || !SpeechRecCtor) {
      startFallbackRecording();
      return;
    }

    try {
      const rec = new SpeechRecCtor();
      rec.lang = 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        if (!mountedRef.current) return;
        setPhaseSafe('listening');
      };

      rec.onresult = (event: any) => {
        if (!mountedRef.current || phaseRef.current !== 'listening') return;
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res?.[0]?.transcript || '';
          if (res.isFinal) {
            finalPart += `${text} `;
          } else {
            interimPart += text;
          }
        }

        finalTranscriptRef.current = finalPart.trim();
        interimTranscriptRef.current = interimPart.trim();
        const combined = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
        setLiveUserText(combined);

        clearSilenceTimer();
        if (combined.length > 0) {
          // Crisp 850ms silence endpointing for natural real-time turn taking
          const delayMs = interimTranscriptRef.current ? 1050 : 720;
          silenceTimerRef.current = window.setTimeout(() => {
            const spoken = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
            if (spoken && mountedRef.current && phaseRef.current === 'listening') {
              void handleUserUtterance(spoken);
            }
          }, delayMs);
        }
      };

      rec.onerror = (event: any) => {
        if (!mountedRef.current) return;
        const code = event?.error || '';
        if (code === 'no-speech' || code === 'aborted') {
          return;
        }
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setErrorText('Microphone access was blocked. Allow mic permission to talk live.');
          setPhaseSafe('error');
          return;
        }
        // Automatically switch to MediaRecorder + fast Whisper STT if Web SpeechRecognition fails (e.g., network/iframe)
        stopRecognition();
        setUseRecorderFallback(true);
        startFallbackRecording();
      };

      rec.onend = () => {
        if (!mountedRef.current) return;
        const pending = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
        if (phaseRef.current === 'listening' && !mutedRef.current) {
          if (pending) {
            void handleUserUtterance(pending);
          } else {
            // Browser auto-stopped idle recognition — restart seamlessly
            window.setTimeout(() => {
              if (mountedRef.current && phaseRef.current === 'listening' && !mutedRef.current) {
                startListeningRef.current();
              }
            }, 180);
          }
        }
      };

      recognitionRef.current = rec;
      rec.start();
      setPhaseSafe('listening');
    } catch {
      setUseRecorderFallback(true);
      startFallbackRecording();
    }
  }, [clearSilenceTimer, handleUserUtterance, setPhaseSafe, startFallbackRecording, stopRecognition, stopRecorder, useRecorderFallback]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // Initialize microphone stream + Web Audio analyser + animation loop
  useEffect(() => {
    mountedRef.current = true;
    let active = true;

    const initMic = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;

        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.78;
          source.connect(analyser);
          micAudioCtxRef.current = ctx;
          micAnalyserRef.current = analyser;
          micDataRef.current = new Uint8Array(analyser.frequencyBinCount);
        }

        startListeningRef.current();
      } catch {
        if (!active) return;
        setErrorText('Could not access your microphone. Check browser permissions and try again.');
        setPhaseSafe('error');
      }
    };

    void initMic();

    // Smooth 60fps amplitude loop for organic orb reaction + fallback VAD endpointing
    const tick = () => {
      if (!active) return;
      let level = 0;

      if (phaseRef.current === 'speaking' && playerRef.current) {
        level = playerRef.current.getOutputLevel();
      } else if (phaseRef.current === 'listening' && !mutedRef.current && micAnalyserRef.current && micDataRef.current) {
        try {
          micAnalyserRef.current.getByteTimeDomainData(micDataRef.current);
          let sum = 0;
          for (let i = 0; i < micDataRef.current.length; i++) {
            const v = (micDataRef.current[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / micDataRef.current.length);
          level = Math.min(1, rms * 5.2);

          // Automatic VAD endpointing when using MediaRecorder fallback
          if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            if (level > 0.14) {
              vadSpeakingRef.current = true;
              vadSilenceStartRef.current = 0;
            } else if (vadSpeakingRef.current) {
              if (!vadSilenceStartRef.current) {
                vadSilenceStartRef.current = performance.now();
              } else if (performance.now() - vadSilenceStartRef.current > 950) {
                vadSpeakingRef.current = false;
                vadSilenceStartRef.current = 0;
                stopRecorder(false);
              }
            }
          }
        } catch {}
      }

      setAudioLevel((prev) => prev * 0.62 + level * 0.38);
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      active = false;
      mountedRef.current = false;
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      stopRecognition();
      stopRecorder(true);
      stopSpeakingAndThinking();
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      if (micAudioCtxRef.current) {
        void micAudioCtxRef.current.close().catch(() => {});
        micAudioCtxRef.current = null;
      }
    };
  }, [setPhaseSafe, stopRecognition, stopRecorder, stopSpeakingAndThinking]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);

    if (nextMuted) {
      stopRecognition();
      stopRecorder(true);
      if (phaseRef.current === 'listening') {
        setPhaseSafe('muted');
      }
    } else if (phaseRef.current === 'muted' || phaseRef.current === 'error') {
      startListeningRef.current();
    }
  }, [setPhaseSafe, stopRecognition, stopRecorder]);

  const handleOrbTap = useCallback(() => {
    if (phaseRef.current === 'speaking' || phaseRef.current === 'thinking') {
      // Instant barge-in / interrupt!
      stopSpeakingAndThinking();
      if (mutedRef.current) {
        mutedRef.current = false;
        setMuted(false);
      }
      startListeningRef.current();
      return;
    }
    if (phaseRef.current === 'listening') {
      if (useRecorderFallback && isRecordingClip) {
        stopRecorder(false);
        return;
      }
      const spoken = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
      if (spoken) {
        void handleUserUtterance(spoken);
      }
      return;
    }
    if (phaseRef.current === 'muted' || phaseRef.current === 'error') {
      mutedRef.current = false;
      setMuted(false);
      startListeningRef.current();
    }
  }, [handleUserUtterance, isRecordingClip, stopRecorder, stopSpeakingAndThinking, useRecorderFallback]);

  // Spacebar shortcut to interrupt or send immediately, Escape to hang up
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.code === 'Space' && !voiceMenuOpen) {
        e.preventDefault();
        handleOrbTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleOrbTap, onClose, voiceMenuOpen]);

  const currentVoice = ASSISTANT_VOICE_OPTIONS.find((v) => v.id === settings.voiceId) ?? ASSISTANT_VOICE_OPTIONS[0];

  const statusLabel = (() => {
    if (errorText) return errorText;
    switch (phase) {
      case 'connecting':
        return 'Connecting microphone...';
      case 'listening':
        return useRecorderFallback
          ? 'Listening — speak naturally or tap the orb to send'
          : 'Listening — speak naturally';
      case 'transcribing':
        return 'Processing speech...';
      case 'thinking':
        return searchingQuery ? `Searching Google for "${searchingQuery}"...` : `${settings.name} is thinking...`;
      case 'speaking':
        return `${settings.name} is speaking — tap orb to interrupt`;
      case 'muted':
        return 'Microphone muted';
      case 'error':
        return 'Microphone unavailable';
    }
  })();

  const orbScale = 1 + audioLevel * 0.28;
  const ringScale = 1.12 + audioLevel * 0.55;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: smoothEase }}
      className="absolute inset-0 z-[120] flex flex-col bg-white/95 dark:bg-[#0b0d12]/96 backdrop-blur-2xl select-none"
    >
      {/* Top Bar */}
      <div className="shrink-0 h-16 px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] flex items-center justify-center text-slate-800 dark:text-slate-100">
            <AudioLines className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {settings.name} · Live Voice
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {currentVoice.label} · Real Voice
            </div>
          </div>
        </div>

        {/* Voice Switcher */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setVoiceMenuOpen((v) => !v)}
            className="press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
            <span>{currentVoice.label}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-60" />
          </button>

          <AnimatePresence>
            {voiceMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: smoothEase }}
                className="absolute right-0 top-10 w-56 p-1.5 rounded-2xl bg-white dark:bg-[#161922] border border-slate-200/80 dark:border-white/[0.1] shadow-2xl z-30"
              >
                {ASSISTANT_VOICE_OPTIONS.map((v) => {
                  const active = v.id === settings.voiceId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        onChangeVoice(v.id);
                        setVoiceMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-[var(--brand-blue)] text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold">{v.label}</div>
                        <div className={`text-[10.5px] ${active ? 'text-white/80' : 'text-slate-400'}`}>
                          {v.vibe}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Center Stage: Organic Voice Orb + Live Transcript */}
      <div className="flex-1 flex flex-col items-center justify-center px-5 pb-4 min-h-0 overflow-y-auto">
        <div className="relative flex items-center justify-center my-4">
          {/* Outer Reactive Halo */}
          <motion.div
            animate={{
              scale: phase === 'thinking' ? [1.08, 1.24, 1.08] : ringScale,
              opacity: phase === 'muted' || phase === 'error' ? 0.12 : 0.32 + audioLevel * 0.4,
            }}
            transition={
              phase === 'thinking'
                ? { duration: 1.5, repeat: Infinity, ease: 'easeInOut' }
                : { type: 'spring', stiffness: 260, damping: 22 }
            }
            className={`absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full blur-2xl pointer-events-none ${
              phase === 'speaking'
                ? 'bg-sky-400/50 dark:bg-sky-500/40'
                : phase === 'thinking'
                ? 'bg-indigo-400/45 dark:bg-indigo-500/40'
                : phase === 'listening'
                ? 'bg-emerald-400/40 dark:bg-emerald-500/35'
                : 'bg-slate-400/30'
            }`}
          />

          {/* Interactive Voice Sphere */}
          <motion.button
            type="button"
            onClick={handleOrbTap}
            aria-label={
              phase === 'speaking'
                ? 'Tap to interrupt'
                : phase === 'listening'
                ? 'Tap to send speech'
                : 'Tap to resume listening'
            }
            animate={{
              scale: phase === 'thinking' ? [0.97, 1.04, 0.97] : orbScale,
            }}
            transition={
              phase === 'thinking'
                ? { duration: 1.3, repeat: Infinity, ease: 'easeInOut' }
                : { type: 'spring', stiffness: 320, damping: 20 }
            }
            className={`relative w-36 h-36 sm:w-44 sm:h-44 rounded-full flex items-center justify-center shadow-2xl cursor-pointer transition-colors duration-300 ${
              phase === 'speaking'
                ? 'bg-gradient-to-br from-sky-400 via-[var(--brand-blue)] to-indigo-500 text-white shadow-sky-500/30'
                : phase === 'thinking' || phase === 'transcribing'
                ? 'bg-gradient-to-br from-indigo-400 via-blue-500 to-sky-500 text-white shadow-indigo-500/25'
                : phase === 'listening'
                ? 'bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 dark:from-white dark:via-slate-100 dark:to-slate-200 text-white dark:text-slate-950 shadow-slate-900/20'
                : 'bg-slate-200 dark:bg-white/[0.1] text-slate-500 dark:text-slate-400'
            }`}
          >
            {/* Dynamic Waveform Bars inside Sphere */}
            <div className="flex items-center justify-center gap-1.5 h-12">
              {[0.55, 0.9, 1.15, 0.85, 0.6].map((weight, idx) => {
                const barH =
                  phase === 'muted' || phase === 'error'
                    ? 8
                    : phase === 'thinking' || phase === 'transcribing'
                    ? 14
                    : Math.max(10, Math.min(46, 12 + audioLevel * 44 * weight));
                return (
                  <motion.span
                    key={idx}
                    animate={
                      phase === 'thinking' || phase === 'transcribing'
                        ? { height: [10, 24 * weight, 10] }
                        : { height: barH }
                    }
                    transition={
                      phase === 'thinking' || phase === 'transcribing'
                        ? { duration: 0.8, repeat: Infinity, delay: idx * 0.1, ease: 'easeInOut' }
                        : { duration: 0.08 }
                    }
                    className="w-1.5 rounded-full bg-current opacity-90"
                  />
                );
              })}
            </div>
          </motion.button>
        </div>

        {/* Status Caption */}
        <div className="mt-5 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          {searchingQuery && <Search className="w-3.5 h-3.5 text-[var(--brand-blue)] animate-pulse" />}
          <span>{statusLabel}</span>
        </div>

        {/* Live Captions Area */}
        <div className="mt-5 w-full max-w-xl text-center space-y-3 min-h-[112px]">
          {liveUserText && (
            <motion.p
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-sm sm:text-[15px] font-medium text-slate-500 dark:text-slate-400 leading-relaxed"
            >
              “{liveUserText}”
            </motion.p>
          )}

          {liveAiText && (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-base sm:text-lg font-medium text-slate-900 dark:text-white leading-relaxed line-clamp-5"
            >
              {liveAiText}
            </motion.p>
          )}

          {recentSources.length > 0 && (
            <div className="pt-1 flex flex-wrap items-center justify-center gap-1.5">
              {recentSources.slice(0, 3).map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.09] text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-colors"
                >
                  <span className="max-w-[160px] truncate">{src.title}</span>
                  <ExternalLink className="w-2.5 h-2.5 opacity-60 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Call Controls */}
      <div className="shrink-0 pb-7 pt-3 px-4 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          className={`press w-13 h-13 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            muted
              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
              : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-800 dark:text-white'
          }`}
        >
          {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {phase === 'listening' && (liveUserText.trim().length > 0 || (useRecorderFallback && isRecordingClip)) && (
          <button
            type="button"
            onClick={handleOrbTap}
            aria-label="Send now"
            className="press h-13 px-5 rounded-full bg-[var(--brand-blue)] hover:opacity-95 text-white text-sm font-semibold inline-flex items-center gap-2 transition-opacity cursor-pointer shadow-lg shadow-blue-500/20"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        )}

        {(phase === 'speaking' || phase === 'thinking') && (
          <button
            type="button"
            onClick={handleOrbTap}
            className="press h-13 px-5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center gap-2 transition-opacity cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>Interrupt</span>
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="End live voice"
          className="press w-13 h-13 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-500/25 transition-colors cursor-pointer"
        >
          <PhoneOff className="w-5 h-5" />
        </button>
      </div>
    </motion.div>
  );
};
