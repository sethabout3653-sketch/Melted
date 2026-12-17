import { runGroqFileAnalysis } from '../../../../src/utils/groqAssistant';
import type { OpenRouterFilePayload } from '../../../../src/utils/openRouterEdgeHelper';

interface CFContext {
  request: Request;
  env?: Record<string, any>;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as OpenRouterFilePayload & {
      groqApiKey?: string;
    };

    const groqKey = readCfGroqKey(env, body.groqApiKey);
    const result = await runGroqFileAnalysis({
      groqKey,
      payload: body,
    });

    if (!result.reply) {
      return new Response(
        JSON.stringify({
          error: result.errorDetail || 'Groq AI could not analyze this file. Please try again.',
        }),
        { status: 502, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        reply: result.reply,
        thinking: result.thinking,
        modelUsed: result.modelUsed,
      }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err?.message || 'File analysis failed.' }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  }
}
