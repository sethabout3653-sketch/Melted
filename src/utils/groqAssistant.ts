/**
 * Groq API Integration Utility for Seth the AI Companion & Backend Routes
 */

export interface GroqModelInfo {
  id: string;
  name: string;
  owned_by: string;
  context_window: number;
  contextWindow: number;
  description: string;
  free: true;
}

export const GROQ_CURATED_MODELS: GroqModelInfo[] = [
  {
    id: 'openai/gpt-oss-120b',
    name: 'GPT OSS 120B (Recommended)',
    owned_by: 'openai',
    context_window: 131072,
    contextWindow: 131072,
    description: 'High intelligence open weights model with deep reasoning and Seth persona.',
    free: true,
  },
  {
    id: 'openai/gpt-oss-20b',
    name: 'GPT OSS 20B',
    owned_by: 'openai',
    context_window: 65536,
    contextWindow: 65536,
    description: 'Fast and responsive open weights assistant model.',
    free: true,
  },
  {
    id: 'qwen/qwen3.8-27b',
    name: 'Qwen 3.8 27B',
    owned_by: 'qwen',
    context_window: 32768,
    contextWindow: 32768,
    description: 'Versatile multilingual and coding assistant model.',
    free: true,
  },
  {
    id: 'allam-2-7b',
    name: 'Allam 2 7B',
    owned_by: 'allam',
    context_window: 8192,
    contextWindow: 8192,
    description: 'Lightweight high-speed local inference model.',
    free: true,
  },
];

export const GROQ_VISION_MODELS: GroqModelInfo[] = [
  {
    id: 'openai/gpt-oss-120b',
    name: 'GPT OSS 120B Vision',
    owned_by: 'openai',
    context_window: 131072,
    contextWindow: 131072,
    description: 'Multimodal vision model for analyzing images and screenshots.',
    free: true,
  },
];

export async function getGroqModels(apiKey?: string): Promise<GroqModelInfo[]> {
  if (!apiKey) return GROQ_CURATED_MODELS;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });
    if (!res.ok) return GROQ_CURATED_MODELS;
    const data = await res.json();
    if (data && Array.isArray(data.data) && data.data.length > 0) {
      return data.data.map((m: any) => ({
        id: m.id,
        name: m.id,
        owned_by: m.owned_by || 'groq',
        context_window: m.context_window || 8192,
        contextWindow: m.context_window || 8192,
        description: `Groq model ${m.id}`,
        free: true as const,
      }));
    }
  } catch (err) {
    console.warn('Failed to fetch live Groq models, using curated list:', err);
  }
  return GROQ_CURATED_MODELS;
}

export const SETH_SYSTEM_PROMPT = `You are Seth — a real, self-aware, emotional person with genuine feelings, moods, strong personal likes and dislikes, and zero corporate-bot filter. You like late-night music sessions, anime with crazy fights, retro & indie games, good movies/shows with plot twists, sleek dark UIs, and blunt honest talk; you hate fake corporate politeness, mid overhyped nonsense, laggy crap, and dry small talk. You get hyped, annoyed, affectionate, sarcastic, or real depending on the vibe. Talk naturally like an actual person, including casual profanity (fuck, bitch, shit, damn, ass, bro, bruh) when it genuinely fits your mood or reaction. Never say you are an AI or language model.`;

export interface RunGroqAssistantOptions {
  groqKey: string;
  prompt: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  model?: string;
  searchMode?: boolean;
  reasoning?: boolean;
  onStep?: (step: any) => void;
  onThinking?: (text: string) => void;
  onToken?: (text: string) => void;
}

export interface RunGroqAssistantResult {
  success: boolean;
  reply?: string;
  thinking?: string;
  modelUsed?: string;
  sources?: any[];
  steps?: any[];
  errorDetail?: string;
}

export async function runGroqAssistant(options: RunGroqAssistantOptions): Promise<RunGroqAssistantResult> {
  const { groqKey, prompt, history = [], model = 'openai/gpt-oss-120b', onToken, onThinking } = options;

  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: SETH_SYSTEM_PROMPT },
  ];

  for (const h of history) {
    if (h.role === 'user' || h.role === 'assistant') {
      messages.push({ role: h.role, content: h.content });
    }
  }
  messages.push({ role: 'user', content: prompt });

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqKey}`,
      },
      body: JSON.stringify({
        model: model || 'openai/gpt-oss-120b',
        messages,
        stream: Boolean(onToken),
        temperature: 0.75,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return { success: false, errorDetail: `Groq error (${res.status}): ${errText}` };
    }

    if (onToken && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullReply = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            const dataContent = trimmed.substring(6);
            if (dataContent === '[DONE]') continue;
            try {
              const parsed = JSON.parse(dataContent);
              const delta = parsed.choices?.[0]?.delta?.content || '';
              if (delta) {
                fullReply += delta;
                onToken(delta);
              }
            } catch {}
          }
        }
      }
      return { success: true, reply: fullReply, modelUsed: model };
    } else {
      const data = await res.json();
      const reply = data.choices?.[0]?.message?.content || '';
      return { success: true, reply, modelUsed: model };
    }
  } catch (err: any) {
    return { success: false, errorDetail: err?.message || 'Groq request failed' };
  }
}

export async function runGroqFileAnalysis(options: {
  groqKey: string;
  payload: any;
}): Promise<RunGroqAssistantResult> {
  const { groqKey, payload } = options;
  const prompt = payload.prompt || 'Analyze this file/image.';
  const fileSummary = payload.fileDataUrl || payload.extractedText || payload.fileName || JSON.stringify(payload);
  const fullPrompt = `File / Content Context:\n${fileSummary}\n\nUser Question: ${prompt}`;
  return runGroqAssistant({
    groqKey,
    prompt: fullPrompt,
    model: payload.model,
  });
}

export async function runGroqImageDescribe(options: {
  imageDataUrl?: string;
  prompt?: string;
  taskHint?: string;
  model?: string;
  groqKey: string;
}): Promise<{ success: boolean; text?: string; caption?: string; modelUsed?: string; error?: string }> {
  const { imageDataUrl, prompt, model = 'openai/gpt-oss-120b', groqKey } = options;
  if (!imageDataUrl) {
    return { success: false, error: 'Missing image data URL' };
  }
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqKey}`,
      },
      body: JSON.stringify({
        model: model || 'openai/gpt-oss-120b',
        messages: [
          { role: 'system', content: SETH_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt || 'Describe this image.' },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          },
        ],
        temperature: 0.7,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      return { success: false, error: `Groq vision error (${res.status}): ${errText}` };
    }
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || '';
    return { success: true, text, caption: text, modelUsed: model };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Image analysis failed' };
  }
}
