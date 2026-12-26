import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  ArrowUp,
  AudioLines,
  Check,
  Copy,
  ExternalLink,
  Globe,
  MessageCircle,
  PanelLeft,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppTab } from './AppSidebar';
import { LiveVoiceOverlay } from './LiveVoiceOverlay';
import { BorderBeam } from './magicui/border-beam';
import { autoFormatCodeBlocks } from '../utils/assistantCodeFormat';
import {
  ASSISTANT_VOICE_OPTIONS,
  DEFAULT_ASSISTANT_SETTINGS,
  PERSONALITY_PROFILES,
  generateAssistantReply,
  loadAssistantMemory,
  loadAssistantSettings,
  loadAssistantThreads,
  saveAssistantMemory,
  saveAssistantSettings,
  saveAssistantThreads,
  type AssistantMemory,
  type AssistantMessage,
  type AssistantPacing,
  type AssistantPersonality,
  type AssistantSettings,
  type AssistantThread,
  type AssistantTone,
  type AssistantVoiceId,
} from '../services/localAssistantEngine';
import { StreamingSpeechPlayer } from '../services/voiceStreamService';
import { gentleSpring, smoothEase } from '../utils/animations';

interface AssistantViewProps {
  onNavigateTab?: (tab: AppTab) => void;
}

const STARTER_PROMPTS = [
  "What's trending in tech news today?",
  'Check the latest NBA scores',
  'Help me pick a good movie tonight',
  'Help me debug a piece of code',
];

const TONE_OPTIONS: { id: AssistantTone; label: string }[] = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'direct', label: 'Direct' },
  { id: 'casual', label: 'Casual' },
  { id: 'concise', label: 'Concise' },
];

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean.length > 36 ? `${clean.slice(0, 36)}…` : clean || 'New chat';
}

const CodeBlock: React.FC<{ children?: React.ReactNode; className?: string }> = ({ children, className }) => {
  const [copied, setCopied] = useState(false);
  const code = String(children ?? '').replace(/\n$/, '');
  const langMatch = /language-([a-zA-Z0-9_-]+)/.exec(className || '');
  const isBlock = Boolean(langMatch) || code.includes('\n');

  if (!isBlock) {
    return (
      <code className="px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/[0.1] text-[0.9em] font-mono">
        {children}
      </code>
    );
  }

  const label = langMatch?.[1] || 'code';

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-slate-200/80 dark:border-white/[0.1] bg-[#0d1117] text-slate-100 shadow-sm">
      <div className="flex items-center justify-between px-3 py-1.5 bg-white/[0.04] border-b border-white/[0.07]">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code).catch(() => {});
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          }}
          className="px-2 py-0.5 rounded-md bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-medium text-white/90 inline-flex items-center gap-1 transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const AssistantView: React.FC<AssistantViewProps> = ({ onNavigateTab }) => {
  const [threads, setThreads] = useState<AssistantThread[]>(() => loadAssistantThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => {
    const saved = loadAssistantThreads();
    return saved[0]?.id ?? null;
  });
  const [settings, setSettings] = useState<AssistantSettings>(() => loadAssistantSettings());
  const [memory, setMemory] = useState<AssistantMemory>(() => loadAssistantMemory());
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [searchingQueries, setSearchingQueries] = useState<string[] | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState(settings.name);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const delayTimerRef = useRef<number | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);
  const msgPlayerRef = useRef<StreamingSpeechPlayer | null>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;
  const messages = activeThread?.messages ?? [];

  useEffect(() => {
    saveAssistantThreads(threads);
  }, [threads]);

  useEffect(() => {
    saveAssistantSettings(settings);
    setDraftName(settings.name);
  }, [settings]);

  useEffect(() => {
    saveAssistantMemory(memory);
  }, [memory]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: streamingText ? 'auto' : 'smooth', block: 'end' });
  }, [messages.length, isThinking, streamingText]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [settingsOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (delayTimerRef.current !== null) window.clearTimeout(delayTimerRef.current);
      msgPlayerRef.current?.dispose();
      msgPlayerRef.current = null;
    };
  }, []);

  const stopMessageSpeech = useCallback(() => {
    if (msgPlayerRef.current) {
      msgPlayerRef.current.dispose();
      msgPlayerRef.current = null;
    }
    setSpeakingMsgId(null);
  }, []);

  const handleToggleSpeakMessage = useCallback(
    (msgId: string, text: string) => {
      if (speakingMsgId === msgId) {
        stopMessageSpeech();
        return;
      }
      stopMessageSpeech();
      setTtsError(null);
      const player = new StreamingSpeechPlayer({
        voiceId: settings.voiceId,
        rate: 6,
        onSpeakingChange: (speaking) => {
          if (!speaking && msgPlayerRef.current === player) {
            setSpeakingMsgId(null);
          }
        },
        onError: (errMsg) => {
          setTtsError(errMsg);
          setSpeakingMsgId(null);
        },
      });
      msgPlayerRef.current = player;
      setSpeakingMsgId(msgId);
      player.speakNow(text);
    },
    [settings.voiceId, speakingMsgId, stopMessageSpeech]
  );

  const handleSaveVoiceTurn = useCallback(
    (userText: string, assistantMsg: AssistantMessage) => {
      const targetId = activeThreadId ?? createId();
      const userMsg: AssistantMessage = {
        id: createId(),
        role: 'user',
        content: userText,
        createdAt: Date.now() - 1,
      };
      setActiveThreadId(targetId);
      setThreads((prev) => {
        const existing = prev.find((t) => t.id === targetId);
        if (existing) {
          return prev
            .map((t) =>
              t.id === targetId
                ? { ...t, messages: [...t.messages, userMsg, assistantMsg], updatedAt: Date.now() }
                : t
            )
            .sort((a, b) => b.updatedAt - a.updatedAt);
        }
        return [
          { id: targetId, title: makeTitle(userText), messages: [userMsg, assistantMsg], updatedAt: Date.now() },
          ...prev,
        ];
      });
    },
    [activeThreadId]
  );

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    stopMessageSpeech();
    setStreamingText('');
    setSearchingQueries(null);
    setIsThinking(false);
  }, [stopMessageSpeech]);

  const openLiveVoice = useCallback(() => {
    stopGeneration();
    stopMessageSpeech();
    setSettingsOpen(false);
    setLiveVoiceOpen(true);
  }, [stopGeneration, stopMessageSpeech]);

  const startNewChat = useCallback(() => {
    stopGeneration();
    setActiveThreadId(null);
    setInput('');
    setSidebarOpen(false);
    window.setTimeout(() => textareaRef.current?.focus(), 40);
  }, [stopGeneration]);

  const deleteThread = useCallback(
    (id: string) => {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (activeThreadId === id) {
          setActiveThreadId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeThreadId]
  );

  const sendMessage = useCallback(
    async (rawText: string, overrideThreadId?: string, baseHistory?: AssistantMessage[]) => {
      const text = rawText.trim();
      if (!text || isThinking) return;

      const targetId = overrideThreadId ?? activeThreadId ?? createId();
      const userMsg: AssistantMessage = {
        id: createId(),
        role: 'user',
        content: text,
        createdAt: Date.now(),
      };
      const priorMessages = baseHistory ?? (threads.find((t) => t.id === targetId)?.messages ?? []);
      const nextHistory = [...priorMessages, userMsg];

      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      setActiveThreadId(targetId);
      setThreads((prev) => {
        const existing = prev.find((t) => t.id === targetId);
        if (existing) {
          return prev
            .map((t) => (t.id === targetId ? { ...t, messages: nextHistory, updatedAt: Date.now() } : t))
            .sort((a, b) => b.updatedAt - a.updatedAt);
        }
        return [{ id: targetId, title: makeTitle(text), messages: nextHistory, updatedAt: Date.now() }, ...prev];
      });

      setIsThinking(true);
      setStreamingText('');
      setSearchingQueries(null);
      setTtsError(null);
      stopMessageSpeech();
      const controller = new AbortController();
      abortRef.current = controller;

      const botMsgId = createId();
      let liveSpeechPlayer: StreamingSpeechPlayer | null = null;
      if (settings.autoSpeak) {
        const player = new StreamingSpeechPlayer({
          voiceId: settings.voiceId,
          rate: 6,
          onSpeakingChange: (speaking) => {
            if (msgPlayerRef.current === player) {
              setSpeakingMsgId(speaking ? botMsgId : null);
            }
          },
          onError: (errMsg) => {
            if (msgPlayerRef.current === player) {
              setTtsError(errMsg);
              setSpeakingMsgId(null);
            }
          },
        });
        msgPlayerRef.current = player;
        liveSpeechPlayer = player;
      }

      try {
        const result = await generateAssistantReply(text, priorMessages, settings, memory, controller.signal, {
          onDelta: (partial) => {
            if (!controller.signal.aborted) {
              setStreamingText(partial);
              liveSpeechPlayer?.pushFullText(partial);
            }
          },
          onSearching: (queries) => {
            if (!controller.signal.aborted) {
              setSearchingQueries(queries);
            }
          },
        });
        if (controller.signal.aborted) {
          liveSpeechPlayer?.dispose();
          if (liveSpeechPlayer && msgPlayerRef.current === liveSpeechPlayer) {
            msgPlayerRef.current = null;
          }
          return;
        }

        if (result.updatedMemory) {
          setMemory(result.updatedMemory);
        }

        const botMsg: AssistantMessage = {
          id: botMsgId,
          role: 'assistant',
          content: result.content,
          createdAt: Date.now(),
          sources: result.sources,
          searchQueries: result.searchQueries,
          followUps: result.followUps,
          action: result.action,
          topic: result.topic,
        };

        setStreamingText('');
        setSearchingQueries(null);
        setThreads((prev) =>
          prev
            .map((t) => (t.id === targetId ? { ...t, messages: [...nextHistory, botMsg], updatedAt: Date.now() } : t))
            .sort((a, b) => b.updatedAt - a.updatedAt)
        );
        liveSpeechPlayer?.flush(result.content);
      } catch (err: any) {
        if (liveSpeechPlayer && msgPlayerRef.current === liveSpeechPlayer) {
          liveSpeechPlayer.dispose();
          msgPlayerRef.current = null;
          setSpeakingMsgId(null);
        }
        if (err?.name !== 'AbortError') {
          const detail = typeof err?.message === 'string' && err.message.trim() ? err.message.trim() : '';
          const errMsg: AssistantMessage = {
            id: createId(),
            role: 'assistant',
            content: detail
              ? `couldn't get that through right now (${detail}). try sending it again.`
              : "something cut that off — try sending it again.",
            createdAt: Date.now(),
          };
          setStreamingText('');
          setSearchingQueries(null);
          setThreads((prev) =>
            prev.map((t) => (t.id === targetId ? { ...t, messages: [...nextHistory, errMsg], updatedAt: Date.now() } : t))
          );
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setStreamingText('');
        setSearchingQueries(null);
        setIsThinking(false);
      }
    },
    [activeThreadId, isThinking, memory, settings, stopMessageSpeech, threads]
  );

  const handleRegenerate = useCallback(
    (assistantIndex: number) => {
      if (!activeThread || isThinking) return;
      const prevUserIdx = assistantIndex - 1;
      if (prevUserIdx < 0 || activeThread.messages[prevUserIdx]?.role !== 'user') return;
      const prompt = activeThread.messages[prevUserIdx].content;
      const prior = activeThread.messages.slice(0, prevUserIdx);
      void sendMessage(prompt, activeThread.id, prior);
    },
    [activeThread, isThinking, sendMessage]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(180, e.target.scrollHeight)}px`;
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1400);
  };

  const threadListContent = (
    <div className="flex flex-col h-full">
      <div className="p-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={startNewChat}
          className="press flex-1 flex items-center justify-center gap-2 px-3.5 py-2 rounded-full bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-[13px] font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New chat</span>
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close history"
          className="lg:hidden p-2 rounded-full text-zinc-500 hover:bg-black/[0.05] dark:text-zinc-400 dark:hover:bg-white/[0.07] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {threads.length === 0 ? (
          <p className="px-3 py-6 text-xs text-slate-400 dark:text-slate-500 text-center">No chats yet</p>
        ) : (
          threads.map((t) => {
            const active = t.id === activeThreadId;
            return (
              <div
                key={t.id}
                className={`group flex items-center gap-1 rounded-full px-3 py-2 transition-colors cursor-pointer ${
                  active
                    ? 'bg-black/[0.065] dark:bg-white/[0.09] text-zinc-950 dark:text-white font-medium'
                    : 'text-zinc-600 hover:bg-black/[0.04] dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-200'
                }`}
                onClick={() => {
                  stopGeneration();
                  setActiveThreadId(t.id);
                  setSidebarOpen(false);
                }}
              >
                <span className="flex-1 truncate text-[13px]">{t.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteThread(t.id);
                  }}
                  aria-label="Delete chat"
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-[opacity,color,background-color] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex min-h-0 h-full w-full relative overflow-hidden">
      {/* Desktop Chat History Rail */}
      <aside className="hidden xl:flex flex-col w-[240px] shrink-0 bg-[#f9f9fb] dark:bg-[#0c0c0e]">
        {threadListContent}
      </aside>

      {/* Mobile / Compact Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: smoothEase }}
            className="xl:hidden fixed inset-0 z-[200]"
          >
            <div onClick={() => setSidebarOpen(false)} className="absolute inset-0 bg-black/55" />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={gentleSpring}
              className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-[#f9f9fb] dark:bg-[#0c0c0e] shadow-2xl"
            >
              {threadListContent}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Conversation Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full bg-white dark:bg-[#09090b]">
        {/* Top Bar */}
        <header className="h-14 shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white dark:bg-[#09090b]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Chat history"
              className="xl:hidden press w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.07] cursor-pointer shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <div className="w-8 h-8 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-800 dark:text-slate-100 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
                {settings.name}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                {`${PERSONALITY_PROFILES.find((p) => p.id === settings.personality)?.label || 'Chill'} · Personal AI`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0" ref={settingsRef}>
            <button
              type="button"
              onClick={() => {
                if (speakingMsgId) {
                  stopMessageSpeech();
                  return;
                }
                setSettings((prev) => ({ ...prev, autoSpeak: !prev.autoSpeak }));
                setTtsError(null);
              }}
              aria-label={speakingMsgId ? 'Stop speaking' : settings.autoSpeak ? 'Mute auto-speak' : 'Enable auto-speak'}
              title={speakingMsgId ? 'Stop speaking' : settings.autoSpeak ? 'Auto-speak on' : 'Auto-speak off'}
              className={`press w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                speakingMsgId || settings.autoSpeak
                  ? 'bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] hover:bg-[var(--brand-blue)]/25'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.07]'
              }`}
            >
              {settings.autoSpeak || speakingMsgId ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={openLiveVoice}
              aria-label="Start live voice chat"
              className="press h-9 px-4 rounded-full bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <AudioLines className="w-3.5 h-3.5" />
              <span>Live Voice</span>
            </button>
            <button
              type="button"
              onClick={startNewChat}
              aria-label="New chat"
              title="New chat"
              className="xl:hidden press w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.07] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                aria-label="Assistant settings"
                className={`press w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  settingsOpen
                    ? 'bg-slate-900/[0.08] dark:bg-white/[0.1] text-slate-950 dark:text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.07]'
                }`}
              >
                <Settings2 className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {settingsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: smoothEase }}
                    className="frost-popover absolute right-0 top-11 w-80 p-4 rounded-2xl z-50 space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Assistant name
                      </label>
                      <input
                        type="text"
                        value={draftName}
                        maxLength={32}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => {
                          const clean = draftName.trim() || DEFAULT_ASSISTANT_SETTINGS.name;
                          setSettings((prev) => ({ ...prev, name: clean }));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const clean = draftName.trim() || DEFAULT_ASSISTANT_SETTINGS.name;
                            setSettings((prev) => ({ ...prev, name: clean }));
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Personality
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {PERSONALITY_PROFILES.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSettings((prev) => ({ ...prev, personality: p.id as AssistantPersonality }))}
                            title={p.tagline}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                              settings.personality === p.id
                                ? 'bg-[var(--brand-blue)] text-white'
                                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      {settings.personality === 'custom' && (
                        <input
                          type="text"
                          value={settings.customPersonality}
                          maxLength={120}
                          onChange={(e) => setSettings((prev) => ({ ...prev, customPersonality: e.target.value }))}
                          placeholder="Describe your vibe (e.g. hype gamer)"
                          className="mt-2 w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[var(--brand-blue)]"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Reply style
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {TONE_OPTIONS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSettings((prev) => ({ ...prev, tone: t.id }))}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                              settings.tone === t.id
                                ? 'bg-[var(--brand-blue)] text-white'
                                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Speaking voice ({ASSISTANT_VOICE_OPTIONS.length})
                        </label>
                        <button
                          type="button"
                          onClick={() => setSettings((prev) => ({ ...prev, autoSpeak: !prev.autoSpeak }))}
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                            settings.autoSpeak
                              ? 'bg-[var(--brand-blue)]/15 text-[var(--brand-blue)]'
                              : 'bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {settings.autoSpeak ? 'Auto-speak on' : 'Auto-speak off'}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pr-0.5">
                        {ASSISTANT_VOICE_OPTIONS.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              setSettings((prev) => ({
                                ...prev,
                                voiceId: v.id as AssistantVoiceId,
                              }));
                            }}
                            title={v.vibe}
                            className={`p-2 rounded-xl text-left transition-colors cursor-pointer border ${
                              settings.voiceId === v.id
                                ? 'bg-[var(--brand-blue)] text-white border-transparent shadow-sm'
                                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 border-slate-200/60 dark:border-white/[0.06] hover:bg-slate-200/70 dark:hover:bg-white/[0.1]'
                            }`}
                          >
                            <div className="text-xs font-semibold truncate">{v.label}</div>
                            <div className={`text-[10.5px] truncate mt-0.5 ${settings.voiceId === v.id ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                              {v.vibe}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Response pacing
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['natural', 'instant'] as AssistantPacing[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setSettings((prev) => ({ ...prev, pacing: p }))}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                              settings.pacing === p
                                ? 'bg-[var(--brand-blue)] text-white'
                                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]'
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(memory.userName || memory.notes.length > 0) && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {memory.notes.length + (memory.userName ? 1 : 0)} saved memory item(s)
                        </span>
                        <button
                          type="button"
                          onClick={() => setMemory({ notes: [] })}
                          className="text-xs font-medium text-rose-500 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-6">
          <div className="max-w-3xl mx-auto">
            {ttsError && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-3">
                <span>{ttsError}</span>
                <button
                  type="button"
                  onClick={() => setTtsError(null)}
                  className="font-semibold hover:underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
            {messages.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: smoothEase }}
                className="min-h-[56vh] flex flex-col items-center justify-center text-center px-2"
              >
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  {memory.userName ? `yo ${memory.userName}, what's up?` : `what's on your mind?`}
                </h2>
                <p className="mt-2.5 text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
                  Ask {settings.name} anything, search Google live, or just talk.
                </p>
                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="press text-left px-4 py-3 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] hover:bg-slate-50 dark:hover:bg-white/[0.07] text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </motion.div>
            ) : (
              <div className="space-y-5 pb-4">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: smoothEase }}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`max-w-[88%] sm:max-w-[82%] ${isUser ? '' : 'w-full'}`}>
                        {isUser ? (
                          <div className="inline-block rounded-2xl rounded-br-md px-4 py-2.5 bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-[14.5px] leading-relaxed whitespace-pre-wrap break-words shadow-xs">
                            {msg.content}
                          </div>
                        ) : (
                          <div className="group space-y-2">
                            <div className="text-[14.5px] leading-relaxed text-slate-800 dark:text-slate-100 prose prose-sm sm:prose-base dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-headings:my-2 prose-a:text-[var(--brand-blue)]">
                              <ReactMarkdown
                                remarkPlugins={[remarkMath]}
                                rehypePlugins={[rehypeKatex]}
                                components={{
                                  code: ({ className, children }) => (
                                    <CodeBlock className={className}>{children}</CodeBlock>
                                  ),
                                  a: ({ href, children }) => (
                                    <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                                      {children}
                                    </a>
                                  ),
                                }}
                              >
                                {autoFormatCodeBlocks(msg.content)}
                              </ReactMarkdown>
                            </div>

                            {msg.action && onNavigateTab && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => onNavigateTab(msg.action!.tab)}
                                  className="press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                                >
                                  <span>{msg.action.label}</span>
                                </button>
                              </div>
                            )}

                            {msg.sources && msg.sources.length > 0 && (
                              <div className="pt-2 space-y-2">
                                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <Search className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />
                                    <span className="truncate">
                                      {msg.searchQueries && msg.searchQueries.length > 0
                                        ? `Google Search · ${msg.searchQueries[0]}`
                                        : `Google Search results (${msg.sources.length})`}
                                    </span>
                                  </div>
                                  {msg.searchQueries && msg.searchQueries.length > 0 && (
                                    <a
                                      href={`https://www.google.com/search?q=${encodeURIComponent(msg.searchQueries[0])}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-[var(--brand-blue)] transition-colors shrink-0"
                                    >
                                      <span>Open on Google</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {msg.sources.map((src) => {
                                    let host = src.domain || '';
                                    if (!host) {
                                      try {
                                        host = new URL(src.url).hostname.replace(/^www\./i, '');
                                      } catch {
                                        host = '';
                                      }
                                    }
                                    const showFavicon = host && !host.includes('vertexaisearch.cloud.google.com') && host.includes('.');
                                    return (
                                      <a
                                        key={src.url}
                                        href={src.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="group/src flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/80 hover:bg-slate-100/90 dark:bg-white/[0.03] dark:hover:bg-white/[0.07] transition-colors"
                                      >
                                        <div className="w-6 h-6 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-center shrink-0 mt-0.5 overflow-hidden">
                                          {showFavicon ? (
                                            <img
                                              src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`}
                                              alt=""
                                              className="w-3.5 h-3.5 object-contain"
                                              loading="lazy"
                                            />
                                          ) : (
                                            <Globe className="w-3.5 h-3.5 text-slate-400" />
                                          )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-center justify-between gap-1.5">
                                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover/src:text-[var(--brand-blue)] truncate transition-colors">
                                              {src.title}
                                            </span>
                                            <ExternalLink className="w-3 h-3 shrink-0 text-slate-400 opacity-60 group-hover/src:opacity-100" />
                                          </div>
                                          {host && host !== src.title && (
                                            <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                              {host}
                                            </div>
                                          )}
                                          {src.snippet && (
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 leading-snug">
                                              {src.snippet}
                                            </p>
                                          )}
                                        </div>
                                      </a>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {msg.followUps && msg.followUps.length > 0 && idx === messages.length - 1 && !isThinking && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {msg.followUps.map((f) => (
                                  <button
                                    key={f}
                                    type="button"
                                    onClick={() => void sendMessage(f)}
                                    className="press px-3 py-1 rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                  >
                                    {f}
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity pt-0.5">
                              <button
                                type="button"
                                onClick={() => handleToggleSpeakMessage(msg.id, msg.content)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                                  speakingMsgId === msg.id
                                    ? 'text-[var(--brand-blue)] bg-[var(--brand-blue)]/10'
                                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                {speakingMsgId === msg.id ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                                <span>{speakingMsgId === msg.id ? 'Stop' : 'Speak'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-white/[0.06] cursor-pointer"
                              >
                                {copiedId === msg.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegenerate(idx)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-white/[0.06] cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Retry</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}

                {isThinking && (
                  <div className="space-y-2 max-w-[88%] sm:max-w-[82%]">
                    {searchingQueries !== null && (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] text-xs font-medium text-slate-600 dark:text-slate-300">
                        <Search className="w-3.5 h-3.5 text-[var(--brand-blue)] animate-pulse shrink-0" />
                        <span className="truncate max-w-[260px] sm:max-w-md">
                          {searchingQueries.length > 0
                            ? `Searching Google for "${searchingQueries[0]}"...`
                            : 'Searching Google...'}
                        </span>
                      </div>
                    )}

                    {streamingText ? (
                      <div className="text-[14.5px] leading-relaxed text-slate-800 dark:text-slate-100 prose prose-sm sm:prose-base dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-headings:my-2 prose-a:text-[var(--brand-blue)]">
                        <ReactMarkdown
                          remarkPlugins={[remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                          components={{
                            code: ({ className, children }) => (
                              <CodeBlock className={className}>{children}</CodeBlock>
                            ),
                            a: ({ href, children }) => (
                              <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                                {children}
                              </a>
                            ),
                          }}
                        >
                          {autoFormatCodeBlocks(streamingText)}
                        </ReactMarkdown>
                      </div>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.14, ease: smoothEase }}
                        className="flex items-center gap-1.5 py-2"
                        aria-label="Thinking"
                      >
                        {[0, 1, 2].map((i) => (
                          <motion.span
                            key={i}
                            className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500"
                            animate={{ opacity: [0.35, 1, 0.35], y: [0, -3, 0] }}
                            transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' }}
                          />
                        ))}
                      </motion.div>
                    )}
                  </div>
                )}
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="shrink-0 px-4 sm:px-6 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-5 pt-2 bg-gradient-to-t from-white dark:from-[#09090b] to-transparent">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="relative max-w-3xl mx-auto flex items-end gap-2 p-1.5 pl-5 rounded-full frost-control overflow-hidden transition-colors"
          >
            <BorderBeam size={110} duration={11} borderWidth={1.1} />
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={handleInputChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage(input);
                }
              }}
              placeholder={`Message ${settings.name}...`}
              className="flex-1 bg-transparent resize-none max-h-[180px] py-2 text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none leading-snug"
            />
            {isThinking ? (
              <button
                type="button"
                onClick={stopGeneration}
                aria-label="Stop"
                className="press w-10 h-10 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : input.trim() ? (
              <button
                type="submit"
                aria-label="Send message"
                className="press w-10 h-10 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ArrowUp className="w-4 h-4 stroke-[2.5]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={openLiveVoice}
                aria-label="Talk live"
                title="Live Voice"
                className="press w-10 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <AudioLines className="w-4 h-4" />
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Real-Time Live Speaking Overlay */}
      <AnimatePresence>
        {liveVoiceOpen && (
          <LiveVoiceOverlay
            settings={settings}
            memory={memory}
            history={messages}
            onChangeVoice={(voiceId) => setSettings((prev) => ({ ...prev, voiceId }))}
            onUpdateMemory={setMemory}
            onSaveTurn={handleSaveVoiceTurn}
            onClose={() => setLiveVoiceOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
