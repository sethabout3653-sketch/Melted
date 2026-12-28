/**
 * Acoustic audio-to-subtitle alignment and speech/music activity engine.
 *
 * Analyzes audio from the active <video> element in real time to distinguish
 * spoken dialogue from music/silence, computes optimal subtitle timing offsets
 * via speech-onset & dialogue cross-correlation, and persists per-title/provider
 * timing offsets when adjusted or auto-synced.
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
  /** Original video.currentTime. Never shifted. */
  t: number;
  speech: number;
  music: number;
}

interface CueIndex {
  cues: SyncableCue[];
  starts: number[];
  prefixMaxEnd: number[];
}

const MAX_ACTIVITY_SAMPLES = 900;
const MAX_SPEECH_ONSETS = 48;
const FFT_SIZE = 2048;
const AUDIO_ACTIVE_HOLD_MS = 1400;
const SEEK_JUMP_MIN_SEC = 1.25;
const ALIGNMENT_MIN_SAMPLES = 32;
const ALIGNMENT_MIN_SPEECH_SAMPLES = 10;
const ALIGNMENT_MIN_CONFIDENCE = 0.62;

const NON_DIALOGUE_ONLY_RE =
  /^(?:\s*(?:[♪♫♬]+|\[[^\]]*\]|\([^)]*\)|\{[^}]*\})\s*)+$/u;

const STAGE_DIRECTION_RE = /\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|[♪♫♬]+/gu;

const NON_SPEECH_LABEL_RE =
  /\b(?:music\s+(?:playing|continues|fades|stops|swells|begins)|instrumental|song\s+playing|theme\s+music|applause|cheering|laughter|laughing|sighs?|groans?|grunts?|sobbing|crying|gasps?|panting|coughing|footsteps|gunshots?|explosions?|siren|bell\s+rings|phone\s+rings)\b/iu;

const LEGACY_OFFSET_STORAGE_PREFIX = 'frosthub_sub_sync_v1_';

function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value));
}

function safeNumber(value: unknown, fallback = 0): number {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function stripCueMarkup(value: string): string {
  return value
    .replace(/<\/?(?:i|b|u|font|c|v|lang|ruby|rt)(?:\s[^>]*)?>/giu, ' ')
    .replace(/<[^>]*>/gu, ' ')
    .replace(/\\[Nn]/gu, ' ')
    .replace(/&nbsp;|&#160;/giu, ' ')
    .replace(/&amp;/giu, '&')
    .replace(/&lt;/giu, '<')
    .replace(/&gt;/giu, '>')
    .replace(/&quot;/giu, '"')
    .replace(/&#39;|&apos;/giu, "'")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

function hasSpokenWords(text: string): boolean {
  const withoutDirections = text.replace(STAGE_DIRECTION_RE, ' ').replace(/[♪♫♬]/gu, ' ');
  const words = withoutDirections.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || [];
  if (words.length === 0) return false;

  // Keep actual dialogue even when a cue also contains a short stage direction.
  // Exclude short captions that only label music/SFX.
  if (NON_SPEECH_LABEL_RE.test(text) && words.length <= 2) return false;
  return true;
}

/**
 * Legacy key builder retained so older imports do not break. This version does
 * not read or write subtitle offsets; all timings remain the source timestamps.
 */
export function buildSubtitleSyncStorageKey(
  mediaId: string | number,
  isTV: boolean,
  season: number,
  episode: number,
  provider?: string
): string {
  const safeProvider = String(provider || 'auto')
    .toLowerCase()
    .replace(/[^a-z0-9]/gu, '')
    .slice(0, 24);
  const safeMediaId = String(mediaId).replace(/[^a-zA-Z0-9_-]/gu, '_');
  return `${LEGACY_OFFSET_STORAGE_PREFIX}${isTV ? `tv_${safeMediaId}_${season}_${episode}` : `mv_${safeMediaId}`}_${safeProvider}`;
}

/**
 * Load previously saved subtitle sync offset (seconds) for a title/episode/provider.
 */
export function loadSavedSubtitleOffset(storageKey: string): number | null {
  try {
    if (typeof localStorage === 'undefined' || !storageKey) return null;
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || Math.abs(parsed) > 0.35) {
      localStorage.removeItem(storageKey);
      return null;
    }
    const clamped = Math.max(-0.3, Math.min(0.3, parsed));
    return Math.round(clamped * 10) / 10;
  } catch {
    return null;
  }
}

/**
 * Save auto-detected micro subtitle sync offset (clamped to +/- 0.3s) for reuse across sessions.
 */
export function saveSubtitleOffset(storageKey: string, offsetSec: number): void {
  try {
    if (typeof localStorage === 'undefined' || !storageKey || !Number.isFinite(offsetSec)) return;
    const clamped = Math.max(-0.3, Math.min(0.3, offsetSec));
    const rounded = Math.round(clamped * 10) / 10;
    if (Math.abs(rounded) < 0.05) {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, rounded.toFixed(1));
    }
  } catch {
    // Storage may be unavailable in private browsing or server rendering.
  }
}

/** Optional cleanup helper for removing one stale legacy value from storage. */
export function clearSavedSubtitleOffset(storageKey: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(storageKey);
  } catch {
    // Storage may be unavailable in private browsing or server rendering.
  }
}

/**
 * Filters to cues containing actual words while preserving each cue's original
 * start/end values and text. Input objects are not mutated.
 */
export function extractSpokenCues(cues: SyncableCue[]): SyncableCue[] {
  if (!Array.isArray(cues) || cues.length === 0) return [];

  const valid: SyncableCue[] = [];
  for (const cue of cues) {
    if (!cue || typeof cue.text !== 'string') continue;
    const start = safeNumber(cue.start, Number.NaN);
    const end = safeNumber(cue.end, Number.NaN);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) continue;

    const cleanedText = stripCueMarkup(cue.text);
    if (!cleanedText || NON_DIALOGUE_ONLY_RE.test(cleanedText) || !hasSpokenWords(cleanedText)) continue;

    // Preserve the exact cue times. Only use cleaned text for analysis.
    valid.push({ start, end, text: cue.text });
  }

  // Stable chronological ordering without merging or deduplicating repeated lines.
  return valid
    .map((cue, index) => ({ cue, index }))
    .sort((a, b) => a.cue.start - b.cue.start || a.cue.end - b.cue.end || a.index - b.index)
    .map(({ cue }) => cue);
}

function createCueIndex(cues: SyncableCue[]): CueIndex {
  const starts = new Array<number>(cues.length);
  const prefixMaxEnd = new Array<number>(cues.length);
  let maximumEnd = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < cues.length; i++) {
    starts[i] = cues[i].start;
    maximumEnd = Math.max(maximumEnd, cues[i].end);
    prefixMaxEnd[i] = maximumEnd;
  }

  return { cues, starts, prefixMaxEnd };
}

/**
 * Interval lookup that handles overlapping and long-duration cues. The prefix
 * maximum avoids the old arbitrary 12-second backward-scan cutoff.
 */
function isTimeInSpokenCue(index: CueIndex, time: number, pad = 0.08): boolean {
  const { cues, starts, prefixMaxEnd } = index;
  if (cues.length === 0 || !Number.isFinite(time)) return false;

  const targetStart = time + pad;
  let low = 0;
  let high = starts.length - 1;
  let rightmost = -1;

  while (low <= high) {
    const middle = (low + high) >>> 1;
    if (starts[middle] <= targetStart) {
      rightmost = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }

  if (rightmost < 0) return false;

  const earliestAllowedEnd = time - pad;
  for (let i = rightmost; i >= 0 && prefixMaxEnd[i] >= earliestAllowedEnd; i--) {
    const cue = cues[i];
    if (time >= cue.start - pad && time <= cue.end + pad) return true;
  }

  return false;
}

function makeFloatArray(length: number): Float32Array {
  return new Float32Array(Math.max(0, length));
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
  return win.AudioContext || win.webkitAudioContext || null;
}

// A given media element can only be passed to createMediaElementSource once.
// Keep the source node and context together so remounts reuse that binding.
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
  private attachRetryAfterMs = 0;
  private disabledReason: string | null = null;

  private freqData = makeFloatArray(0);
  private timeData = makeFloatArray(0);
  private previousMagnitude: Float32Array | null = null;

  private noiseFloor = 0.0018;
  private smoothedSpeech = 0;
  private smoothedMusic = 0;
  private currentMode: AudioSceneMode = 'idle';
  private lastAudibleAtMs = 0;

  private samples: ActivitySample[] = [];
  private speechOnsets: number[] = [];
  private consecutiveSpeechFrames = 0;
  private consecutiveNonSpeechFrames = 0;
  private wasInSpeechBurst = false;
  private lastSampleVideoTime = -1;
  private lastSampleWallMs = 0;
  private totalNonSilentFrames = 0;
  private alignmentConfidence = 0;
  private alignmentLocked = false;

  private currentOffsetSec = 0;
  private spokenCues: SyncableCue[] = [];
  private spokenCueIndex: CueIndex = createCueIndex([]);

  /** Cues are indexed for analysis only. Their source timestamps never change. */
  public setCues(cues: SyncableCue[]): void {
    this.spokenCues = extractSpokenCues(cues);
    this.spokenCueIndex = createCueIndex(this.spokenCues);
    this.alignmentConfidence = 0;
    this.alignmentLocked = false;
  }

  public setCurrentOffset(offsetSec: number): void {
    const clamped = Number.isFinite(offsetSec) ? clamp(offsetSec, -0.3, 0.3) : 0;
    this.currentOffsetSec = Math.round(clamped * 10) / 10;
  }

  public getCurrentOffset(): number {
    return this.currentOffsetSec;
  }

  public resetHistory(): void {
    this.samples = [];
    this.speechOnsets = [];
    this.consecutiveSpeechFrames = 0;
    this.consecutiveNonSpeechFrames = 0;
    this.wasInSpeechBurst = false;
    this.lastSampleVideoTime = -1;
    this.lastSampleWallMs = 0;
    this.totalNonSilentFrames = 0;
    this.lastAudibleAtMs = 0;
    this.smoothedSpeech = 0;
    this.smoothedMusic = 0;
    this.currentMode = 'idle';
    this.alignmentConfidence = 0;
    this.alignmentLocked = false;
    this.noiseFloor = 0.0018;
    this.previousMagnitude = this.analyser ? makeFloatArray(this.analyser.frequencyBinCount) : null;
  }

  /**
   * Attaches an analysis-only tap. captureStream is preferred. A same-origin
   * MediaElementAudioSource fallback is used only when captureStream is absent;
   * that source is always connected directly to the destination so playback
   * audio is not muted. Subtitle timestamps are never touched here.
   */
  public attach(video: HTMLMediaElement): boolean {
    if (this.attachedVideo === video && this.analyser) return true;
    if (typeof window === 'undefined' || !video) return false;

    this.detach();
    this.disabledReason = null;

    const AudioContextConstructor = getAudioContextConstructor();
    if (!AudioContextConstructor) {
      this.disabledReason = 'unsupported';
      return false;
    }

    try {
      const existingBinding = elementSourceMap.get(video);
      let context: AudioContext;

      if (existingBinding && existingBinding.ctx.state !== 'closed') {
        context = existingBinding.ctx;
        this.audioCtx = context;
        this.ownsAudioCtx = false;
      } else if (this.audioCtx && this.audioCtx.state !== 'closed') {
        context = this.audioCtx;
      } else {
        context = new AudioContextConstructor();
        this.audioCtx = context;
        this.ownsAudioCtx = true;
      }

      if (context.state === 'suspended') {
        void context.resume().catch(() => {});
      }

      const analyser = context.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      analyser.smoothingTimeConstant = 0.12;
      analyser.minDecibels = -100;
      analyser.maxDecibels = -10;

      let attached = false;
      const captureFn = (video as any).captureStream || (video as any).mozCaptureStream;

      if (!existingBinding && typeof captureFn === 'function') {
        try {
          const captured = captureFn.call(video) as MediaStream;
          const audioTracks = captured?.getAudioTracks?.() || [];
          if (audioTracks.length > 0) {
            const audioOnlyStream = new MediaStream(audioTracks);
            const streamSource = context.createMediaStreamSource(audioOnlyStream);
            streamSource.connect(analyser);
            this.sourceNode = streamSource;
            this.connectedViaElementSource = false;
            attached = true;
          }
        } catch {
          // Some browsers or protected streams do not expose capturable audio.
        }
      }

      if (!attached) {
        const sourceUrl = video.currentSrc || video.src || '';
        const sameOriginSource =
          !sourceUrl ||
          sourceUrl.startsWith('blob:') ||
          sourceUrl.startsWith('/') ||
          sourceUrl.startsWith(window.location.origin);

        // Do not create a MediaElementAudioSourceNode for cross-origin streams.
        if (sameOriginSource) {
          try {
            let binding = existingBinding;
            if (!binding) {
              const elementSource = context.createMediaElementSource(video);
              elementSource.connect(context.destination);
              binding = { ctx: context, source: elementSource };
              elementSourceMap.set(video, binding);
              this.ownsAudioCtx = false;
            }

            binding.source.connect(analyser);
            this.sourceNode = binding.source;
            this.connectedViaElementSource = true;
            attached = true;
          } catch {
            // Another part of the app may already own the element's source node.
          }
        }
      }

      if (!attached) {
        this.attachRetryAfterMs = performance.now() + 2500;
        try {
          analyser.disconnect();
        } catch {}
        return false;
      }

      this.analyser = analyser;
      this.attachedVideo = video;
      this.freqData = makeFloatArray(analyser.frequencyBinCount);
      this.timeData = makeFloatArray(analyser.fftSize);
      this.previousMagnitude = makeFloatArray(analyser.frequencyBinCount);
      this.attachRetryAfterMs = 0;
      this.disabledReason = null;
      return true;
    } catch {
      this.disabledReason = 'blocked';
      this.attachRetryAfterMs = performance.now() + 3000;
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
          // Remove only the analyser branch. Preserve source -> destination.
          try {
            this.sourceNode.disconnect(this.analyser);
          } catch {}
        } else {
          try {
            this.sourceNode.disconnect(this.analyser);
          } catch {
            try {
              this.sourceNode.disconnect();
            } catch {}
          }
        }
      }
      try {
        this.analyser?.disconnect();
      } catch {}
    } finally {
      this.analyser = null;
      this.sourceNode = null;
      this.attachedVideo = null;
      this.connectedViaElementSource = false;
      this.freqData = makeFloatArray(0);
      this.timeData = makeFloatArray(0);
      this.previousMagnitude = null;
    }
  }

  public dispose(): void {
    this.detach();
    // Never close a context that may own a MediaElementAudioSourceNode. Closing
    // it can permanently silence that media element for the lifetime of the page.
    if (this.audioCtx && this.ownsAudioCtx && this.audioCtx.state !== 'closed') {
      try {
        void this.audioCtx.close().catch(() => {});
      } catch {}
    }
    this.audioCtx = null;
    this.ownsAudioCtx = false;
    this.samples = [];
    this.speechOnsets = [];
    this.spokenCues = [];
    this.spokenCueIndex = createCueIndex([]);
    this.disabledReason = null;
    this.resetHistory();
  }

  private returnIdleStats(): AudioFrameStats {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const audioActive = now - this.lastAudibleAtMs <= AUDIO_ACTIVE_HOLD_MS;
    return {
      mode: 'idle',
      speechProb: this.smoothedSpeech,
      musicProb: this.smoothedMusic,
      energy: 0,
      audioActive,
    };
  }

  /** Samples one audio frame and classifies it as speech, music, or silence. */
  public sample(video: HTMLMediaElement): AudioFrameStats {
    if (!video || video.paused || video.ended || video.muted || video.volume <= 0) {
      this.currentMode = 'idle';
      return this.returnIdleStats();
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if ((!this.analyser || this.attachedVideo !== video) && nowMs >= this.attachRetryAfterMs) {
      this.attach(video);
    }

    if (!this.analyser || !this.audioCtx || this.attachedVideo !== video) {
      this.currentMode = 'idle';
      return this.returnIdleStats();
    }

    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
      this.currentMode = 'idle';
      return this.returnIdleStats();
    }

    const videoTime = safeNumber(video.currentTime, -1);
    if (videoTime < 0) return this.returnIdleStats();

    // Detect seeks and discontinuities using elapsed wall time and playback rate.
    // Normal speed changes are accounted for; subtitle time itself is not altered.
    if (this.lastSampleVideoTime >= 0 && this.lastSampleWallMs > 0) {
      const elapsedSec = Math.max(0, (nowMs - this.lastSampleWallMs) / 1000);
      const expectedTime = this.lastSampleVideoTime + elapsedSec * Math.max(0.05, safeNumber(video.playbackRate, 1));
      const discontinuity =
        video.seeking ||
        videoTime < this.lastSampleVideoTime - 0.15 ||
        Math.abs(videoTime - expectedTime) > Math.max(SEEK_JUMP_MIN_SEC, elapsedSec * 2.5);

      if (discontinuity) this.resetHistory();
    }

    this.lastSampleVideoTime = videoTime;
    this.lastSampleWallMs = nowMs;

    try {
      this.analyser.getFloatTimeDomainData(this.timeData as unknown as Float32Array<ArrayBuffer>);
      this.analyser.getFloatFrequencyData(this.freqData as unknown as Float32Array<ArrayBuffer>);
    } catch {
      this.currentMode = 'idle';
      return this.returnIdleStats();
    }

    // Time-domain energy and zero-crossing rate.
    let sumSquares = 0;
    let zeroCrossings = 0;
    let previous = this.timeData[0] || 0;

    for (let i = 0; i < this.timeData.length; i++) {
      const value = this.timeData[i] || 0;
      sumSquares += value * value;
      if ((value >= 0 && previous < 0) || (value < 0 && previous >= 0)) zeroCrossings++;
      previous = value;
    }

    const rms = Math.sqrt(sumSquares / Math.max(1, this.timeData.length));
    const zeroCrossingRate = zeroCrossings / Math.max(1, this.timeData.length);

    if (rms < this.noiseFloor) {
      this.noiseFloor = this.noiseFloor * 0.94 + rms * 0.06;
    } else if (rms < this.noiseFloor * 2.4) {
      this.noiseFloor = this.noiseFloor * 0.997 + rms * 0.003;
    }

    const activeThreshold = Math.max(0.00075, this.noiseFloor * 2.8);
    const audible = rms >= activeThreshold * 0.72;
    if (audible) {
      this.lastAudibleAtMs = nowMs;
      this.totalNonSilentFrames++;
    }

    // Frequency-band energy and positive spectral flux.
    const sampleRate = this.audioCtx.sampleRate || 48000;
    const binHz = sampleRate / FFT_SIZE;
    let totalPower = 0;
    let lowPower = 0;
    let bodyPower = 0;
    let presencePower = 0;
    let highPower = 0;
    let flux = 0;
    let magnitudeSum = 0;
    let logMagnitudeSum = 0;
    let flatnessBins = 0;
    const previousMagnitude = this.previousMagnitude;

    for (let i = 1; i < this.freqData.length; i++) {
      const hz = i * binHz;
      if (hz > 9000) break;

      const decibels = this.freqData[i];
      const magnitude = Number.isFinite(decibels) && decibels > -100
        ? Math.pow(10, decibels / 20)
        : 0;
      const power = magnitude * magnitude;
      totalPower += power;

      if (hz >= 55 && hz < 250) lowPower += power;
      else if (hz >= 250 && hz < 1000) bodyPower += power;
      else if (hz >= 1000 && hz <= 4000) presencePower += power;
      else if (hz > 4000 && hz <= 9000) highPower += power;

      if (previousMagnitude) {
        const difference = magnitude - previousMagnitude[i];
        if (difference > 0) flux += difference;
        previousMagnitude[i] = magnitude;
      }

      if (hz >= 180 && hz <= 6500 && magnitude > 1e-7) {
        magnitudeSum += magnitude;
        logMagnitudeSum += Math.log(magnitude);
        flatnessBins++;
      }
    }

    const epsilon = 1e-10;
    const lowRatio = lowPower / (totalPower + epsilon);
    const bodyRatio = bodyPower / (totalPower + epsilon);
    const presenceRatio = presencePower / (totalPower + epsilon);
    const highRatio = highPower / (totalPower + epsilon);
    const vocalBandRatio = (bodyPower + presencePower) / (totalPower + epsilon);
    const spectralFlatness =
      flatnessBins > 0 && magnitudeSum > 0
        ? Math.exp(logMagnitudeSum / flatnessBins) / (magnitudeSum / flatnessBins)
        : 1;
    const normalizedFlux = flux / (magnitudeSum + 0.002);
    const normalizedEnergy = clamp(rms / 0.12);

    let rawSpeech = 0;
    let rawMusic = 0;

    if (rms >= activeThreshold) {
      const vocalBandScore = clamp((vocalBandRatio - 0.24) / 0.56);
      const bodyPresenceBalance = clamp(1 - Math.abs(bodyRatio - presenceRatio) / 0.75);
      const formantScore = clamp((0.78 - spectralFlatness) / 0.62);
      const zeroCrossingScore = clamp(1 - Math.abs(zeroCrossingRate - 0.105) / 0.19);
      const syllabicFluxScore = clamp((normalizedFlux - 0.018) / 0.19);
      const bassPenalty = clamp((lowRatio - 0.38) / 0.48);
      const broadHighPenalty = clamp((highRatio - 0.36) / 0.52);

      rawSpeech = clamp(
        vocalBandScore * 0.32 +
        bodyPresenceBalance * 0.10 +
        formantScore * 0.20 +
        zeroCrossingScore * 0.13 +
        syllabicFluxScore * 0.17 +
        normalizedEnergy * 0.08 -
        bassPenalty * 0.17 -
        broadHighPenalty * 0.08
      );

      const steadyMusicScore = clamp((0.15 - normalizedFlux) / 0.13);
      const broadSpectrumScore = clamp((lowRatio + highRatio - 0.18) / 0.65);
      const musicWithoutVocalScore = clamp(1 - vocalBandScore);
      rawMusic = clamp(
        steadyMusicScore * 0.34 +
        broadSpectrumScore * 0.34 +
        musicWithoutVocalScore * 0.32 -
        rawSpeech * 0.28
      );

      // A strong speech signature takes precedence over accompaniment. This is
      // deliberately conservative because classification is only diagnostic.
      if (rawSpeech >= 0.56) rawMusic *= 0.72;
    }

    // Fast attack and slower release reduce flickering between syllables.
    const speechSmoothing = rawSpeech > this.smoothedSpeech ? 0.58 : 0.22;
    const musicSmoothing = rawMusic > this.smoothedMusic ? 0.38 : 0.20;
    this.smoothedSpeech = clamp(this.smoothedSpeech * (1 - speechSmoothing) + rawSpeech * speechSmoothing);
    this.smoothedMusic = clamp(this.smoothedMusic * (1 - musicSmoothing) + rawMusic * musicSmoothing);

    let nextMode: AudioSceneMode;
    if (rms < activeThreshold * 0.82) {
      nextMode = 'silence';
    } else if (this.smoothedSpeech >= 0.49 && this.smoothedSpeech >= this.smoothedMusic * 0.88) {
      nextMode = 'speech';
    } else if (this.smoothedMusic >= 0.50) {
      nextMode = 'music';
    } else if (this.smoothedSpeech >= 0.37) {
      nextMode = 'speech';
    } else {
      nextMode = 'music';
    }

    this.currentMode = nextMode;

    if (nextMode === 'speech') {
      this.consecutiveSpeechFrames++;
      this.consecutiveNonSpeechFrames = 0;
      if (!this.wasInSpeechBurst && this.consecutiveSpeechFrames >= 2) {
        this.wasInSpeechBurst = true;
        this.speechOnsets.push(videoTime);
        if (this.speechOnsets.length > MAX_SPEECH_ONSETS) {
          this.speechOnsets.splice(0, this.speechOnsets.length - MAX_SPEECH_ONSETS);
        }
      }
    } else {
      this.consecutiveNonSpeechFrames++;
      if (this.consecutiveNonSpeechFrames >= 3) {
        this.consecutiveSpeechFrames = 0;
        this.wasInSpeechBurst = false;
      } else {
        this.consecutiveSpeechFrames = Math.max(0, this.consecutiveSpeechFrames - 1);
      }
    }

    this.samples.push({
      t: videoTime,
      speech: nextMode === 'speech' ? this.smoothedSpeech : this.smoothedSpeech * 0.25,
      music: this.smoothedMusic,
    });

    if (this.samples.length > MAX_ACTIVITY_SAMPLES) {
      this.samples.splice(0, this.samples.length - MAX_ACTIVITY_SAMPLES);
    }

    const audioActive = nowMs - this.lastAudibleAtMs <= AUDIO_ACTIVE_HOLD_MS;
    return {
      mode: nextMode,
      speechProb: this.smoothedSpeech,
      musicProb: this.smoothedMusic,
      energy: normalizedEnergy,
      audioActive,
    };
  }

  /**
   * Evaluates candidate subtitle offsets (positive = delay subtitles, negative = advance subtitles)
   * using speech activity overlap + speech onset alignment against spoken cues.
   */
  public computeBestOffset(options?: {
    force?: boolean;
    maxSearchSec?: number;
    stepSec?: number;
    minConfidence?: number;
    minDeltaSec?: number;
  }): { offset: number; confidence: number } | null {
    const minSamples = options?.force ? 14 : ALIGNMENT_MIN_SAMPLES;
    if (this.spokenCues.length < 3 || this.samples.length < minSamples) {
      this.alignmentConfidence = 0;
      this.alignmentLocked = false;
      return null;
    }

    let speechSampleCount = 0;
    let speechSegments = 0;
    let inSpeechSegment = false;
    let confidenceWeight = 0;
    for (const sample of this.samples) {
      const isSpeech = sample.speech >= 0.45 && sample.music < 0.86;
      if (isSpeech) {
        speechSampleCount++;
        if (!inSpeechSegment) speechSegments++;
        inSpeechSegment = true;
      } else {
        inSpeechSegment = false;
      }
      confidenceWeight += sample.speech;
    }

    const minSpeechSamples = options?.force ? 5 : ALIGNMENT_MIN_SPEECH_SAMPLES;
    if (speechSampleCount < minSpeechSamples || speechSegments < (options?.force ? 1 : 2)) {
      this.alignmentConfidence = 0;
      this.alignmentLocked = false;
      return null;
    }

    const hasNearestCueStartWithin = (targetTime: number, maxDiff = 0.55): number => {
      const starts = this.spokenCueIndex.starts;
      if (!starts.length || targetTime < 0) return 0;
      let lo = 0;
      let hi = starts.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (starts[mid] < targetTime) lo = mid + 1;
        else hi = mid - 1;
      }
      let bestDist = Infinity;
      if (lo < starts.length) bestDist = Math.min(bestDist, Math.abs(starts[lo] - targetTime));
      if (lo > 0) bestDist = Math.min(bestDist, Math.abs(starts[lo - 1] - targetTime));
      return bestDist <= maxDiff ? clamp(1 - bestDist / maxDiff) : 0;
    };

    const scoreCandidate = (candidateOffset: number): { confidence: number; cueSampleCount: number } => {
      let cueSampleCount = 0;
      let matchedSpeechCount = 0;
      let nonSpeechCueCount = 0;
      let matchWeight = 0;

      for (const sample of this.samples) {
        const cueTime = sample.t - candidateOffset;
        if (cueTime < 0) continue;
        const isSpeech = sample.speech >= 0.45 && sample.music < 0.86;
        const cueActive = isTimeInSpokenCue(this.spokenCueIndex, cueTime, 0.10);

        if (isSpeech && cueActive) {
          matchedSpeechCount++;
          matchWeight += sample.speech;
        }
        if (cueActive) {
          cueSampleCount++;
          if (!isSpeech && sample.music < 0.35) nonSpeechCueCount++;
        }
      }

      if (cueSampleCount < 3 || matchedSpeechCount === 0) {
        return { confidence: 0, cueSampleCount };
      }

      const recall = matchedSpeechCount / Math.max(1, speechSampleCount);
      const precision = matchedSpeechCount / Math.max(1, cueSampleCount);
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
      const cueMismatchPenalty = nonSpeechCueCount / Math.max(1, cueSampleCount);
      const meanSpeech = matchWeight / Math.max(1, matchedSpeechCount);
      const evidenceFactor = clamp(speechSampleCount / 24) * clamp(confidenceWeight / Math.max(1, this.samples.length) / 0.32);

      let onsetScore = 0;
      if (this.speechOnsets.length > 0) {
        let onsetHitSum = 0;
        for (const onset of this.speechOnsets) {
          onsetHitSum += hasNearestCueStartWithin(onset - candidateOffset, 0.65);
        }
        onsetScore = onsetHitSum / this.speechOnsets.length;
      }

      const confidence = clamp(
        f1 * 0.60 +
        meanSpeech * 0.18 +
        evidenceFactor * 0.10 +
        onsetScore * 0.12 -
        cueMismatchPenalty * 0.12
      );

      return { confidence, cueSampleCount };
    };

    const maxSearch = Math.max(0.1, Math.min(0.3, safeNumber(options?.maxSearchSec, 0.3)));
    const coarseStep = Math.max(0.1, Math.min(0.3, safeNumber(options?.stepSec, 0.1)));

    let bestOffset = clamp(Math.round(this.currentOffsetSec * 10) / 10, -maxSearch, maxSearch);
    let bestConfidence = 0;
    let bestObjective = -1;

    const consider = (cand: number) => {
      const clampedCand = clamp(cand, -maxSearch, maxSearch);
      const rounded = Math.round(clampedCand * 10) / 10;
      const res = scoreCandidate(rounded);
      // Gentle anchor toward 0s so noisy audio never shifts captions unnecessarily
      const objective = res.confidence - Math.abs(rounded) * 0.015;
      if (objective > bestObjective) {
        bestObjective = objective;
        bestConfidence = res.confidence;
        bestOffset = rounded;
      }
    };

    consider(0);
    consider(this.currentOffsetSec);
    for (let s = -maxSearch; s <= maxSearch + 1e-6; s += coarseStep) {
      consider(s);
    }

    const threshold = Math.max(
      options?.force ? 0.45 : ALIGNMENT_MIN_CONFIDENCE,
      options?.minConfidence ?? 0
    );
    this.alignmentConfidence = bestConfidence;
    this.alignmentLocked = bestConfidence >= threshold;

    if (bestConfidence < threshold) return null;

    const minDelta = Math.max(0.09, options?.minDeltaSec ?? 0.1);
    const roundedBest = clamp(Math.round(bestOffset * 10) / 10, -0.3, 0.3);
    const currentScore = scoreCandidate(this.currentOffsetSec).confidence;
    if (
      !options?.force &&
      (Math.abs(roundedBest - this.currentOffsetSec) < minDelta ||
        bestConfidence < currentScore + 0.04)
    ) {
      return { offset: this.currentOffsetSec, confidence: currentScore };
    }

    return { offset: roundedBest, confidence: bestConfidence };
  }

  /**
   * Returns the exact original timestamp of the next spoken cue. No lead-in,
   * offset, or anticipatory seek is added.
   */
  public findNextSpeechTime(videoCurrentTime: number): number | null {
    if (!Number.isFinite(videoCurrentTime) || this.spokenCues.length === 0) return null;
    const target = Math.max(0, videoCurrentTime);

    let low = 0;
    let high = this.spokenCues.length - 1;
    let nextIndex = this.spokenCues.length;

    while (low <= high) {
      const middle = (low + high) >>> 1;
      if (this.spokenCues[middle].start > target) {
        nextIndex = middle;
        high = middle - 1;
      } else {
        low = middle + 1;
      }
    }

    return nextIndex < this.spokenCues.length ? this.spokenCues[nextIndex].start : null;
  }

  public getIsAudioActive(): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return now - this.lastAudibleAtMs <= AUDIO_ACTIVE_HOLD_MS;
  }

  public getCurrentMode(): AudioSceneMode {
    return this.currentMode;
  }

  /** True means the original subtitle timestamps show reasonable speech overlap. */
  public isLocked(): boolean {
    return this.alignmentLocked;
  }

  public getAlignmentConfidence(): number {
    return this.alignmentConfidence;
  }

  public hasEnoughContrastForDebug(): boolean {
    return this.totalNonSilentFrames >= 8 && this.speechOnsets.length >= 2;
  }
}
