import {
  clampDimension,
  isValidImageDataUrl,
  runHuggingFaceImageToImage,
  runHuggingFaceImageToText,
  runHuggingFaceTextToImage,
  type ImageDescribeRequest,
  type ImageDescribeResult,
  type ImageGenerateRequest,
  type ImageGenerateResult,
} from './hfImageAssistant';

export type AspectRatioOption = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

export interface NormalizedImageInfo {
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  targetWidth: number;
  targetHeight: number;
  aspectLabel: string;
}

export function getDimensionsForAspectRatio(
  aspectRatio: AspectRatioOption,
  qualityPreset: 'fast' | 'balanced' | 'best'
): { width: number; height: number } {
  const highRes = qualityPreset !== 'fast';
  switch (aspectRatio) {
    case '16:9':
      return highRes ? { width: 1280, height: 720 } : { width: 1024, height: 576 };
    case '9:16':
      return highRes ? { width: 720, height: 1280 } : { width: 576, height: 1024 };
    case '4:3':
      return highRes ? { width: 1152, height: 864 } : { width: 896, height: 672 };
    case '3:4':
      return highRes ? { width: 864, height: 1152 } : { width: 672, height: 896 };
    case '1:1':
    default:
      return highRes ? { width: 1024, height: 1024 } : { width: 768, height: 768 };
  }
}

export function computeAspectLockedDimensions(naturalW: number, naturalH: number): {
  width: number;
  height: number;
  aspectLabel: string;
} {
  if (!naturalW || !naturalH) {
    return { width: 1024, height: 1024, aspectLabel: '1:1' };
  }
  const ratio = naturalW / naturalH;
  // Target longest side = 1024px (or bump shorter side up to >= 512px if very tall/wide) so diffusion edit models retain high detail
  let targetW: number;
  let targetH: number;
  if (ratio >= 1) {
    targetW = 1024;
    targetH = Math.round(1024 / ratio);
    if (targetH < 512) {
      targetH = 512;
      targetW = Math.min(1408, Math.round(512 * ratio));
    }
  } else {
    targetH = 1024;
    targetW = Math.round(1024 * ratio);
    if (targetW < 512) {
      targetW = 512;
      targetH = Math.min(1408, Math.round(512 / ratio));
    }
  }

  const width = clampDimension(targetW, 1024);
  const height = clampDimension(targetH, 1024);
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(naturalW, naturalH);
  const rw = Math.round(naturalW / d);
  const rh = Math.round(naturalH / d);
  const aspectLabel = rw <= 24 && rh <= 24 ? `${rw}:${rh}` : `${ratio.toFixed(2)}:1`;
  return { width, height, aspectLabel };
}

export async function normalizeImageForHuggingFace(source: File | string): Promise<NormalizedImageInfo> {
  const rawUrl =
    typeof source === 'string'
      ? source
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => reject(new Error('Could not read the selected image file.'));
          reader.readAsDataURL(source);
        });

  if (!rawUrl || (!rawUrl.startsWith('data:image/') && !rawUrl.startsWith('blob:'))) {
    throw new Error('Please choose a valid PNG, JPEG, or WebP image.');
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Browser could not decode this image file. Try PNG, JPEG, or WebP.'));
    el.src = rawUrl;
  });

  const naturalWidth = img.naturalWidth || 1024;
  const naturalHeight = img.naturalHeight || 1024;
  const locked = computeAspectLockedDimensions(naturalWidth, naturalHeight);

  // Normalize onto crisp PNG/JPEG canvas matching exact locked aspect dimensions when upscaling tiny images (< 512px) or downscaling huge (> 1408px)
  const needsCanvasResize =
    Math.min(naturalWidth, naturalHeight) < 512 ||
    Math.max(naturalWidth, naturalHeight) > 1024 ||
    !isValidImageDataUrl(rawUrl);

  let finalDataUrl = rawUrl;
  if (needsCanvasResize) {
    const canvas = document.createElement('canvas');
    canvas.width = locked.width;
    canvas.height = locked.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, locked.width, locked.height);
      finalDataUrl = canvas.toDataURL('image/png');
    }
  }

  return {
    dataUrl: finalDataUrl,
    naturalWidth,
    naturalHeight,
    targetWidth: locked.width,
    targetHeight: locked.height,
    aspectLabel: locked.aspectLabel,
  };
}

export async function generateOrEditImageClient(
  payload: ImageGenerateRequest,
  signal?: AbortSignal
): Promise<ImageGenerateResult> {
  let serverResult: (ImageGenerateResult & { quotaExhaustedOnServer?: boolean }) | null = null;
  try {
    const res = await fetch('/api/ai/image/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    const json = (await res.json().catch(() => null)) as
      | (ImageGenerateResult & { quotaExhaustedOnServer?: boolean })
      | null;
    if (res.ok && json?.success && json.imageDataUrl) {
      return json;
    }
    serverResult = json;
  } catch (err: any) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      return { success: false, error: 'Cancelled' };
    }
  }

  if (signal?.aborted) {
    return { success: false, error: 'Cancelled' };
  }

  // If server returned an input validation error (not quota / transient failure), surface it immediately
  if (
    serverResult?.error &&
    !serverResult.quotaExhaustedOnServer &&
    !serverResult.quotaExhausted &&
    /required|please enter|invalid or oversized/i.test(serverResult.error)
  ) {
    return { success: false, error: serverResult.error };
  }

  // Browser-direct CORS retry to *.hf.space (uses the visitor's own ZeroGPU IP quota!)
  const directRes =
    payload.mode === 'image-to-image'
      ? await runHuggingFaceImageToImage(payload)
      : await runHuggingFaceTextToImage({ ...payload, allowPollinationsFallback: true });

  if (directRes.success && directRes.imageDataUrl) {
    return directRes;
  }

  return {
    success: false,
    error: directRes.error || serverResult?.error || 'Image generation models are temporarily busy. Please try again.',
  };
}

export async function describeImageClient(
  payload: ImageDescribeRequest,
  signal?: AbortSignal
): Promise<ImageDescribeResult> {
  let serverResult: (ImageDescribeResult & { quotaExhaustedOnServer?: boolean }) | null = null;
  try {
    const res = await fetch('/api/ai/image/describe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    const json = (await res.json().catch(() => null)) as
      | (ImageDescribeResult & { quotaExhaustedOnServer?: boolean })
      | null;
    if (
      res.ok &&
      json?.success &&
      json.text &&
      (!json.quotaExhaustedOnServer || payload.taskHint === 'caption')
    ) {
      return json;
    }
    serverResult = json;
  } catch (err: any) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      return { success: false, error: 'Cancelled' };
    }
  }

  if (signal?.aborted) {
    return { success: false, error: 'Cancelled' };
  }

  // Browser-direct CORS retry against *.hf.space if server quota was exhausted
  const directRes = await runHuggingFaceImageToText(payload);
  if (directRes.success && directRes.text) {
    return directRes;
  }

  if (serverResult?.success && serverResult.text) {
    return serverResult;
  }

  return {
    success: false,
    error: directRes.error || serverResult?.error || 'Could not analyze this image right now. Please try again.',
  };
}
