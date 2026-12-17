import { runGroqAssistant } from '../../../src/utils/groqAssistant';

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
    const body = (await request.json().catch(() => ({}))) as {
      prompt?: string;
      history?: Array<{ role: string; text?: string }>;
      groqApiKey?: string;
      model?: string;
      searchMode?: 'auto' | 'always' | 'off';
      reasoning?: boolean;
    };

    const prompt = body?.prompt;
    if (!prompt) {
      return new Response(JSON.stringify({ error: 'Missing prompt' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const groqKey = readCfGroqKey(env, body.groqApiKey);

    const result = await runGroqAssistant({
      groqKey,
      prompt,
      history: body.history,
      model: body.model,
      searchMode: body.searchMode,
      reasoning: Boolean(body.reasoning),
    });

    if (!result.reply) {
      return new Response(
        JSON.stringify({
          error: result.errorDetail || 'Groq AI could not generate a response. Please try again.',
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
        sources: result.sources,
        steps: result.steps,
      }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        error: 'AI Assistant error',
        message: err?.message || 'Failed to generate response',
      }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  }
}
