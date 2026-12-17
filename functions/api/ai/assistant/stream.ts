import { runGroqAssistant } from '../../../../src/utils/groqAssistant';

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

  const body = (await request.json().catch(() => ({}))) as {
    prompt?: string;
    history?: Array<{ role: string; text?: string }>;
    groqApiKey?: string;
    model?: string;
    searchMode?: 'auto' | 'always' | 'off';
    reasoning?: boolean;
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: any) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {}
      };

      try {
        if (!body?.prompt) {
          sendEvent({ type: 'error', error: 'Missing prompt' });
          controller.close();
          return;
        }

        const groqKey = readCfGroqKey(env, body.groqApiKey);

        const result = await runGroqAssistant({
          groqKey,
          prompt: body.prompt,
          history: body.history,
          model: body.model,
          searchMode: body.searchMode,
          reasoning: Boolean(body.reasoning),
          onStep: (step) => sendEvent({ type: 'step', ...step }),
          onThinking: (text) => sendEvent({ type: 'thinking', text }),
          onToken: (text) => sendEvent({ type: 'token', text }),
        });

        if (!result.reply) {
          sendEvent({
            type: 'error',
            error: result.errorDetail || 'Groq AI could not generate a response. Please try again.',
          });
        } else {
          sendEvent({
            type: 'done',
            reply: result.reply,
            thinking: result.thinking,
            modelUsed: result.modelUsed,
            sources: result.sources,
            steps: result.steps,
          });
        }
      } catch (err: any) {
        sendEvent({ type: 'error', error: err?.message || 'Failed to stream response' });
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
