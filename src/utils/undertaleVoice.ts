/**
 * Undertale Voice Audio Engine using Web Audio API & Toriel audio samples.
 */

let audioCtx: AudioContext | null = null;
let normalBuffer: AudioBuffer | null = null;
let seriousBuffer: AudioBuffer | null = null;
let isLoaded = false;
let activeSourceNode: AudioBufferSourceNode | null = null;

export async function initUndertaleVoice() {
  if (isLoaded || typeof window === 'undefined') return;
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    const [resNormal, resSerious] = await Promise.all([
      fetch('/assets/aistudio/voice_toriel_10b896c7.mp3').catch(() => null),
      fetch('/assets/aistudio/voice_toriel__mp3cut.net__9a0fa7c8.mp3').catch(() => null),
    ]);

    if (resNormal && resNormal.ok) {
      const arr = await resNormal.arrayBuffer();
      normalBuffer = await audioCtx.decodeAudioData(arr);
    }
    if (resSerious && resSerious.ok) {
      const arr = await resSerious.arrayBuffer();
      seriousBuffer = await audioCtx.decodeAudioData(arr);
    }
    isLoaded = true;
  } catch (err) {
    console.warn('Undertale voice preload warning:', err);
  }
}

export async function unlockAndPreload() {
  await initUndertaleVoice();
  if (audioCtx && audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
}

export function playUndertaleBlip(serious: boolean | string = false, pitchMultiplier = 1.0) {
  if (typeof window === 'undefined') return;
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }

    const isSerious = serious === true || serious === 'serious';
    const buf = isSerious ? (seriousBuffer || normalBuffer) : (normalBuffer || seriousBuffer);
    if (!buf || !audioCtx) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = isSerious ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(isSerious ? 180 : 320, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.06);
      return;
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.4, Math.min(2.5, pitchMultiplier * (isSerious ? 0.75 : 1.0)));

    const gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(0.25, audioCtx.currentTime);

    src.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    activeSourceNode = src;
    src.start(0);
  } catch (err) {
    // Ignore audio autoplay restrictions
  }
}

export function stopUndertaleVoice() {
  try {
    if (activeSourceNode) {
      activeSourceNode.stop();
      activeSourceNode = null;
    }
  } catch {}
}

// Cleanup all audio resources when the page unloads
export function cleanupUndertaleVoice() {
  try {
    stopUndertaleVoice();
    if (audioCtx) {
      audioCtx.close();
      audioCtx = null;
    }
    normalBuffer = null;
    seriousBuffer = null;
    isLoaded = false;
  } catch {}
}

// Add beforeunload event listener to clean up audio when window closes
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', cleanupUndertaleVoice);
}

export function isSeriousDialogText(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return (
    lower.includes('cannot') ||
    lower.includes("can't") ||
    lower.includes('refuse') ||
    lower.includes('error') ||
    lower.includes('sorry') ||
    lower.includes('mistake') ||
    lower.includes('unable') ||
    lower.includes('stop') ||
    lower.includes('warning')
  );
}

export function isSeriousAtPosition(text: string, index: number): boolean {
  const sub = text.substring(0, index + 1);
  return isSeriousDialogText(sub);
}

export function getUndertaleCharDelay(
  textOrChar: string,
  indexOrText?: string | number,
  seriousOrIndex?: boolean | number
): number {
  let serious = false;
  let char = '';
  if (typeof indexOrText === 'number' && typeof seriousOrIndex === 'boolean') {
    // Called as (text, index, serious)
    const text = textOrChar;
    const index = indexOrText;
    serious = seriousOrIndex;
    char = text[index] ?? '';
  } else {
    // Called as (char, text, index)
    char = textOrChar;
    const text = typeof indexOrText === 'string' ? indexOrText : '';
    const index = typeof seriousOrIndex === 'number' ? seriousOrIndex : 0;
    serious = isSeriousAtPosition(text, index);
  }

  if (char === '.' || char === '!' || char === '?') return 280;
  if (char === ',' || char === ';') return 160;
  if (char === '\n') return 220;
  if (char === ' ') return 45;
  if (serious) return 65;
  return 32;
}

export function shouldPlayVoiceBlip(char: string, stepCounter = 0): number | boolean {
  if (!char || char.trim() === '') return false;
  return true;
}

export const undertaleVoice = {
  init: initUndertaleVoice,
  unlockAndPreload,
  play: playUndertaleBlip,
  playBlip: playUndertaleBlip,
  stop: stopUndertaleVoice,
  isSerious: isSeriousDialogText,
  getDelay: getUndertaleCharDelay,
  shouldBlip: shouldPlayVoiceBlip,
};
