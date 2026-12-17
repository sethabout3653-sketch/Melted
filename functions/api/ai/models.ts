import { GROQ_CURATED_MODELS, GROQ_VISION_MODELS, getGroqModels } from '../../../src/utils/groqAssistant';
import { IMAGE_GEN_MODELS, IMAGE_TO_IMAGE_MODELS } from '../../../src/data/freeModelsCatalog';

interface CFContext {
  request: Request;
  env?: Record<string, any>;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function readCfGroqKey(env?: Record<string, any>, fallback?: string): string {
  const candidates = [env?.GROQ_API_KEY, env?.GROQ_KEY, env?.VITE_GROQ_API_KEY, fallback];
  for (const v of candidates) {
    if (typeof v === 'string' && v.trim() && !v.includes('your_')) return v.trim();
  }
  return '';
}

export async function onRequest(context: CFContext): Promise<Response> {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const groqKey = readCfGroqKey(env, url.searchParams.get('apiKey') || undefined);
  const models = await getGroqModels(groqKey).catch(() => GROQ_CURATED_MODELS);

  return new Response(
    JSON.stringify({
      success: true,
      hasKey: Boolean(groqKey),
      hasToken: Boolean(groqKey),
      freeForever: true,
      count: models.length,
      models,
      imageGenModels: IMAGE_GEN_MODELS,
      imageToImageModels: IMAGE_TO_IMAGE_MODELS,
      imageToTextModels: GROQ_VISION_MODELS,
      source: 'groq',
    }),
    { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
  );
}
