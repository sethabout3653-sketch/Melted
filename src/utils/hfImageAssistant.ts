import {
  AUTO_MODEL_ID,
  IMAGE_GEN_MODELS,
  IMAGE_TO_IMAGE_MODELS,
  IMAGE_TO_TEXT_MODELS,
  type FreeModelInfo,
} from '../data/freeModelsCatalog';

export type ImageAIMode = 'text-to-image' | 'image-to-image' | 'image-to-text';

export interface GradioFileData {
  path: string;
  url: string;
  orig_name: string;
  size: number;
  mime_type: string;
  meta: { _type: 'gradio.FileData' };
}

export interface ImageGenerateRequest {
  mode: 'text-to-image' | 'image-to-image';
  prompt: string;
  negativePrompt?: string;
  model?: string;
  width?: number;
  height?: number;
  steps?: number;
  guidanceScale?: number;
  seed?: number;
  randomizeSeed?: boolean;
  sourceImageDataUrl?: string;
  huggingFaceKey?: string;
  allowPollinationsFallback?: boolean;
}

export interface ImageGenerateResult {
  success: boolean;
  imageDataUrl?: string;
  width?: number;
  height?: number;
  modelUsed?: string;
  quotaExhausted?: boolean;
  error?: string;
}

export interface ImageDescribeRequest {
  imageDataUrl: string;
  prompt?: string;
  taskHint?: 'detailed' | 'caption' | 'ocr' | 'prompt_reverse' | 'qa';
  model?: string;
  huggingFaceKey?: string;
}

export interface ImageDescribeResult {
  success: boolean;
  text?: string;
  caption?: string;
  modelUsed?: string;
  quotaExhausted?: boolean;
  error?: string;
}

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const DATA_URL_REGEX = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i;

export function getModelsForTask(mode: 'chat' | ImageAIMode, chatModels: FreeModelInfo[]): FreeModelInfo[] {
  switch (mode) {
    case 'text-to-image':
      return IMAGE_GEN_MODELS;
    case 'image-to-image':
      return IMAGE_TO_IMAGE_MODELS;
    case 'image-to-text':
      return IMAGE_TO_TEXT_MODELS;
    default:
      return chatModels;
  }
}

export function isValidImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 18 * 1024 * 1024) return false;
  const match = trimmed.match(DATA_URL_REGEX);
  if (!match) return false;
  const approxBytes = Math.floor((match[2].replace(/\s+/g, '').length * 3) / 4);
  return approxBytes > 16 && approxBytes <= MAX_IMAGE_BYTES;
}

export function isSafeDisplayImageSrc(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) {
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isAllowedHfSpaceUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname.toLowerCase().endsWith('.hf.space');
  } catch {
    return false;
  }
}

export function clampDimension(val: unknown, fallback = 1024): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  const clamped = Math.min(1408, Math.max(256, Math.round(num)));
  return Math.max(256, Math.round(clamped / 16) * 16);
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function parseImageDataUrl(dataUrl: string): { mimeType: string; ext: string; bytes: Uint8Array } | null {
  const match = dataUrl.trim().match(DATA_URL_REGEX);
  if (!match) return null;
  let mimeType = match[1].toLowerCase();
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  const bytes = decodeBase64ToBytes(match[2]);
  if (bytes.length < 16 || bytes.length > MAX_IMAGE_BYTES) return null;
  const ext = mimeType.split('/')[1] || 'png';
  return { mimeType, ext: ext === 'jpeg' ? 'jpg' : ext, bytes };
}

function isQuotaErrorText(err: string): boolean {
  const lower = err.toLowerCase();
  return (
    lower.includes('zerogpu') ||
    lower.includes('quota') ||
    lower.includes('too many requests') ||
    lower.includes('429') ||
    lower.includes('sign in') ||
    lower.includes('anonymous user')
  );
}

export async function uploadImageToGradioSpace(
  baseUrl: string,
  imageDataUrl: string,
  huggingFaceKey?: string,
  timeoutMs = 15000
): Promise<{ fileData?: GradioFileData; error?: string }> {
  if (!isAllowedHfSpaceUrl(baseUrl)) {
    return { error: 'Invalid Hugging Face Space host.' };
  }
  const parsed = parseImageDataUrl(imageDataUrl);
  if (!parsed) {
    return { error: 'Invalid or oversized source image. Please use PNG, JPEG, or WebP under 12 MB.' };
  }

  const form = new FormData();
  const arrayBuffer = new ArrayBuffer(parsed.bytes.byteLength);
  new Uint8Array(arrayBuffer).set(parsed.bytes);
  const blob = new Blob([arrayBuffer], { type: parsed.mimeType });
  const origName = `input_image.${parsed.ext}`;
  form.append('files', blob, origName);

  const headers: Record<string, string> = {};
  if (huggingFaceKey && huggingFaceKey.startsWith('hf_')) {
    headers.Authorization = `Bearer ${huggingFaceKey}`;
  }

  try {
    const res = await fetch(`${baseUrl}/gradio_api/upload`, {
      method: 'POST',
      headers,
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { error: `Upload failed (${res.status}): ${txt.slice(0, 120)}` };
    }
    const uploaded = (await res.json().catch(() => null)) as string[] | null;
    const remotePath = Array.isArray(uploaded) ? uploaded[0] : '';
    if (!remotePath || typeof remotePath !== 'string') {
      return { error: 'Space upload did not return a file path.' };
    }

    return {
      fileData: {
        path: remotePath,
        url: `${baseUrl}/gradio_api/file=${remotePath}`,
        orig_name: origName,
        size: parsed.bytes.length,
        mime_type: parsed.mimeType,
        meta: { _type: 'gradio.FileData' },
      },
    };
  } catch (err: any) {
    return { error: err?.message || 'Image upload failed' };
  }
}

async function callGradioSpaceSse(
  baseUrl: string,
  endpoint: string,
  data: any[],
  huggingFaceKey?: string,
  timeoutMs = 55000
): Promise<{ ok: boolean; data?: any[]; error?: string; quotaExhausted?: boolean }> {
  if (!isAllowedHfSpaceUrl(baseUrl)) {
    return { ok: false, error: 'Disallowed Space host' };
  }

  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  const executeSingle = async (useAuth: boolean) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (useAuth && huggingFaceKey && huggingFaceKey.startsWith('hf_')) {
      headers.Authorization = `Bearer ${huggingFaceKey}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const postRes = await fetch(`${baseUrl}/gradio_api/call/${cleanEndpoint}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ data }),
        signal: controller.signal,
      });

      if (!postRes.ok) {
        const bodyTxt = await postRes.text().catch(() => '');
        const msg = `HTTP ${postRes.status}: ${bodyTxt.slice(0, 160)}`;
        return { status: postRes.status, ok: false, error: msg, quotaExhausted: postRes.status === 429 || isQuotaErrorText(msg) };
      }

      const postJson = (await postRes.json().catch(() => null)) as { event_id?: string } | null;
      if (!postJson?.event_id) {
        return { status: 502, ok: false, error: 'Missing event_id from Hugging Face Space' };
      }

      const sseRes = await fetch(`${baseUrl}/gradio_api/call/${cleanEndpoint}/${postJson.event_id}`, {
        headers:
          useAuth && huggingFaceKey && huggingFaceKey.startsWith('hf_')
            ? { Authorization: `Bearer ${huggingFaceKey}` }
            : undefined,
        signal: controller.signal,
      });

      if (!sseRes.ok) {
        const bodyTxt = await sseRes.text().catch(() => '');
        const msg = `SSE HTTP ${sseRes.status}: ${bodyTxt.slice(0, 160)}`;
        return { status: sseRes.status, ok: false, error: msg, quotaExhausted: sseRes.status === 429 || isQuotaErrorText(msg) };
      }

      const sseText = await sseRes.text();
      let currentEvent = '';
      let completeData: any[] | null = null;
      let lastData: any[] | null = null;
      let errorMsg = '';

      for (const rawLine of sseText.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim().toLowerCase();
          continue;
        }
        if (!line.startsWith('data:')) continue;
        const payloadStr = line.slice(5).trim();
        if (!payloadStr || payloadStr === 'null') {
          if (currentEvent === 'error' && !errorMsg) {
            errorMsg = 'Hugging Face Space ZeroGPU quota or execution error';
          }
          continue;
        }
        try {
          const parsed = JSON.parse(payloadStr);
          if (currentEvent === 'error') {
            errorMsg =
              typeof parsed?.error === 'string'
                ? parsed.error
                : typeof parsed?.message === 'string'
                ? parsed.message
                : 'Hugging Face Space returned an error';
          } else if (Array.isArray(parsed)) {
            if (currentEvent === 'complete') completeData = parsed;
            else lastData = parsed;
          }
        } catch {
          if (currentEvent === 'error') errorMsg = payloadStr;
        }
      }

      const finalData = completeData || lastData;
      if (finalData && finalData.length > 0) {
        return { status: 200, ok: true, data: finalData };
      }
      const errOut = errorMsg || 'Hugging Face Space returned empty output';
      return {
        status: 200,
        ok: false,
        error: errOut,
        quotaExhausted: isQuotaErrorText(errOut),
      };
    } catch (err: any) {
      const msg = err?.name === 'AbortError' ? 'Request timed out' : err?.message || 'Space request failed';
      return { status: 500, ok: false, error: msg, quotaExhausted: isQuotaErrorText(msg) };
    } finally {
      clearTimeout(timer);
    }
  };

  const hasKey = Boolean(huggingFaceKey && huggingFaceKey.startsWith('hf_'));
  let attempt = await executeSingle(hasKey);
  if (hasKey && !attempt.ok && (attempt.status === 401 || attempt.status === 403)) {
    attempt = await executeSingle(false);
  }
  return attempt;
}

function findImageUrlInGradioOutput(payload: any, spaceBaseUrl: string): string {
  if (!payload) return '';
  if (typeof payload === 'string') {
    if (isValidImageDataUrl(payload)) return payload;
    if (isAllowedHfSpaceUrl(payload)) return payload;
    return '';
  }
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const found = findImageUrlInGradioOutput(item, spaceBaseUrl);
      if (found) return found;
    }
    return '';
  }
  if (typeof payload === 'object') {
    if (typeof payload.url === 'string' && isAllowedHfSpaceUrl(payload.url)) {
      return payload.url;
    }
    if (typeof payload.path === 'string' && payload.path.startsWith('/') && isAllowedHfSpaceUrl(spaceBaseUrl)) {
      return `${spaceBaseUrl}/gradio_api/file=${payload.path}`;
    }
    if (payload.image) {
      const nested = findImageUrlInGradioOutput(payload.image, spaceBaseUrl);
      if (nested) return nested;
    }
    if (payload.value) {
      const nested = findImageUrlInGradioOutput(payload.value, spaceBaseUrl);
      if (nested) return nested;
    }
  }
  return '';
}

function findTextInGradioOutput(payload: any): string {
  if (!payload) return '';
  if (typeof payload === 'string') return payload.trim();
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const found = findTextInGradioOutput(item);
      if (found) return found;
    }
    return '';
  }
  if (typeof payload === 'object') {
    for (const key of ['text', 'content', 'response', 'caption', 'value']) {
      if (typeof payload[key] === 'string' && payload[key].trim()) {
        return payload[key].trim();
      }
      if (Array.isArray(payload[key])) {
        const nested = findTextInGradioOutput(payload[key]);
        if (nested) return nested;
      }
    }
  }
  return '';
}

async function fetchHfImageAsDataUrl(rawUrl: string, huggingFaceKey?: string): Promise<string> {
  if (isValidImageDataUrl(rawUrl)) return rawUrl;
  if (!isAllowedHfSpaceUrl(rawUrl)) {
    throw new Error('Blocked non-Hugging Face image URL');
  }
  const headers: Record<string, string> = {};
  if (huggingFaceKey && huggingFaceKey.startsWith('hf_')) {
    headers.Authorization = `Bearer ${huggingFaceKey}`;
  }
  const res = await fetch(rawUrl, { headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) {
    throw new Error(`Failed to download generated image (${res.status})`);
  }
  const contentType = (res.headers.get('content-type') || 'image/webp').split(';')[0].trim().toLowerCase();
  const safeMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(contentType)
    ? contentType
    : 'image/webp';
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length < 32 || buf.length > 16 * 1024 * 1024) {
    throw new Error('Generated image payload was invalid or oversized');
  }
  return `data:${safeMime};base64,${encodeBytesToBase64(buf)}`;
}

// ============================================================================
// TEXT-TO-IMAGE (Best Accuracy Hugging Face Models)
// ============================================================================

interface T2ISpaceRunner {
  modelId: string;
  baseUrl: string;
  endpoint: string;
  buildData: (req: {
    prompt: string;
    negativePrompt: string;
    width: number;
    height: number;
    steps: number;
    guidanceScale: number;
    seed: number;
    randomizeSeed: boolean;
  }) => any[];
}

const T2I_SPACES: T2ISpaceRunner[] = [
  {
    modelId: 'black-forest-labs/FLUX.1-dev',
    baseUrl: 'https://black-forest-labs-flux-1-dev.hf.space',
    endpoint: 'infer',
    buildData: (p) => [
      p.prompt,
      p.seed,
      p.randomizeSeed,
      p.width,
      p.height,
      clampNumber(p.guidanceScale, 1, 10, 3.5),
      clampNumber(p.steps, 12, 36, 28),
    ],
  },
  {
    modelId: 'black-forest-labs/FLUX.2-dev',
    baseUrl: 'https://black-forest-labs-flux-2-dev.hf.space',
    endpoint: 'infer',
    buildData: (p) => [
      p.prompt,
      [],
      p.seed,
      p.randomizeSeed,
      p.width,
      p.height,
      clampNumber(p.steps, 12, 36, 28),
      clampNumber(p.guidanceScale, 1, 10, 4.0),
      true,
    ],
  },
  {
    modelId: 'stabilityai/stable-diffusion-3.5-large',
    baseUrl: 'https://stabilityai-stable-diffusion-3-5-large.hf.space',
    endpoint: 'infer',
    buildData: (p) => [
      p.prompt,
      p.negativePrompt,
      p.seed,
      p.randomizeSeed,
      p.width,
      p.height,
      clampNumber(p.guidanceScale, 1, 12, 4.5),
      clampNumber(p.steps, 16, 45, 34),
    ],
  },
  {
    modelId: 'black-forest-labs/FLUX.1-schnell',
    baseUrl: 'https://black-forest-labs-flux-1-schnell.hf.space',
    endpoint: 'infer',
    buildData: (p) => [p.prompt, p.seed, p.randomizeSeed, p.width, p.height, 4],
  },
  {
    modelId: 'mrfakename/Z-Image-Turbo',
    baseUrl: 'https://mrfakename-z-image-turbo.hf.space',
    endpoint: 'generate_image',
    buildData: (p) => [p.prompt, p.height, p.width, 9, p.seed || 42, p.randomizeSeed],
  },
];

async function runHfInferenceRouterTextToImage(
  modelId: string,
  req: {
    prompt: string;
    negativePrompt: string;
    width: number;
    height: number;
    steps: number;
    guidanceScale: number;
  },
  huggingFaceKey: string
): Promise<string | null> {
  if (!huggingFaceKey || !huggingFaceKey.startsWith('hf_')) return null;
  const targetModel = modelId === AUTO_MODEL_ID ? 'black-forest-labs/FLUX.1-dev' : modelId;
  const url = `https://router.huggingface.co/hf-inference/models/${encodeURIComponent(targetModel).replace(/%2F/g, '/')}`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${huggingFaceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        inputs: req.prompt,
        parameters: {
          width: req.width,
          height: req.height,
          num_inference_steps: targetModel.includes('schnell') ? 4 : req.steps,
          guidance_scale: req.guidanceScale,
          ...(req.negativePrompt ? { negative_prompt: req.negativePrompt } : {}),
        },
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length < 64) return null;
    const mime = ct.split(';')[0].trim();
    return `data:${mime};base64,${encodeBytesToBase64(bytes)}`;
  } catch {
    return null;
  }
}

export async function runHuggingFaceTextToImage(req: ImageGenerateRequest): Promise<ImageGenerateResult> {
  const cleanPrompt = String(req.prompt || '').trim().slice(0, 2000);
  if (!cleanPrompt) {
    return { success: false, error: 'Please enter a prompt describing the image you want to create.' };
  }

  const width = clampDimension(req.width, 1024);
  const height = clampDimension(req.height, 1024);
  const steps = Math.round(clampNumber(req.steps, 4, 50, 28));
  const guidanceScale = clampNumber(req.guidanceScale, 1, 15, 3.5);
  const negativePrompt = String(req.negativePrompt || '').trim().slice(0, 800);
  const seed = Number.isFinite(req.seed) ? Math.max(0, Math.round(req.seed!)) : 0;
  const randomizeSeed = req.randomizeSeed !== false;
  const requestedModel = (req.model || AUTO_MODEL_ID).trim();
  const hfKey = (req.huggingFaceKey || '').trim();

  if (hfKey.startsWith('hf_')) {
    const routerImg = await runHfInferenceRouterTextToImage(
      requestedModel,
      { prompt: cleanPrompt, negativePrompt, width, height, steps, guidanceScale },
      hfKey
    );
    if (routerImg) {
      return {
        success: true,
        imageDataUrl: routerImg,
        width,
        height,
        modelUsed: requestedModel === AUTO_MODEL_ID ? 'black-forest-labs/FLUX.1-dev (HF Router)' : `${requestedModel} (HF Router)`,
      };
    }
  }

  let orderedSpaces = T2I_SPACES;
  if (requestedModel && requestedModel !== AUTO_MODEL_ID) {
    const exact = T2I_SPACES.find((s) => s.modelId.toLowerCase() === requestedModel.toLowerCase());
    if (exact) {
      orderedSpaces = [exact, ...T2I_SPACES.filter((s) => s.modelId !== exact.modelId)];
    }
  }

  let sawQuota = false;
  let lastErr = '';

  for (const space of orderedSpaces) {
    const data = space.buildData({
      prompt: cleanPrompt,
      negativePrompt,
      width,
      height,
      steps,
      guidanceScale,
      seed,
      randomizeSeed,
    });
    const res = await callGradioSpaceSse(space.baseUrl, space.endpoint, data, hfKey, 55000);
    if (res.ok && res.data) {
      const rawUrl = findImageUrlInGradioOutput(res.data, space.baseUrl);
      if (rawUrl) {
        try {
          const imageDataUrl = await fetchHfImageAsDataUrl(rawUrl, hfKey);
          return {
            success: true,
            imageDataUrl,
            width,
            height,
            modelUsed: space.modelId,
          };
        } catch (err: any) {
          lastErr = err?.message || 'Failed to read generated image';
          continue;
        }
      }
    }
    if (res.error) lastErr = res.error;
    if (res.quotaExhausted) {
      sawQuota = true;
      break;
    }
  }

  if (req.allowPollinationsFallback) {
    try {
      const encoded = encodeURIComponent(cleanPrompt);
      const pollUrl = `https://image.pollinations.ai/prompt/${encoded}?model=flux&width=${width}&height=${height}&nologo=true`;
      const pollRes = await fetch(pollUrl, { signal: AbortSignal.timeout(35000) });
      if (pollRes.ok) {
        const ct = (pollRes.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
        if (ct.startsWith('image/')) {
          const bytes = new Uint8Array(await pollRes.arrayBuffer());
          if (bytes.length > 256) {
            return {
              success: true,
              imageDataUrl: `data:${ct};base64,${encodeBytesToBase64(bytes)}`,
              width,
              height,
              modelUsed: 'flux (Free Fallback)',
            };
          }
        }
      }
    } catch {}
  }

  return {
    success: false,
    quotaExhausted: sawQuota,
    error: lastErr || 'Hugging Face image generation models are temporarily busy. Please try again.',
  };
}

// ============================================================================
// IMAGE-TO-IMAGE (Strict Source Preservation — No Messing Up)
// ============================================================================

interface I2ISpaceRunner {
  modelId: string;
  baseUrl: string;
  endpoint: string;
  buildData: (
    fileData: GradioFileData,
    params: {
      prompt: string;
      width: number;
      height: number;
      steps: number;
      guidanceScale: number;
      seed: number;
      randomizeSeed: boolean;
    }
  ) => any[];
}

const I2I_SPACES: I2ISpaceRunner[] = [
  {
    modelId: 'black-forest-labs/FLUX.1-Kontext-Dev',
    baseUrl: 'https://black-forest-labs-flux-1-kontext-dev.hf.space',
    endpoint: 'infer',
    buildData: (fileData, p) => [
      fileData,
      p.prompt,
      p.seed,
      p.randomizeSeed,
      clampNumber(p.guidanceScale, 1.5, 6.0, 2.5),
      Math.round(clampNumber(p.steps, 16, 40, 28)),
    ],
  },
  {
    modelId: 'black-forest-labs/FLUX.2-dev',
    baseUrl: 'https://black-forest-labs-flux-2-dev.hf.space',
    endpoint: 'infer',
    buildData: (fileData, p) => [
      p.prompt,
      [{ image: fileData, caption: null }],
      p.seed,
      p.randomizeSeed,
      clampDimension(p.width, 1024),
      clampDimension(p.height, 1024),
      Math.round(clampNumber(p.steps, 16, 36, 28)),
      clampNumber(p.guidanceScale, 1.5, 8.0, 4.0),
      false, // CRITICAL: Keep prompt_upsampling OFF so user's exact edit instruction is preserved cleanly
    ],
  },
  {
    modelId: 'Qwen/Qwen-Image-Edit',
    baseUrl: 'https://qwen-qwen-image-edit.hf.space',
    endpoint: 'infer',
    buildData: (fileData, p) => [
      fileData,
      p.prompt,
      p.seed,
      p.randomizeSeed,
      clampNumber(p.guidanceScale, 1.5, 8.0, 4.0),
      Math.round(clampNumber(p.steps, 20, 50, 40)),
      false, // CRITICAL: Keep rewrite_prompt OFF so source edit targets aren't altered unpredictably
    ],
  },
];

export async function runHuggingFaceImageToImage(req: ImageGenerateRequest): Promise<ImageGenerateResult> {
  const cleanPrompt = String(req.prompt || '').trim().slice(0, 2000);
  if (!cleanPrompt) {
    return { success: false, error: 'Describe the exact edit or transformation to apply to your reference image.' };
  }
  if (!isValidImageDataUrl(req.sourceImageDataUrl)) {
    return {
      success: false,
      error: 'A valid reference image (PNG, JPEG, or WebP) is required for Image-to-Image mode.',
    };
  }

  const width = clampDimension(req.width, 1024);
  const height = clampDimension(req.height, 1024);
  const steps = Math.round(clampNumber(req.steps, 16, 50, 28));
  const guidanceScale = clampNumber(req.guidanceScale, 1.5, 8.0, 2.5);
  const seed = Number.isFinite(req.seed) ? Math.max(0, Math.round(req.seed!)) : 0;
  const randomizeSeed = req.randomizeSeed !== false;
  const requestedModel = (req.model || AUTO_MODEL_ID).trim();
  const hfKey = (req.huggingFaceKey || '').trim();

  let orderedSpaces = I2I_SPACES;
  if (requestedModel && requestedModel !== AUTO_MODEL_ID) {
    const exact = I2I_SPACES.find((s) => s.modelId.toLowerCase() === requestedModel.toLowerCase());
    if (exact) {
      orderedSpaces = [exact, ...I2I_SPACES.filter((s) => s.modelId !== exact.modelId)];
    }
  }

  let sawQuota = false;
  let lastErr = '';

  for (const space of orderedSpaces) {
    const uploaded = await uploadImageToGradioSpace(space.baseUrl, req.sourceImageDataUrl, hfKey, 15000);
    if (!uploaded.fileData) {
      lastErr = uploaded.error || `Failed uploading image to ${space.modelId}`;
      continue;
    }

    const data = space.buildData(uploaded.fileData, {
      prompt: cleanPrompt,
      width,
      height,
      steps,
      guidanceScale,
      seed,
      randomizeSeed,
    });

    const res = await callGradioSpaceSse(space.baseUrl, space.endpoint, data, hfKey, 65000);
    if (res.ok && res.data) {
      const rawUrl = findImageUrlInGradioOutput(res.data, space.baseUrl);
      if (rawUrl) {
        try {
          const imageDataUrl = await fetchHfImageAsDataUrl(rawUrl, hfKey);
          return {
            success: true,
            imageDataUrl,
            width,
            height,
            modelUsed: space.modelId,
          };
        } catch (err: any) {
          lastErr = err?.message || 'Failed downloading edited image';
          continue;
        }
      }
    }
    if (res.error) lastErr = res.error;
    if (res.quotaExhausted) {
      sawQuota = true;
      break;
    }
  }

  return {
    success: false,
    quotaExhausted: sawQuota,
    error: lastErr || 'Hugging Face Image-to-Image models are currently busy. Please retry.',
  };
}

// ============================================================================
// IMAGE-TO-TEXT (High-Accuracy Vision Q&A, OCR & Dense Captioning)
// ============================================================================

async function runHfRouterVision(
  imageDataUrl: string,
  prompt: string,
  modelId: string,
  huggingFaceKey: string
): Promise<{ text?: string; modelUsed?: string }> {
  if (!huggingFaceKey || !huggingFaceKey.startsWith('hf_')) return {};
  const visionCandidates = [
    modelId && modelId !== AUTO_MODEL_ID && !modelId.includes('huggingface-projects') && !modelId.includes('Florence')
      ? modelId
      : 'Qwen/Qwen2.5-VL-72B-Instruct',
    'google/gemma-3-27b-it',
    'meta-llama/Llama-3.2-90B-Vision-Instruct',
  ];

  for (const candidate of Array.from(new Set(visionCandidates))) {
    try {
      const res = await fetch('https://router.huggingface.co/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${huggingFaceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: candidate,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'image_url', image_url: { url: imageDataUrl } },
                { type: 'text', text: prompt },
              ],
            },
          ],
          temperature: 0.15,
          max_tokens: 1400,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) continue;
      const json = (await res.json().catch(() => null)) as any;
      const text = String(json?.choices?.[0]?.message?.content || '').trim();
      if (text) return { text, modelUsed: `${candidate} (HF Router)` };
    } catch {}
  }
  return {};
}

function buildImageToTextPrompt(userPrompt: string, taskHint?: ImageDescribeRequest['taskHint']): string {
  const cleaned = userPrompt.trim();
  if (cleaned) return cleaned;
  switch (taskHint) {
    case 'ocr':
      return 'Extract and transcribe all visible text, numbers, labels, signs, code, and tables in this image accurately, preserving structure and layout.';
    case 'prompt_reverse':
      return 'Write a precise, high-detail image generation prompt describing the exact subject, pose, composition, lighting, color palette, lens/style, and background of this image.';
    case 'caption':
      return 'Provide a clear, accurate caption summarizing what is shown in this image.';
    case 'detailed':
    default:
      return 'Describe this image thoroughly and accurately: identify the main subjects, actions, spatial arrangement, objects, lighting, colors, style, and any readable text without guessing details that are not visible.';
  }
}

export async function runHuggingFaceImageToText(req: ImageDescribeRequest): Promise<ImageDescribeResult> {
  if (!isValidImageDataUrl(req.imageDataUrl)) {
    return { success: false, error: 'Please upload or select a valid image (PNG, JPEG, or WebP).' };
  }

  const hfKey = (req.huggingFaceKey || '').trim();
  const requestedModel = (req.model || AUTO_MODEL_ID).trim();
  const taskHint = req.taskHint || 'detailed';
  const rawUserPrompt = String(req.prompt || '').trim().slice(0, 1500);
  const fullPrompt = buildImageToTextPrompt(rawUserPrompt, taskHint);
  const systemPrompt =
    'You are an accurate vision-language analyst. Only state what is directly observable in the image. Do not invent unseen text or details.';

  if (hfKey.startsWith('hf_')) {
    const routerRes = await runHfRouterVision(req.imageDataUrl, fullPrompt, requestedModel, hfKey);
    if (routerRes.text) {
      return { success: true, text: routerRes.text, modelUsed: routerRes.modelUsed };
    }
  }

  interface VisionSpaceDef {
    modelId: string;
    baseUrl: string;
    endpoint: string;
    kind: 'gemma3' | 'gemma4' | 'florence2';
  }

  const allSpaces: VisionSpaceDef[] = [
    {
      modelId: 'huggingface-projects/gemma-3-12b-it',
      baseUrl: 'https://huggingface-projects-gemma-3-12b-it.hf.space',
      endpoint: 'run',
      kind: 'gemma3',
    },
    {
      modelId: 'huggingface-projects/gemma-4-12b-it',
      baseUrl: 'https://huggingface-projects-gemma-4-12b-it.hf.space',
      endpoint: 'chat',
      kind: 'gemma4',
    },
    {
      modelId: 'huggingface-projects/gemma-4-31b-it',
      baseUrl: 'https://huggingface-projects-gemma-4-31b-it.hf.space',
      endpoint: 'chat',
      kind: 'gemma4',
    },
    {
      modelId: 'prithivMLmods/Florence-2-Image-Caption',
      baseUrl: 'https://prithivmlmods-florence-2-image-caption.hf.space',
      endpoint: 'describe_image',
      kind: 'florence2',
    },
  ];

  let orderedSpaces = allSpaces;
  if (requestedModel && requestedModel !== AUTO_MODEL_ID) {
    const exact = allSpaces.find((s) => s.modelId.toLowerCase() === requestedModel.toLowerCase());
    if (exact) {
      orderedSpaces = [exact, ...allSpaces.filter((s) => s.modelId !== exact.modelId)];
    }
  } else if (taskHint === 'caption' || (taskHint === 'detailed' && !rawUserPrompt)) {
    // Keep Gemma-3 first for nuanced prompt-driven analysis, with Florence-2 always-on CPU guaranteed right behind!
  }

  let sawQuota = false;
  let lastErr = '';
  let florenceCaption = '';

  for (const space of orderedSpaces) {
    // If this IP already hit ZeroGPU quota on an earlier Space, skip remaining ZeroGPU Spaces and go straight to CPU-backed Florence-2
    if (sawQuota && space.kind !== 'florence2') {
      continue;
    }

    const uploaded = await uploadImageToGradioSpace(space.baseUrl, req.imageDataUrl, hfKey, 15000);
    if (!uploaded.fileData) {
      lastErr = uploaded.error || `Upload failed on ${space.modelId}`;
      continue;
    }

    let data: any[];
    if (space.kind === 'gemma3') {
      data = [{ text: fullPrompt, files: [uploaded.fileData] }, systemPrompt, 900];
    } else if (space.kind === 'gemma4') {
      data = [fullPrompt, [uploaded.fileData], [], false, 1400, 320, systemPrompt, 0.2, 0.95, 64, 1];
    } else {
      data = [uploaded.fileData, 'Florence-2-large'];
    }

    const timeoutMs = space.kind === 'florence2' ? 50000 : 35000;
    const res = await callGradioSpaceSse(space.baseUrl, space.endpoint, data, hfKey, timeoutMs);
    if (res.ok && res.data) {
      const text = findTextInGradioOutput(res.data);
      if (text) {
        if (space.kind === 'florence2') {
          florenceCaption = text;
          // If user wanted caption / general description / prompt reverse, Florence-2-large is direct and accurate!
          if (!rawUserPrompt || taskHint === 'caption' || taskHint === 'detailed' || taskHint === 'prompt_reverse') {
            return {
              success: true,
              text,
              caption: text,
              quotaExhausted: sawQuota,
              modelUsed: space.modelId,
            };
          }
          // Otherwise, if all VLMs hit ZeroGPU quota, still surface Florence-2's accurate caption instead of failing!
          return {
            success: true,
            text: `**Visual Caption (${space.modelId}):**\n${text}`,
            caption: text,
            quotaExhausted: sawQuota,
            modelUsed: space.modelId,
          };
        }
        return {
          success: true,
          text,
          modelUsed: space.modelId,
        };
      }
    }
    if (res.quotaExhausted) sawQuota = true;
    if (res.error) lastErr = res.error;
  }

  return {
    success: Boolean(florenceCaption),
    text: florenceCaption || undefined,
    caption: florenceCaption || undefined,
    quotaExhausted: sawQuota,
    error: lastErr || 'Hugging Face vision models are temporarily busy.',
  };
}
