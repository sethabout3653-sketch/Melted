/**
 * Real-time audio-to-subtitle alignment engine.
 *
 * Reads live audio from the active <video> element behind the scenes using the
 * Web Audio API (preferring non-invasive captureStream so native playback audio
 * is never hijacked or silenced), distinguishes speech from background music and
 * silence, and gently locks external subtitle cues to spoken dialogue using a
 * sliding-window cross-correlation over spoken cues (ignoring music/SFX cues).
 */

export interface SyncableCue {
  start: number;
  end: number;
  text: string;
}

export type AudioSceneMode = 'idle' | 'silence' | 'music' | 'speech';

export type SubtitleSyncPhase = 'off' | 'listening' | 'synced' | 'manual';

export interface AudioFrameStats {
  mode: AudioSceneMode;
  speechProb: number;
  musicProb: number;
  energy: number;
  audioActive: boolean;
}

interface ActivitySample {
  t: number; // video.currentTime (seconds)
  speech: number; // 0..1
  music: number; // 0..1
}

const NON_DIALOGUE_CUE_RE =
  /^(?:\s*(?:[♪♫♬]+|\[[^\]]*\]|\([^)]*\))\s*)+$/i;

const MUSIC_LABEL_RE =
  /[♪♫♬]|\b(?:music\s+(?:playing|continues|fades|stops|swells|begins)|instrumental|song\s+playing|singing|score|theme\s+music|applause|cheering|laughter|sighs?|groans?|grunts?|sobbing|crying|gasps?|panting|coughing|footsteps|gunshots?|explosions?|siren|bell\s+rings|phone\s+rings)\b/i;

const OFFSET_STORAGE_PREFIX = 'frosthub_sub_sync_v1_';

export function buildSubtitleSyncStorageKey(
  mediaId: string | number,
  isTV: boolean,
  season: number,
  episode: number,
  provider?: string
): string {
  const prov = (provider || 'auto').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  return `${OFFSET_STORAGE_PREFIX}${isTV ? `tv_${mediaId}_${season}_${episode}` : `mv_${mediaId}`}_${prov}`;
}

export function loadSavedSubtitleOffset(storageKey: string): number | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || Math.abs(parsed) > 120) return null;
    return Math.round(parsed * 50) / 50;
  } catch {
    return null;
  }
}

export function saveSubtitleOffset(storageKey: string, offsetSec: number): void {
  try {
    if (!Number.isFinite(offsetSec) || Math.abs(offsetSec) > 120) return;
    const rounded = Math.round(offsetSec * 50) / 50;
    if (Math.abs(rounded) < 0.02) {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, String(rounded));
    }
  } catch {}
}

/** Filters cues down to genuine spoken dialogue (excludes pure music / SFX markers). */
export function extractSpokenCues(cues: SyncableCue[]): SyncableCue[] {
  const out: SyncableCue[] = [];
  for (const cue of cues) {
    const flat = cue.text.replace(/\s+/g, ' ').trim();
    if (!flat || flat.length < 2) continue;
    if (NON_DIALOGUE_CUE_RE.test(flat)) continue;
    // Strip bracketed stage notes and music symbols to verify real words remain
    const wordsOnly = flat
      .replace(/\[[^\]]*\]|\([^)]*\)|[♪♫♬]+/g, ' ')
      .replace(/[^a-zA-Z0-9\s']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (wordsOnly.length < 2) continue;
    if (MUSIC_LABEL_RE.test(flat) && wordsOnly.split(' ').length <= 2) continue;
    out.push(cue);
  }
  return out;
}

/** Returns true if a given video time falls inside a spoken cue mask. */
function isTimeInSpokenCue(cues: SyncableCue[], t: number, pad = 0.08): boolean {
  if (cues.length === 0) return false;
  let lo = 0;
  let hi = cues.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start - pad <= t) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (idx < 0) return false;
  for (let i = idx; i >= 0 && t - cues[i].start <= 12; i--) {
    if (t >= cues[i].start - pad && t <= cues[i].end + pad) {
      return true;
    }
  }
  return false;
}

// Keep a single { ctx, source } per HTMLMediaElement (Web Audio forbids creating two,
// and closing a context that owns a MediaElementAudioSourceNode permanently breaks its audio).
const elementSourceMap = new WeakMap<
  HTMLMediaElement,
  { ctx: AudioContext; source: MediaElementAudioSourceNode }
>();

export class SubtitleAudioSyncEngine {
  private audioCtx: AudioContext | null = null;
  private ownsAudioCtx = false;
  private analyser: AnalyserNode | null = null;
  private sourceNode: AudioNode | null = null;
  private attachedVideo: HTMLMediaElement | null = null;
  private connectedViaElementSource = false;

  private freqData: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));
  private timeData: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));
  private prevMag: Float32Array | null = null;

  private noiseFloor = 0.004;
  private smoothedSpeech = 0;
  private smoothedMusic = 0;
  private currentMode: AudioSceneMode = 'idle';
  private audioActive = false;

  private samples: ActivitySample[] = [];
  private speechOnsets: number[] = [];
  private wasInSpeechBurst = false;
  private lastSampleVideoTime = -1;
  private earliestSampleTime: number | null = null;
  private firstSpeechOnsetTime: number | null = null;
  private lastCorrelationWallMs = 0;
  private consecutiveSpeechFrames = 0;
  private totalNonSilentFrames = 0;

  // Speech-level onset history to detect the first real dialogue burst after silence/music
  private spokenCues: SyncableCue[] = [];
  private currentOffset = 0;
  private lockCount = 0;
  private disabledReason: string | null = null;

  public setCues(cues: SyncableCue[]): void {
    this.spokenCues = extractSpokenCues(cues);
    this.lockCount = 0;
  }

  public setCurrentOffset(offsetSec: number): void {
    this.currentOffset = Number.isFinite(offsetSec) ? offsetSec : 0;
  }

  public resetHistory(): void {
    this.samples = [];
    this.speechOnsets = [];
    this.wasInSpeechBurst = false;
    this.lastSampleVideoTime = -1;
    this.earliestSampleTime = null;
    this.firstSpeechOnsetTime = null;
    this.lockCount = 0;
    this.consecutiveSpeechFrames = 0;
  }

  public attach(video: HTMLMediaElement): boolean {
    if (this.attachedVideo === video && this.analyser) return true;
    this.detach();
    this.disabledReason = null;

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) {
      this.disabledReason = 'unsupported';
      return false;
    }

    try {
      // Reuse existing element context if one was already bound to this <video>
      const existingBinding = elementSourceMap.get(video);
      let ctx: AudioContext;
      if (existingBinding && existingBinding.ctx.state !== 'closed') {
        ctx = existingBinding.ctx;
        this.audioCtx = ctx;
        this.ownsAudioCtx = false;
      } else {
        if (this.audioCtx && this.audioCtx.state !== 'closed') {
          ctx = this.audioCtx;
        } else {
          ctx = new AudioCtx();
          this.audioCtx = ctx;
          this.ownsAudioCtx = true;
        }
      }

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      // Snappy ~20ms time constant for crisp syllable/dialogue onset detection
      analyser.smoothingTimeConstant = 0.28;

      // Strategy 1 (preferred): captureStream() — reads live PCM without ever touching native audio output.
      let attached = false;
      if (!existingBinding) {
        const captureFn = (video as any).captureStream || (video as any).mozCaptureStream;
        if (typeof captureFn === 'function') {
          try {
            const captured: MediaStream = captureFn.call(video);
            const audioTracks = captured?.getAudioTracks?.() || [];
            if (audioTracks.length > 0) {
              const streamOnlyAudio = new MediaStream(audioTracks);
              const streamSrc = ctx.createMediaStreamSource(streamOnlyAudio);
              streamSrc.connect(analyser);
              this.sourceNode = streamSrc;
              this.connectedViaElementSource = false;
              attached = true;
            }
          } catch {
            // Cross-origin or stream not ready yet; try safe parallel fallback below.
          }
        }
      }

      // Strategy 2: MediaElementAudioSourceNode in parallel tap mode (NEVER route playback through analyser).
      // Only attach when the AudioContext is actually running (or already bound) so autoplay policies never mute video.
      if (!attached) {
        const srcUrl = video.currentSrc || video.src || '';
        const isSafeSameOrigin =
          !srcUrl ||
          srcUrl.startsWith('blob:') ||
          srcUrl.startsWith('/') ||
          srcUrl.startsWith(window.location.origin);

        if (isSafeSameOrigin) {
          if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => {});
          }
          let binding = existingBinding;
          if (!binding) {
            const elSource = ctx.createMediaElementSource(video);
            // Always connect source directly to destination so native playback audio is never blocked or silenced
            elSource.connect(ctx.destination);
            binding = { ctx, source: elSource };
            elementSourceMap.set(video, binding);
            this.ownsAudioCtx = false;
          }
          // Parallel analysis tap — safe to disconnect later without ever interrupting audio output
          binding.source.connect(analyser);
          this.sourceNode = binding.source;
          this.connectedViaElementSource = true;
          attached = true;
        }
      }

      if (!attached) {
        // Leave disabledReason null so we can retry gently once playback/context is ready
        return false;
      }

      this.analyser = analyser;
      this.attachedVideo = video;
      this.freqData = new Float32Array(new ArrayBuffer(analyser.frequencyBinCount * 4));
      this.timeData = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.prevMag = new Float32Array(analyser.frequencyBinCount);
      return true;
    } catch {
      this.disabledReason = 'blocked';
      return false;
    }
  }

  public resumeIfNeeded(): void {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
  }

  public detach(): void {
    try {
      if (this.sourceNode && this.analyser) {
        if (this.connectedViaElementSource) {
          // Only disconnect the parallel analyser branch — keep source -> destination intact!
          try {
            this.sourceNode.disconnect(this.analyser);
          } catch {}
        } else {
          try {
            this.sourceNode.disconnect();
          } catch {}
        }
      }
      if (this.analyser) {
        try {
          this.analyser.disconnect();
        } catch {}
      }
    } catch {}
    this.analyser = null;
    this.sourceNode = null;
    this.attachedVideo = null;
    this.connectedViaElementSource = false;
  }

  public dispose(): void {
    this.detach();
    // Never close an AudioContext that owns a MediaElementAudioSourceNode, or remounts will go silent.
    if (this.audioCtx && this.ownsAudioCtx && this.audioCtx.state !== 'closed') {
      try {
        void this.audioCtx.close().catch(() => {});
      } catch {}
    }
    this.audioCtx = null;
    this.ownsAudioCtx = false;
    this.samples = [];
    this.spokenCues = [];
    this.prevMag = null;
  }

  /**
   * Samples one real-time frame from the video audio stream, classifies
   * speech vs music vs silence, and appends it to the correlation window.
   */
  public sample(video: HTMLMediaElement): AudioFrameStats {
    if (this.disabledReason || !this.attachedVideo || this.attachedVideo !== video) {
      // Retry attaching lazily once stream actually starts producing audio tracks
      if (!this.disabledReason && video.readyState >= 2 && !video.paused) {
        this.attach(video);
      }
    }

    if (!this.analyser || !this.audioCtx || video.paused || video.ended || video.muted) {
      return {
        mode: 'idle',
        speechProb: 0,
        musicProb: 0,
        energy: 0,
        audioActive: this.audioActive,
      };
    }

    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }

    const t = video.currentTime;
    if (this.lastSampleVideoTime >= 0 && Math.abs(t - this.lastSampleVideoTime) > 2.5) {
      // User seeked — clear old sample window while preserving currentOffset so playback re-aligns in <1s
      this.samples = [];
      this.speechOnsets = [];
      this.wasInSpeechBurst = false;
      this.lockCount = 0;
      this.earliestSampleTime = t;
      this.firstSpeechOnsetTime = null;
      this.consecutiveSpeechFrames = 0;
      this.lastCorrelationWallMs = 0;
    }
    if (this.earliestSampleTime === null || t < this.earliestSampleTime) {
      this.earliestSampleTime = t;
    }
    this.lastSampleVideoTime = t;

    this.analyser.getFloatTimeDomainData(this.timeData);
    this.analyser.getFloatFrequencyData(this.freqData);

    // 1. RMS energy
    let sumSq = 0;
    let zcr = 0;
    let prev = this.timeData[0] || 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = this.timeData[i];
      sumSq += v * v;
      if ((v >= 0 && prev < 0) || (v < 0 && prev >= 0)) zcr++;
      prev = v;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, this.timeData.length));
    const zcrRate = zcr / Math.max(1, this.timeData.length);

    if (rms > 0.00025) {
      this.audioActive = true;
      this.totalNonSilentFrames++;
    }

    // Adaptive noise floor (tracks quiet background slowly downward, jumps down fast)
    if (rms < this.noiseFloor) {
      this.noiseFloor = this.noiseFloor * 0.85 + rms * 0.15;
    } else if (rms < this.noiseFloor * 2.2) {
      this.noiseFloor = this.noiseFloor * 0.992 + rms * 0.008;
    }
    const activeThresh = Math.max(0.0055, this.noiseFloor * 2.6);

    // 2. Band energies from FFT (in linear magnitude space)
    const sr = this.audioCtx.sampleRate || 48000;
    const binHz = sr / this.analyser.fftSize;
    const bins = this.freqData.length;

    let lowEnergy = 0;
    let vocalEnergy = 0;
    let highEnergy = 0;
    let totalEnergy = 0;
    let flux = 0;
    let logMagSum = 0;
    let linMagSum = 0;
    let countedBins = 0;

    const prevMag = this.prevMag;
    for (let i = 1; i < bins; i++) {
      const hz = i * binHz;
      if (hz > 10000) break;
      const db = this.freqData[i];
      // Clamp floor at -95 dB and convert to linear amplitude
      const mag = db > -95 ? Math.pow(10, db / 20) : 0;
      const pow = mag * mag;
      totalEnergy += pow;

      if (hz >= 45 && hz < 240) lowEnergy += pow;
      else if (hz >= 280 && hz <= 3400) vocalEnergy += pow;
      else if (hz > 3800 && hz <= 9500) highEnergy += pow;

      if (prevMag) {
        const diff = mag - prevMag[i];
        if (diff > 0) flux += diff;
        prevMag[i] = mag;
      }

      if (hz >= 150 && hz <= 6500 && mag > 1e-6) {
        logMagSum += Math.log(mag);
        linMagSum += mag;
        countedBins++;
      }
    }

    const eps = 1e-9;
    const vocalRatio = vocalEnergy / (totalEnergy + eps);
    const lowRatio = lowEnergy / (totalEnergy + eps);
    const highRatio = highEnergy / (totalEnergy + eps);
    const flatness =
      countedBins > 0 && linMagSum > 0
        ? Math.exp(logMagSum / countedBins) / (linMagSum / countedBins)
        : 1;
    const normEnergy = Math.min(1, rms / 0.14);

    // 3. Speech vs Music scoring (real acoustic cues):
    // - Speech: concentrated in 280-3400 Hz, moderate ZCR (0.03-0.22), low flatness (formants),
    //   syllabic flux modulation, and NOT dominated by sub-bass.
    // - Music: steady sustained energy (lower relative flux), stronger low-bass or wide highs,
    //   or sustained harmonic chords across a broad band.
    let rawSpeech = 0;
    let rawMusic = 0;

    if (rms >= activeThresh) {
      const vocalScore = Math.max(0, Math.min(1, (vocalRatio - 0.30) / 0.42));
      const bassPenalty = Math.max(0, Math.min(1, (lowRatio - 0.32) / 0.35));
      const formantScore = Math.max(0, Math.min(1, (0.58 - flatness) / 0.38));
      const zcrGood = zcrRate >= 0.02 && zcrRate <= 0.25 ? 1 : 0.45;
      const fluxRatio = flux / (linMagSum + 0.005);
      const syllabicScore = Math.max(0, Math.min(1, (fluxRatio - 0.06) / 0.28));

      rawSpeech = Math.max(
        0,
        Math.min(
          1,
          vocalScore * 0.42 +
            formantScore * 0.24 +
            syllabicScore * 0.22 +
            zcrGood * 0.12 -
            bassPenalty * 0.34
        )
      );

      const steadyScore = Math.max(0, Math.min(1, (0.18 - fluxRatio) / 0.14));
      const fullBandScore = Math.max(0, Math.min(1, (lowRatio + highRatio) * 1.15));
      rawMusic = Math.max(
        0,
        Math.min(
          1,
          fullBandScore * 0.45 +
            steadyScore * 0.30 +
            Math.max(0, 1 - vocalScore) * 0.25 -
            Math.max(0, rawSpeech - 0.55) * 0.55
        )
      );
    }

    // Fast asymmetric smoothing: fast attack on speech onset, gentle decay during inter-word pauses
    const speechAttack = rawSpeech > this.smoothedSpeech ? 0.68 : 0.42;
    this.smoothedSpeech = this.smoothedSpeech * (1 - speechAttack) + rawSpeech * speechAttack;
    this.smoothedMusic = this.smoothedMusic * 0.65 + rawMusic * 0.35;

    let nextMode: AudioSceneMode = 'silence';
    if (rms < activeThresh * 0.85) {
      nextMode = 'silence';
    } else if (this.smoothedSpeech >= 0.44 && this.smoothedSpeech >= this.smoothedMusic * 0.9) {
      nextMode = 'speech';
    } else if (this.smoothedMusic >= 0.44) {
      nextMode = 'music';
    } else {
      nextMode = this.smoothedSpeech > this.smoothedMusic ? 'speech' : 'music';
    }
    this.currentMode = nextMode;

    if (nextMode === 'speech') {
      this.consecutiveSpeechFrames++;
      if (!this.wasInSpeechBurst && this.consecutiveSpeechFrames >= 2) {
        this.wasInSpeechBurst = true;
        this.speechOnsets.push(t);
        if (this.speechOnsets.length > 48) {
          this.speechOnsets.splice(0, this.speechOnsets.length - 48);
        }
      }
    } else {
      this.consecutiveSpeechFrames = Math.max(0, this.consecutiveSpeechFrames - 1);
      if (this.consecutiveSpeechFrames === 0) {
        this.wasInSpeechBurst = false;
      }
    }

    // Append to sliding window (~50s worth at ~18Hz = max 950 samples)
    this.samples.push({
      t,
      speech: nextMode === 'speech' ? this.smoothedSpeech : this.smoothedSpeech * 0.25,
      music: this.smoothedMusic,
    });
    if (this.samples.length > 950) {
      this.samples.splice(0, this.samples.length - 950);
    }

    // Record earliest sustained spoken-dialogue onset (e.g. right after an unofficial Peacock/studio preroll bumper)
    if (this.firstSpeechOnsetTime === null && this.consecutiveSpeechFrames >= 2) {
      let burstStart = t;
      for (let i = this.samples.length - 1; i >= Math.max(0, this.samples.length - 12); i--) {
        const s = this.samples[i];
        if (s.speech >= 0.34 && s.music < 0.72) {
          burstStart = s.t;
        } else {
          break;
        }
      }
      this.firstSpeechOnsetTime = burstStart;
    }

    return {
      mode: this.currentMode,
      speechProb: this.smoothedSpeech,
      musicProb: this.smoothedMusic,
      energy: normEnergy,
      audioActive: this.audioActive,
    };
  }

  /**
   * Estimates delay caused by an unofficial baked-in preroll bumper (e.g., Peacock Originals,
   * studio fanfares, recaps) or missing preroll between the stream and external subtitles.
   */
  private detectPrerollShiftCandidate(): number | null {
    if (
      this.spokenCues.length === 0 ||
      this.firstSpeechOnsetTime === null ||
      this.earliestSampleTime === null
    ) {
      return null;
    }
    const firstCueStart = this.spokenCues[0].start;
    // Only use first-speech heuristic when we observed audio near playback start (not mid-movie seeks)
    if (this.earliestSampleTime > Math.max(30, firstCueStart + 15) || this.firstSpeechOnsetTime > 360) {
      return null;
    }
    const delta = Math.round((this.firstSpeechOnsetTime - firstCueStart) * 5) / 5;
    if ((delta >= 1.2 && delta <= 75) || (delta <= -1.2 && delta >= -45)) {
      return delta;
    }
    return null;
  }

  /**
   * Computes optimal subtitle offset using cross-correlation between real-time
   * detected speech bursts and spoken subtitle cue masks, adapting automatically
   * to unofficial prerolls (like Peacock Originals bumpers) and intro timing shifts.
   */
  public computeBestOffset(options?: {
    force?: boolean;
    maxSearchSec?: number;
    stepSec?: number;
  }): { offset: number; confidence: number } | null {
    if (this.spokenCues.length < 3 || !this.audioActive) return null;
    const nowMs = Date.now();
    const force = Boolean(options?.force);

    // Check every 380ms while unlocked (~0.8s initial/post-seek lock) and 900ms while tracking drift
    const minIntervalMs = this.lockCount === 0 ? 380 : 900;
    if (!force && nowMs - this.lastCorrelationWallMs < minIntervalMs) return null;
    this.lastCorrelationWallMs = nowMs;

    let speechSamples = 0;
    let nonSpeechSamples = 0;
    let speechSegments = 0;
    let inSeg = false;
    for (const s of this.samples) {
      const isSp = s.speech >= 0.44 && s.music < 0.72;
      if (isSp) {
        speechSamples++;
        if (!inSeg) {
          speechSegments++;
          inSeg = true;
        }
      } else {
        nonSpeechSamples++;
        inSeg = false;
      }
    }

    const prerollCandidate = this.detectPrerollShiftCandidate();
    const hasQuickPrerollSignal =
      this.lockCount === 0 &&
      prerollCandidate !== null &&
      this.samples.length >= 14 &&
      speechSamples >= 4 &&
      nonSpeechSamples >= 6;

    const minSamples = force ? 14 : hasQuickPrerollSignal ? 14 : this.lockCount === 0 ? 20 : 32;
    if (this.samples.length < minSamples) return null;

    if (
      speechSamples < (force || hasQuickPrerollSignal ? 4 : this.lockCount === 0 ? 6 : 8) ||
      nonSpeechSamples < 6 ||
      speechSegments < 1
    ) {
      return null;
    }

    // Keep bumper/intro music frames so showing spoken dialogue captions during a
    // studio/Peacock bumper is properly penalized and shifted onto actual speech.
    const activeSamples = this.samples;
    const center = this.currentOffset;

    const scoreShift = (shift: number): number => {
      let weightedHit = 0;
      let weightedMiss = 0;
      let cueActiveCount = 0;
      let speechTotal = 0;

      for (const s of activeSamples) {
        const cueActive = isTimeInSpokenCue(this.spokenCues, s.t - shift, 0.04);
        const sp = s.speech;
        speechTotal += sp;
        if (cueActive) {
          cueActiveCount++;
          weightedHit += sp;
          // Spoken cue appearing over silence OR pure bumper/intro music is a timing mismatch
          if (sp < 0.22) {
            weightedMiss += s.music >= 0.58 ? 0.34 : 0.42;
          }
        } else {
          // Real spoken dialogue happening outside any spoken subtitle line
          if (sp > 0.56 && s.music < 0.68) {
            weightedMiss += sp * 0.55;
          }
        }
      }

      if (cueActiveCount === 0 || speechTotal < 1e-3) return -1;
      const recall = weightedHit / speechTotal;
      const precision = weightedHit / Math.max(1, cueActiveCount * 0.68);
      return (recall * 0.58 + Math.min(1, precision) * 0.42) - weightedMiss / activeSamples.length;
    };

    const currentScore = scoreShift(center);
    // Re-widen automatically if current offset drifts out of alignment (e.g. post-seek or preroll)
    const driftedBadly = this.lockCount >= 1 && this.samples.length >= 28 && currentScore < 0.28;
    const wide = this.lockCount === 0 || force || driftedBadly;

    let bestShift = center;
    let bestScore = currentScore;

    const step = options?.stepSec ?? (wide ? 0.2 : 0.05);
    const startShift = wide ? -(options?.maxSearchSec ?? 30) : center - (options?.maxSearchSec ?? 1.8);
    const endShift = wide ? (options?.maxSearchSec ?? 75) : center + (options?.maxSearchSec ?? 1.8);

    const evaluateCandidate = (rawShift: number) => {
      const candidate = Math.round(rawShift * 50) / 50; // 20 ms precision
      const tieBias = Math.abs(candidate - center) * 0.001 + Math.abs(candidate) * 0.0002;
      const sc = scoreShift(candidate) - tieBias;
      if (sc > bestScore) {
        bestScore = sc;
        bestShift = candidate;
      }
    };

    for (let s = startShift; s <= endShift + 0.0001; s += step) {
      evaluateCandidate(s);
    }

    // Fine 0.04s scan right around any detected unofficial preroll delay candidate
    if (wide && prerollCandidate !== null) {
      for (let s = prerollCandidate - 2.0; s <= prerollCandidate + 2.0001; s += 0.04) {
        evaluateCandidate(s);
      }
    }

    // Speech-onset edge snapping: compare clean dialogue burst onsets against nearby cue starts
    if (this.speechOnsets.length > 0) {
      const onsetAnchor = this.speechOnsets[this.speechOnsets.length - 1];
      const approxCueTime = onsetAnchor - bestShift;
      for (const cue of this.spokenCues) {
        if (Math.abs(cue.start - approxCueTime) <= 1.2) {
          const edgeShift = onsetAnchor - cue.start;
          evaluateCandidate(edgeShift);
          evaluateCandidate(edgeShift - 0.04);
          evaluateCandidate(edgeShift + 0.04);
        }
      }
    }

    // Final 20 ms (0.02s) polish around top match for near-0 ms lip/voice alignment
    const topCenter = bestShift;
    for (let s = topCenter - 0.36; s <= topCenter + 0.3601; s += 0.02) {
      evaluateCandidate(s);
    }

    const minConfidence = force ? 0.20 : hasQuickPrerollSignal ? 0.24 : this.lockCount > 0 ? 0.26 : 0.28;
    const minImprovement = force ? 0.018 : hasQuickPrerollSignal ? 0.025 : this.lockCount > 0 ? 0.012 : 0.025;

    if (bestScore >= minConfidence && bestScore > currentScore + minImprovement) {
      this.currentOffset = bestShift;
      this.lockCount++;
      return { offset: bestShift, confidence: Math.max(0, Math.min(1, bestScore)) };
    }

    // Even if offset stays unchanged, confirm lock if current alignment strongly matches dialogue
    if (currentScore >= 0.44 && this.lockCount === 0) {
      this.lockCount = 1;
      return { offset: center, confidence: Math.max(0, Math.min(1, currentScore)) };
    }

    return null;
  }

  /**
   * Finds the next spoken dialogue line timestamp from subtitle cues,
   * skipping silence and pure music cues (only called on explicit user action).
   */
  public findNextSpeechTime(videoCurrentTime: number): number | null {
    const cues = this.spokenCues;
    if (cues.length === 0) return null;
    const targetSubTime = videoCurrentTime - this.currentOffset;
    for (const cue of cues) {
      if (cue.start > targetSubTime + 0.6) {
        return Math.max(0, cue.start + this.currentOffset - 0.15);
      }
    }
    return null;
  }

  public getIsAudioActive(): boolean {
    return this.audioActive;
  }

  public getCurrentMode(): AudioSceneMode {
    return this.currentMode;
  }

  public isLocked(): boolean {
    return this.lockCount > 0;
  }

  public hasEnoughContrastForDebug(): boolean {
    return this.totalNonSilentFrames >= 8;
  }
}
