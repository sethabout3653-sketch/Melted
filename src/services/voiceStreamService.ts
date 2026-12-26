import type { AssistantVoiceId } from './localAssistantEngine';

export function cleanSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[#*_~>|]/g, ' ')
    // Preserve expressive punctuation (! ? ... , — ') so voices emote naturally
    .replace(/\s+/g, ' ')
    .trim();
}

interface QueuedSpeechItem {
  text: string;
  isStreamUrl: boolean;
  streamUrl?: string;
  blobPromise?: Promise<{ url: string | null; error?: string }>;
}

/**
 * Real-time neural voice sentence-streaming player.
 * - First sentence streams directly (/api/assistant/tts) for minimal first-word latency.
 * - Subsequent sentences prefetch in parallel while current audio plays for zero-gap transitions.
 * - Uses real server-side neural voices — never falls back to fake robotic browser speechSynthesis.
 * - Exposes a live output amplitude level (0..1) via Web Audio AnalyserNode for voice orb animations.
 */
export class StreamingSpeechPlayer {
  private voiceId: AssistantVoiceId;
  private rate: number;
  private consumedIdx = 0;
  private queuedCount = 0;
  private queue: QueuedSpeechItem[] = [];
  private isPlayingLoop = false;
  private stopped = false;
  private flushed = false;
  private abortController = new AbortController();
  private activeAudio: HTMLAudioElement | null = null;
  private blobUrls: string[] = [];
  private doneResolvers: Array<() => void> = [];
  private onSpeakingChange?: (speaking: boolean) => void;
  private onError?: (message: string) => void;
  private reportedError = false;

  // Web Audio output amplitude tracking
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;

  constructor(options: {
    voiceId: AssistantVoiceId;
    rate?: number;
    onSpeakingChange?: (speaking: boolean) => void;
    onError?: (message: string) => void;
  }) {
    this.voiceId = options.voiceId;
    this.rate = options.rate ?? 6;
    this.onSpeakingChange = options.onSpeakingChange;
    this.onError = options.onError;
  }

  public setVoice(voiceId: AssistantVoiceId): void {
    this.voiceId = voiceId;
  }

  public getOutputLevel(): number {
    if (!this.analyser || !this.dataArray || !this.activeAudio || this.activeAudio.paused) {
      return 0;
    }
    try {
      this.analyser.getByteTimeDomainData(this.dataArray);
      let sum = 0;
      for (let i = 0; i < this.dataArray.length; i++) {
        const v = (this.dataArray[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / this.dataArray.length);
      return Math.min(1, rms * 3.8);
    } catch {
      return 0;
    }
  }

  /**
   * Call on every SSE text delta with the full accumulated assistant text so far.
   * Automatically extracts completed clauses/sentences and starts synthesizing immediately.
   */
  public pushFullText(fullText: string): void {
    if (this.stopped) return;
    const remaining = fullText.slice(this.consumedIdx);
    if (!remaining) return;

    let localCursor = 0;
    while (localCursor < remaining.length) {
      const slice = remaining.slice(localCursor);
      const isFirstChunk = this.queuedCount === 0;
      const splitAt = this.findSplitIndex(slice, isFirstChunk);
      if (splitAt === -1) break;

      const rawPiece = slice.slice(0, splitAt);
      localCursor += splitAt;
      const clean = cleanSpeechText(rawPiece);
      if (clean.length >= 2) {
        this.enqueueChunk(clean);
      }
    }

    if (localCursor > 0) {
      this.consumedIdx += localCursor;
    }
  }

  /**
   * Call once the SSE stream finishes to speak any remaining tail fragment.
   */
  public flush(finalFullText: string): void {
    if (this.stopped) return;
    this.flushed = true;
    const tail = finalFullText.slice(this.consumedIdx);
    this.consumedIdx = finalFullText.length;
    const clean = cleanSpeechText(tail);
    if (clean.length >= 1) {
      this.enqueueChunk(clean);
    }
    this.checkDone();
  }

  /**
   * Speak a complete message immediately (used by per-message speaker button).
   */
  public speakNow(fullText: string): void {
    this.pushFullText(fullText);
    this.flush(fullText);
  }

  public waitUntilDone(): Promise<void> {
    if (this.stopped || (this.flushed && !this.isPlayingLoop && this.queue.length === 0)) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.doneResolvers.push(resolve);
    });
  }

  public stop(): void {
    this.stopped = true;
    this.flushed = true;
    this.abortController.abort();
    this.queue = [];
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {}
      this.activeAudio = null;
    }
    for (const url of this.blobUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
    this.blobUrls = [];
    this.isPlayingLoop = false;
    this.onSpeakingChange?.(false);
    this.resolveAllDone();
  }

  public dispose(): void {
    this.stop();
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {}
      this.audioCtx = null;
      this.analyser = null;
      this.dataArray = null;
    }
  }

  private findSplitIndex(text: string, isFirstChunk: boolean): number {
    // 1. Instant sentence break (. ! ? or newline) — fires after only 6 characters on first chunk
    const sentenceRe = /([.!?](?=\s|$)|\n+)/g;
    let m: RegExpExecArray | null;
    while ((m = sentenceRe.exec(text)) !== null) {
      const idx = m.index + m[0].length;
      if (idx >= (isFirstChunk ? 6 : 14)) {
        const prefix = text.slice(Math.max(0, m.index - 4), m.index + 1);
        if (/\b(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|etc)\.$/i.test(prefix)) continue;
        return idx;
      }
    }

    // 2. Immediate clause break on comma/colon/semicolon once >= 18 chars for instant speech start
    if (isFirstChunk && text.length >= 18) {
      const clauseRe = /([,;:])\s+/g;
      while ((m = clauseRe.exec(text)) !== null) {
        const idx = m.index + m[0].length;
        if (idx >= 16) return idx;
      }
    }

    // 3. Early word boundary fallback for rapid first-word playback
    const maxLen = isFirstChunk ? 60 : 130;
    if (text.length >= maxLen) {
      const lastSpace = text.lastIndexOf(' ', maxLen);
      if (lastSpace > 16) return lastSpace + 1;
      return maxLen;
    }

    return -1;
  }

  private enqueueChunk(text: string): void {
    if (this.stopped) return;
    const isFirst = this.queuedCount === 0 && !this.isPlayingLoop;
    this.queuedCount++;

    if (isFirst && text.length <= 260) {
      const qs = new URLSearchParams({
        text,
        voice: this.voiceId,
        rate: String(this.rate),
      });
      this.queue.push({
        text,
        isStreamUrl: true,
        streamUrl: `/api/assistant/tts?${qs.toString()}`,
      });
    } else {
      const blobPromise = this.fetchTtsBlobUrl(text);
      this.queue.push({
        text,
        isStreamUrl: false,
        blobPromise,
      });
    }

    if (!this.isPlayingLoop) {
      void this.drainQueue();
    }
  }

  private async fetchTtsBlobUrl(text: string): Promise<{ url: string | null; error?: string }> {
    if (this.stopped) return { url: null };
    try {
      const res = await fetch('/api/assistant/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice: this.voiceId,
          rate: this.rate,
        }),
        signal: this.abortController.signal,
      });
      if (!res.ok) {
        let errMsg = `Voice synthesis failed (HTTP ${res.status})`;
        try {
          const data = await res.json();
          if (typeof data?.error === 'string' && data.error.trim()) {
            errMsg = data.error.trim();
          }
        } catch {}
        return { url: null, error: errMsg };
      }
      const blob = await res.blob();
      if (this.stopped || blob.size < 100) {
        return { url: null, error: 'Empty audio returned by voice service.' };
      }
      const url = URL.createObjectURL(blob);
      this.blobUrls.push(url);
      return { url };
    } catch (err: any) {
      if (err?.name === 'AbortError') return { url: null };
      return { url: null, error: err?.message || 'Could not reach speech synthesis endpoint.' };
    }
  }

  private attachAnalyser(audio: HTMLAudioElement): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const source = this.audioCtx.createMediaElementSource(audio);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      analyser.connect(this.audioCtx.destination);
      this.analyser = analyser;
      this.dataArray = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      // Playback still works cleanly without analyser if restricted
    }
  }

  private playAudioUrl(url: string): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (this.stopped) {
        resolve(false);
        return;
      }
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = url;
      this.activeAudio = audio;
      this.attachAnalyser(audio);

      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (this.activeAudio === audio) this.activeAudio = null;
        audio.onended = null;
        audio.onerror = null;
        resolve(ok);
      };

      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => finish(false));
      }
    });
  }

  private emitErrorOnce(msg: string): void {
    if (this.reportedError || this.stopped) return;
    this.reportedError = true;
    this.onError?.(msg);
  }

  private async drainQueue(): Promise<void> {
    if (this.isPlayingLoop) return;
    this.isPlayingLoop = true;
    this.onSpeakingChange?.(true);

    try {
      while (!this.stopped && this.queue.length > 0) {
        const item = this.queue.shift()!;
        let played = false;
        let lastError: string | undefined;

        if (item.isStreamUrl && item.streamUrl) {
          played = await this.playAudioUrl(item.streamUrl);
          if (!played && !this.stopped) {
            const retry = await this.fetchTtsBlobUrl(item.text);
            if (retry.url && !this.stopped) {
              played = await this.playAudioUrl(retry.url);
            } else if (retry.error) {
              lastError = retry.error;
            }
          }
        } else if (item.blobPromise) {
          const res = await item.blobPromise;
          if (res.url && !this.stopped) {
            played = await this.playAudioUrl(res.url);
          } else {
            lastError = res.error;
            // One clean retry if transient network blip occurred
            if (!this.stopped && !/not configured|API key|401|403/i.test(lastError || '')) {
              const retry = await this.fetchTtsBlobUrl(item.text);
              if (retry.url && !this.stopped) {
                played = await this.playAudioUrl(retry.url);
              } else if (retry.error) {
                lastError = retry.error;
              }
            }
          }
        }

        if (!played && !this.stopped && lastError) {
          this.emitErrorOnce(lastError);
          if (/not configured|API key|401|403/i.test(lastError)) {
            this.queue = [];
            break;
          }
        }
      }
    } finally {
      this.isPlayingLoop = false;
      if (this.queue.length === 0) {
        this.onSpeakingChange?.(false);
        this.checkDone();
      } else if (!this.stopped) {
        void this.drainQueue();
      }
    }
  }

  private checkDone(): void {
    if (this.flushed && !this.isPlayingLoop && this.queue.length === 0) {
      this.resolveAllDone();
    }
  }

  private resolveAllDone(): void {
    const resolvers = this.doneResolvers.splice(0, this.doneResolvers.length);
    for (const r of resolvers) r();
  }
}

export async function transcribeAudioBlob(blob: Blob, signal?: AbortSignal): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const audioBase64 = btoa(binary);

  const res = await fetch('/api/assistant/stt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      audioBase64,
      mimeType: blob.type || 'audio/webm',
    }),
  });
  if (!res.ok) {
    throw new Error('Could not transcribe audio.');
  }
  const data = await res.json();
  return typeof data?.text === 'string' ? data.text.trim() : '';
}
