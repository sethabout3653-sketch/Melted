import { buildAISystemInstruction } from '../data/aiPersonalities';
import {
  AUTO_MODEL_ID,
  CURATED_FREE_MODELS,
  getAllFreeModels,
  type FreeModelInfo,
} from '../data/freeModelsCatalog';
import { isValidImageDataUrl, runHuggingFaceImageToText } from './hfImageAssistant';

export const HUGGINGFACE_CHAT_URL = 'https://text.pollinations.ai/openai';
export const HUGGINGFACE_MODEL = AUTO_MODEL_ID;

// Aliases for backwards compatibility with any existing imports
export const OPENROUTER_CHAT_URL = HUGGINGFACE_CHAT_URL;
export const OPENROUTER_MODEL = HUGGINGFACE_MODEL;

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  excerpt?: string;
}

export interface AIThinkingStep {
  id: string;
  title: string;
  detail: string;
  icon: string;
  timestamp: number;
  query?: string;
  sources?: Array<{ title: string; url: string }>;
  isRealThinking?: boolean;
}

export const FALLBACK_HUGGINGFACE_MODELS: FreeModelInfo[] = CURATED_FREE_MODELS;
export const FALLBACK_OPENROUTER_MODELS = FALLBACK_HUGGINGFACE_MODELS;
export { getAllFreeModels, AUTO_MODEL_ID, type FreeModelInfo };

function cleanTokenValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let cleaned = raw.replace(/^["']|["']$/g, '').trim();
  if (/^bearer\s+/i.test(cleaned)) {
    cleaned = cleaned.replace(/^bearer\s+/i, '').trim();
  }
  if (!cleaned || cleaned.includes('your_') || cleaned === 'undefined' || cleaned === 'null') {
    return '';
  }
  return cleaned;
}

export function extractHuggingFaceKey(env?: Record<string, any>, requestKey?: string): string {
  const directCandidates = [
    env?.HUGGINGFACE_ACCESS_TOKEN,
    env?.HF_TOKEN,
    env?.HUGGINGFACE_API_KEY,
    env?.HUGGINGFACE_TOKEN,
    env?.HF_ACCESS_TOKEN,
    env?.VITE_HUGGINGFACE_ACCESS_TOKEN,
    typeof process !== 'undefined' ? process.env?.HUGGINGFACE_ACCESS_TOKEN : undefined,
    typeof process !== 'undefined' ? process.env?.HF_TOKEN : undefined,
    typeof process !== 'undefined' ? process.env?.HUGGINGFACE_API_KEY : undefined,
    typeof process !== 'undefined' ? process.env?.HUGGINGFACE_TOKEN : undefined,
    typeof process !== 'undefined' ? process.env?.HF_ACCESS_TOKEN : undefined,
    typeof process !== 'undefined' ? process.env?.VITE_HUGGINGFACE_ACCESS_TOKEN : undefined,
  ];

  for (const raw of directCandidates) {
    const cleaned = cleanTokenValue(raw);
    if (cleaned) return cleaned;
  }

  const scanObject = (obj: Record<string, any> | undefined): string => {
    if (!obj || typeof obj !== 'object') return '';
    for (const [k, v] of Object.entries(obj)) {
      const cleaned = cleanTokenValue(v);
      if (!cleaned) continue;
      if (cleaned.startsWith('hf_')) return cleaned;
      const upperKey = k.toUpperCase();
      if ((upperKey.includes('HUGGING') || upperKey.startsWith('HF_')) && cleaned.length > 8) {
        return cleaned;
      }
    }
    return '';
  };

  const fromEnvScan = scanObject(env);
  if (fromEnvScan) return fromEnvScan;

  try {
    if (typeof process !== 'undefined' && process.env) {
      const fromProcScan = scanObject(process.env as Record<string, any>);
      if (fromProcScan) return fromProcScan;
    }
  } catch {}

  const cleanedReq = cleanTokenValue(requestKey);
  if (cleanedReq) return cleanedReq;

  return '';
}

export const extractOpenRouterKey = extractHuggingFaceKey;

export function shouldSearchWeb(prompt: string, searchMode?: 'auto' | 'always' | 'off'): boolean {
  if (searchMode === 'off') return false;
  if (searchMode === 'always') return true;

  const trimmed = (prompt || '').trim().toLowerCase();
  if (!trimmed) return false;
  const greetings = /^(?:hi+|hello+|hey+|yo+|sup|ok(?:ay)?|thanks?(?: you)?|ty|np|bye|gn|gm)[!?. ]*$/i;
  if (greetings.test(trimmed)) return false;

  const p = trimmed;
  const searchTriggers = [
    'who', 'what', 'when', 'where', 'why', 'how', 'latest', 'current', 'news', 'score', 'winner',
    'weather', 'price', 'release', 'champion', 'today', 'yesterday', 'update', 'stats', 'movie',
    'film', 'search', 'google', 'look up', 'find', 'history', 'record', 'define', 'meaning',
    '2024', '2025', '2026', 'recent', 'now', 'explain', 'compare',
  ];

  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  return wordCount >= 3 || trimmed.includes('?') || searchTriggers.some((t) => p.includes(t));
}

function decodeHtmlEntities(str: string): string {
  return String(str || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeBingTrackingUrl(rawUrl: string): string {
  try {
    if (rawUrl.includes('bing.com/ck/a')) {
      const u = new URL(rawUrl);
      const uParam = u.searchParams.get('u') || '';
      if (uParam.startsWith('a1')) {
        const b64 = uParam.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
        const decoded =
          typeof atob === 'function' ? atob(padded) : Buffer.from(padded, 'base64').toString('utf8');
        if (decoded.startsWith('http://') || decoded.startsWith('https://')) {
          return decoded;
        }
      }
    }
  } catch {}
  return rawUrl;
}

function decodeDuckDuckGoUrl(rawUrl: string): string {
  try {
    if (rawUrl.includes('duckduckgo.com/l/?') || rawUrl.startsWith('//duckduckgo.com/l/?')) {
      const full = rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl;
      const u = new URL(full);
      const uddg = u.searchParams.get('uddg');
      if (uddg && /^https?:\/\//i.test(uddg)) return uddg;
    }
  } catch {}
  return rawUrl;
}

function buildSearchQuery(prompt: string): string {
  const cleaned = (prompt || '')
    .replace(/^(please|can you|could you|tell me|explain|what is|who is|search for|look up)\s+/i, '')
    .replace(/[?.,!]+$/, '')
    .trim();
  return (cleaned || prompt || '').slice(0, 140).trim();
}

async function readWebPageExcerpt(url: string): Promise<string> {
  try {
    if (!/^https?:\/\//i.test(url)) return '';
    if (/\.(pdf|zip|png|jpg|jpeg|gif|webp|mp4|mp3)$/i.test(url)) return '';
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(2600),
    });
    if (!res.ok) return '';
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('text/html') && !ct.includes('text/plain')) return '';
    const html = (await res.text()).slice(0, 90000);
    const stripped = html
      .replace(/<(script|style|noscript|svg|nav|header|footer|aside)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');
    const cleanText = decodeHtmlEntities(stripped);
    if (cleanText.length < 120) return '';
    return cleanText.slice(0, 900);
  } catch {
    return '';
  }
}

export async function searchWebEdge(query: string): Promise<WebSearchResult[]> {
  const results: WebSearchResult[] = [];
  const cleanQ = buildSearchQuery(query);
  if (!cleanQ) return results;

  const addResult = (item: WebSearchResult) => {
    if (!item.url || !item.snippet) return;
    if (results.some((r) => r.url === item.url)) return;
    results.push(item);
  };

  const bingPromise = (async () => {
    const bingItems: WebSearchResult[] = [];
    try {
      const res = await fetch(
        `https://www.bing.com/search?q=${encodeURIComponent(cleanQ)}&setlang=en-US&cc=US&adlt=off`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
          },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.ok) {
        const html = await res.text();
        const blockRegex = /<li[^>]+class="[^"]*\bb_algo\b[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
        let m: RegExpExecArray | null;
        while ((m = blockRegex.exec(html)) !== null && bingItems.length < 6) {
          const block = m[1];
          const linkMatch = block.match(/<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
          if (!linkMatch) continue;
          const url = decodeBingTrackingUrl(decodeHtmlEntities(linkMatch[1]));
          const title = decodeHtmlEntities(linkMatch[2]);
          const snippetMatch =
            block.match(/<div[^>]+class="[^"]*\bb_caption\b[^"]*"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i) ||
            block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
          const snippet = snippetMatch ? decodeHtmlEntities(snippetMatch[1]) : title;
          if (url && /^https?:\/\//i.test(url) && snippet) {
            bingItems.push({ url, title: title || 'Web', snippet });
          }
        }
      }
    } catch {}
    return bingItems;
  })();

  const ddgHtmlPromise = (async () => {
    const items: WebSearchResult[] = [];
    try {
      const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQ)}`, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const html = await res.text();
        const resultBlocks = html.split(/class="result\s+results_links/i).slice(1, 7);
        for (const block of resultBlocks) {
          const linkMatch = block.match(/class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
          if (!linkMatch) continue;
          const url = decodeDuckDuckGoUrl(decodeHtmlEntities(linkMatch[1]));
          const title = decodeHtmlEntities(linkMatch[2]);
          const snippetMatch = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i);
          const snippet = snippetMatch ? decodeHtmlEntities(snippetMatch[1]) : title;
          if (url && /^https?:\/\//i.test(url) && snippet) {
            items.push({ url, title: title || 'DuckDuckGo', snippet });
          }
        }
      }
    } catch {}
    return items;
  })();

  const ddgInstantPromise = (async () => {
    const instantItems: WebSearchResult[] = [];
    try {
      const res = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQ)}&format=json&no_html=1&skip_disambig=1`,
        {
          headers: { 'User-Agent': 'FrostHubAI/1.0' },
          signal: AbortSignal.timeout(2800),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as any;
        if (data?.AbstractText && data?.AbstractURL) {
          instantItems.push({
            url: String(data.AbstractURL),
            title: String(data.Heading || data.AbstractSource || 'Instant Answer'),
            snippet: decodeHtmlEntities(String(data.AbstractText)),
          });
        }
        const topics = Array.isArray(data?.RelatedTopics) ? data.RelatedTopics : [];
        for (const t of topics) {
          if (instantItems.length >= 2) break;
          if (t?.Text && t?.FirstURL) {
            instantItems.push({
              url: String(t.FirstURL),
              title: String(t.Text).split(' - ')[0].slice(0, 60) || 'DuckDuckGo',
              snippet: decodeHtmlEntities(String(t.Text)),
            });
          }
        }
      }
    } catch {}
    return instantItems;
  })();

  const wikiPromise = (async () => {
    const wikiItems: WebSearchResult[] = [];
    try {
      const wikiRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}&utf8=&format=json`,
        {
          headers: { 'User-Agent': 'FrostHubAI/1.0' },
          signal: AbortSignal.timeout(3200),
        }
      );
      if (wikiRes.ok) {
        const data = (await wikiRes.json()) as any;
        const hits = data?.query?.search || [];
        const topTitle = hits[0]?.title ? String(hits[0].title) : '';
        let topExtract = '';
        if (topTitle) {
          try {
            const extRes = await fetch(
              `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&titles=${encodeURIComponent(topTitle)}&format=json`,
              { headers: { 'User-Agent': 'FrostHubAI/1.0' }, signal: AbortSignal.timeout(2500) }
            );
            if (extRes.ok) {
              const extData = (await extRes.json()) as any;
              const pages = extData?.query?.pages || {};
              const firstPage = Object.values(pages)[0] as any;
              if (firstPage?.extract) {
                topExtract = String(firstPage.extract).slice(0, 900);
              }
            }
          } catch {}
        }

        for (let i = 0; i < Math.min(3, hits.length); i++) {
          const hit = hits[i];
          const snippet = decodeHtmlEntities(String(hit.snippet || ''));
          if (snippet) {
            wikiItems.push({
              url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(hit.title || '').replace(/\s+/g, '_'))}`,
              title: String(hit.title || 'Wikipedia'),
              snippet,
              excerpt: i === 0 && topExtract ? topExtract : undefined,
            });
          }
        }
      }
    } catch {}
    return wikiItems;
  })();

  const [instantItems, ddgHtmlItems, bingItems, wikiItems] = await Promise.all([
    ddgInstantPromise,
    ddgHtmlPromise,
    bingPromise,
    wikiPromise,
  ]);

  for (const item of instantItems) addResult(item);
  for (const item of ddgHtmlItems) {
    if (results.length >= 8) break;
    addResult(item);
  }
  for (const item of bingItems) {
    if (results.length >= 8) break;
    addResult(item);
  }
  for (const item of wikiItems) {
    if (results.length >= 8) break;
    addResult(item);
  }

  // Enrich top 2 non-Wikipedia web pages with live page content
  const pageCandidates = results.filter((r) => !r.excerpt && !r.url.includes('wikipedia.org')).slice(0, 2);
  if (pageCandidates.length > 0) {
    await Promise.all(
      pageCandidates.map(async (item) => {
        const excerpt = await readWebPageExcerpt(item.url);
        if (excerpt) item.excerpt = excerpt;
      })
    );
  }

  return results;
}

interface GradioSpaceSpec {
  id: string;
  baseUrl: string;
  endpoint: string;
  kind: 'gemma2' | 'gemma4' | 'gemma3_multimodal' | 'llama2';
}

const FREE_HF_SPACES: GradioSpaceSpec[] = [
  {
    id: 'huggingface-projects/gemma-2-9b-it',
    baseUrl: 'https://huggingface-projects-gemma-2-9b-it.hf.space',
    endpoint: 'generate',
    kind: 'gemma2',
  },
  {
    id: 'huggingface-projects/gemma-2-2b-it',
    baseUrl: 'https://huggingface-projects-gemma-2-2b-it.hf.space',
    endpoint: 'generate',
    kind: 'gemma2',
  },
  {
    id: 'huggingface-projects/gemma-4-12b-it',
    baseUrl: 'https://huggingface-projects-gemma-4-12b-it.hf.space',
    endpoint: 'chat',
    kind: 'gemma4',
  },
  {
    id: 'huggingface-projects/gemma-4-31b-it',
    baseUrl: 'https://huggingface-projects-gemma-4-31b-it.hf.space',
    endpoint: 'chat',
    kind: 'gemma4',
  },
  {
    id: 'huggingface-projects/gemma-4-26b-a4b-it',
    baseUrl: 'https://huggingface-projects-gemma-4-26b-a4b-it.hf.space',
    endpoint: 'chat',
    kind: 'gemma4',
  },
  {
    id: 'huggingface-projects/gemma-3-12b-it',
    baseUrl: 'https://huggingface-projects-gemma-3-12b-it.hf.space',
    endpoint: 'run',
    kind: 'gemma3_multimodal',
  },
  {
    id: 'huggingface-projects/gemma-3n-E4B-it',
    baseUrl: 'https://huggingface-projects-gemma-3n-e4b-it.hf.space',
    endpoint: 'generate',
    kind: 'gemma3_multimodal',
  },
  {
    id: 'huggingface-projects/llama-2-13b-chat',
    baseUrl: 'https://huggingface-projects-llama-2-13b-chat.hf.space',
    endpoint: 'generate',
    kind: 'llama2',
  },
  {
    id: 'huggingface-projects/llama-2-7b-chat',
    baseUrl: 'https://huggingface-projects-llama-2-7b-chat.hf.space',
    endpoint: 'generate',
    kind: 'llama2',
  },
];

function extractGradioText(payload: any): string {
  if (typeof payload === 'string') return payload.trim();
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const nested = extractGradioText(item);
      if (nested) return nested;
    }
    return '';
  }
  if (payload && typeof payload === 'object') {
    if (typeof payload.text === 'string' && payload.text.trim()) return payload.text.trim();
    if (typeof payload.content === 'string' && payload.content.trim()) return payload.content.trim();
    if (typeof payload.response === 'string' && payload.response.trim()) return payload.response.trim();
    if (Array.isArray(payload.value)) return extractGradioText(payload.value);
    if (typeof payload.value === 'string' && payload.value.trim()) return payload.value.trim();
  }
  return '';
}

export function splitThinkingAndReply(rawText: string): { thinking: string; reply: string } {
  const raw = String(rawText || '').trim();
  if (!raw) return { thinking: '', reply: '' };

  const thinkingParts: string[] = [];
  let cleanedReply = raw;

  // Extract all complete <think>...</think> / <thought>...</thought> / <reasoning>...</reasoning> blocks
  const closedRegex = /<(?:think|thought|reasoning)>([\s\S]*?)<\/(?:think|thought|reasoning)>/gi;
  cleanedReply = cleanedReply.replace(closedRegex, (_full, inner) => {
    const trimmed = String(inner || '').trim();
    if (trimmed) thinkingParts.push(trimmed);
    return '';
  });

  // Handle any trailing unclosed <think> / <thought> / <reasoning> tag (during live streaming or truncated generation)
  const openMatch = cleanedReply.match(/<(?:think|thought|reasoning)>([\s\S]*)$/i);
  if (openMatch) {
    const inner = String(openMatch[1] || '').trim();
    const before = cleanedReply.slice(0, openMatch.index).trim();
    // If there's already text before it OR this looks like active streaming of thinking, treat trailing block as thinking when it has no newline answer
    if (before || !inner.includes('\n\n')) {
      if (inner) thinkingParts.push(inner);
      cleanedReply = before;
    } else {
      // Model forgot closing tag and continued into final answer after blank line
      const parts = inner.split(/\n{2,}/);
      thinkingParts.push(parts[0].trim());
      cleanedReply = parts.slice(1).join('\n\n').trim();
    }
  }

  // Strip any stray opening/closing think tags
  cleanedReply = cleanedReply
    .replace(/<\/?(?:think|thought|reasoning)>/gi, '')
    .trim();

  if (thinkingParts.length > 0) {
    return {
      thinking: thinkingParts.join('\n\n'),
      reply: cleanedReply,
    };
  }

  // Pattern 3: Gemma 4 / structured "Thinking Process:" + "Answer:" blocks
  const structuredMatch = raw.match(
    /^(?:Thinking Process|Reasoning|Thought):\s*([\s\S]*?)(?:\n+(?:Final Answer|Answer):\s*([\s\S]*))$/i
  );
  if (structuredMatch) {
    return {
      thinking: structuredMatch[1].trim(),
      reply: structuredMatch[2].trim(),
    };
  }

  return { thinking: '', reply: raw };
}

function formatGemma2Prompt(
  systemInstruction: string,
  history: Array<{ role?: string; text?: string }> | undefined,
  prompt: string,
  reasoning?: boolean
): string {
  const sections: string[] = [];
  if (systemInstruction.trim()) {
    sections.push(`Instructions:\n${systemInstruction.trim()}`);
  }
  if (Array.isArray(history) && history.length > 0) {
    const historyLines = history
      .slice(-6)
      .filter((m) => m?.role && m?.text)
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.text).trim()}`);
    if (historyLines.length > 0) {
      sections.push(`Recent Conversation:\n${historyLines.join('\n')}`);
    }
  }
  sections.push(`User Request:\n${prompt.trim()}`);
  sections.push(
    reasoning
      ? 'Think step-by-step inside <think>...</think> tags first, then write your clear final response after </think>:'
      : 'Answer directly and clearly:'
  );
  return sections.join('\n\n');
}

async function callFreeHuggingFaceSpace(
  spec: GradioSpaceSpec,
  params: {
    prompt: string;
    systemInstruction: string;
    history?: Array<{ role?: string; text?: string }>;
    huggingFaceKey?: string;
    reasoning?: boolean;
    maxTokens?: number;
    temperature?: number;
    timeoutMs?: number;
    onThinkingChunk?: (thinkingText: string) => void;
    onReplyChunk?: (replyText: string) => void;
  }
): Promise<{ reply?: string; thinking?: string; error?: string }> {
  const {
    prompt,
    systemInstruction,
    history,
    huggingFaceKey,
    reasoning = false,
    maxTokens = 1024,
    temperature = 0.3,
    timeoutMs = 18000,
    onThinkingChunk,
    onReplyChunk,
  } = params;

  let dataPayload: any[];
  if (spec.kind === 'gemma2') {
    const combinedPrompt = formatGemma2Prompt(systemInstruction, history, prompt, reasoning);
    dataPayload = [combinedPrompt, Math.min(2048, Math.max(256, maxTokens)), Math.max(0.1, temperature), 0.9, 50, 1.1];
  } else if (spec.kind === 'llama2') {
    const historyBlock =
      Array.isArray(history) && history.length > 0
        ? `Conversation Context:\n${history
            .slice(-6)
            .filter((m) => m?.role && m?.text)
            .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.text)}`)
            .join('\n')}\n\n`
        : '';
    dataPayload = [
      `${historyBlock}${prompt}`,
      systemInstruction,
      Math.min(2048, Math.max(256, maxTokens)),
      Math.max(0.1, temperature),
      0.9,
      50,
      1.1,
    ];
  } else if (spec.kind === 'gemma4') {
    const gradioHistory = (history || [])
      .slice(-6)
      .filter((m) => m?.role && m?.text)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: String(m.text),
      }));
    dataPayload = [
      prompt,
      [],
      gradioHistory,
      Boolean(reasoning),
      Math.min(2000, Math.max(256, maxTokens)),
      280,
      systemInstruction,
      Math.max(0.1, temperature),
      0.95,
      64,
      1,
    ];
  } else {
    const historyBlock =
      Array.isArray(history) && history.length > 0
        ? `Conversation Context:\n${history
            .slice(-6)
            .filter((m) => m?.role && m?.text)
            .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.text)}`)
            .join('\n')}\n\n`
        : '';
    dataPayload = [
      { text: `${historyBlock}${prompt}`, files: [] },
      systemInstruction,
      Math.min(2000, Math.max(256, maxTokens)),
    ];
  }

  const runAttempt = async (
    useAuth: boolean
  ): Promise<{ status: number; reply?: string; thinking?: string; error?: string }> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (useAuth && huggingFaceKey && huggingFaceKey.startsWith('hf_')) {
      headers.Authorization = `Bearer ${huggingFaceKey}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const postRes = await fetch(`${spec.baseUrl}/gradio_api/call/${spec.endpoint}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ data: dataPayload }),
        signal: controller.signal,
      });

      if (!postRes.ok) {
        const errBody = await postRes.text().catch(() => '');
        return { status: postRes.status, error: `HTTP ${postRes.status}: ${errBody.slice(0, 120)}` };
      }

      const callJson = (await postRes.json().catch(() => null)) as { event_id?: string } | null;
      if (!callJson?.event_id) {
        return { status: 502, error: 'Missing event_id from Hugging Face Space' };
      }

      const sseRes = await fetch(`${spec.baseUrl}/gradio_api/call/${spec.endpoint}/${callJson.event_id}`, {
        headers:
          useAuth && huggingFaceKey && huggingFaceKey.startsWith('hf_')
            ? { Authorization: `Bearer ${huggingFaceKey}` }
            : undefined,
        signal: controller.signal,
      });

      if (!sseRes.ok) {
        const errBody = await sseRes.text().catch(() => '');
        return { status: sseRes.status, error: `SSE HTTP ${sseRes.status}: ${errBody.slice(0, 120)}` };
      }

      let lastCompleteText = '';
      let lastGeneratingText = '';
      let errorMsg = '';
      let currentEvent = '';
      let lastEmittedThinking = '';
      let lastEmittedReply = '';

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim().toLowerCase();
          return;
        }
        if (!line.startsWith('data:')) return;
        const rawData = line.slice(5).trim();
        if (!rawData || rawData === 'null') return;

        try {
          const parsed = JSON.parse(rawData);
          if (currentEvent === 'error') {
            errorMsg =
              typeof parsed?.error === 'string'
                ? parsed.error
                : typeof parsed?.message === 'string'
                ? parsed.message
                : 'Hugging Face Space execution error';
            return;
          }
          const text = extractGradioText(parsed);
          if (text) {
            if (currentEvent === 'complete') {
              lastCompleteText = text;
            } else {
              lastGeneratingText = text;
            }
            const split = splitThinkingAndReply(text);
            if (split.thinking && split.thinking !== lastEmittedThinking) {
              lastEmittedThinking = split.thinking;
              onThinkingChunk?.(split.thinking);
            }
            if (split.reply && split.reply !== lastEmittedReply) {
              lastEmittedReply = split.reply;
              onReplyChunk?.(split.reply);
            }
          }
        } catch {
          if (currentEvent === 'error') errorMsg = rawData;
        }
      };

      if (sseRes.body) {
        const reader = sseRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const l of lines) processLine(l);
        }
        if (buffer.trim()) processLine(buffer);
      } else {
        const fullText = await sseRes.text();
        for (const l of fullText.split(/\r?\n/)) processLine(l);
      }

      const rawOutput = lastCompleteText || lastGeneratingText;
      if (rawOutput) {
        const split = splitThinkingAndReply(rawOutput);
        return {
          status: 200,
          reply: split.reply || rawOutput,
          thinking: split.thinking || undefined,
          error: errorMsg || undefined,
        };
      }

      return { status: 200, error: errorMsg || undefined };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    const hasHfToken = Boolean(huggingFaceKey && huggingFaceKey.startsWith('hf_'));
    let attempt = await runAttempt(hasHfToken);
    if (hasHfToken && !attempt.reply && (attempt.status === 401 || attempt.status === 403)) {
      attempt = await runAttempt(false);
    }
    if (attempt.reply) return { reply: attempt.reply, thinking: attempt.thinking };
    return { error: attempt.error || 'No text returned from Hugging Face Space' };
  } catch (err: any) {
    return { error: err?.message || 'Hugging Face Space request failed' };
  }
}

async function callFreePollinations(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  timeoutMs = 12000
): Promise<{ reply?: string; thinking?: string; error?: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(HUGGINGFACE_CHAT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai-fast',
        messages,
        temperature: 0.3,
        max_tokens: 1024,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json().catch(() => null)) as any;
      const msg = data?.choices?.[0]?.message;
      const text = typeof msg?.content === 'string' ? msg.content.trim() : '';
      const rawReasoning = typeof msg?.reasoning === 'string' ? msg.reasoning.trim() : '';
      if (text) {
        const split = splitThinkingAndReply(text);
        return {
          reply: split.reply || text,
          thinking: split.thinking || rawReasoning || undefined,
        };
      }
    }
    const errText = await res.text().catch(() => '');
    return { error: `openai-fast -> HTTP ${res.status}: ${errText.slice(0, 120)}` };
  } catch (err: any) {
    return { error: `openai-fast -> ${err?.message || 'request failed'}` };
  }
}

function getOrderedFreeSpaces(requestedModel?: string, reasoning?: boolean): GradioSpaceSpec[] {
  const cleanReq = (requestedModel || '').trim().toLowerCase();

  // Direct exact Space match
  if (cleanReq && cleanReq !== 'auto') {
    const exact = FREE_HF_SPACES.find((s) => s.id.toLowerCase() === cleanReq);
    if (exact) {
      return [exact, ...FREE_HF_SPACES.filter((s) => s.id !== exact.id)];
    }

    // Smart family routing for the 100+ open-weight Hugging Face catalog models
    if (cleanReq.includes('llama')) {
      const llamaFirst = FREE_HF_SPACES.filter((s) => s.kind === 'llama2');
      const rest = FREE_HF_SPACES.filter((s) => s.kind !== 'llama2');
      return [...llamaFirst, ...rest];
    }
    if (cleanReq.includes('gemma-4')) {
      const g4 = FREE_HF_SPACES.filter((s) => s.kind === 'gemma4');
      const rest = FREE_HF_SPACES.filter((s) => s.kind !== 'gemma4');
      return [...g4, ...rest];
    }
    if (cleanReq.includes('gemma-3')) {
      const g3 = FREE_HF_SPACES.filter((s) => s.kind === 'gemma3_multimodal');
      const rest = FREE_HF_SPACES.filter((s) => s.kind !== 'gemma3_multimodal');
      return [...g3, ...rest];
    }
  }

  // Default / Auto ordering: gemma-2-9b-it & gemma-2-2b-it are ultra-reliable;
  // when reasoning is enabled, try Gemma 4 native thinking Spaces if token is present, then Gemma 2 9B with <think>.
  if (reasoning) {
    const preferredOrder = [
      'huggingface-projects/gemma-4-12b-it',
      'huggingface-projects/gemma-2-9b-it',
      'huggingface-projects/gemma-4-31b-it',
      'huggingface-projects/gemma-2-2b-it',
      'huggingface-projects/gemma-4-26b-a4b-it',
      'huggingface-projects/llama-2-13b-chat',
      'huggingface-projects/gemma-3-12b-it',
      'huggingface-projects/gemma-3n-E4B-it',
      'huggingface-projects/llama-2-7b-chat',
    ];
    return preferredOrder
      .map((id) => FREE_HF_SPACES.find((s) => s.id === id))
      .filter((s): s is GradioSpaceSpec => Boolean(s));
  }

  return FREE_HF_SPACES;
}

export async function runHuggingFaceAssistantEdge(params: {
  huggingFaceKey?: string;
  prompt: string;
  history?: Array<{ role?: string; text?: string }>;
  model?: string;
  searchMode?: 'auto' | 'always' | 'off';
  reasoning?: boolean;
  personality?: unknown;
  onStep?: (step: AIThinkingStep) => void;
  onThinking?: (thinkingText: string) => void;
  onToken?: (partialReply: string) => void;
}): Promise<{
  reply: string;
  thinking?: string;
  modelUsed?: string;
  sources: Array<{ title: string; url: string }>;
  steps: AIThinkingStep[];
  errorDetail?: string;
}> {
  const {
    huggingFaceKey,
    prompt,
    history,
    model: customModel,
    searchMode,
    reasoning = false,
    personality,
    onStep,
    onThinking,
    onToken,
  } = params;
  const steps: AIThinkingStep[] = [];

  const recordStep = (
    id: string,
    title: string,
    detail: string,
    icon: string,
    extra: Partial<AIThinkingStep> = {}
  ) => {
    const stepObj: AIThinkingStep = { id, title, detail, icon, timestamp: Date.now(), ...extra };
    const existingIdx = steps.findIndex((s) => s.id === id);
    if (existingIdx >= 0) {
      steps[existingIdx] = stepObj;
    } else {
      steps.push(stepObj);
    }
    onStep?.(stepObj);
  };

  let searchResults: WebSearchResult[] = [];
  if (shouldSearchWeb(prompt, searchMode)) {
    const searchQuery = buildSearchQuery(prompt);
    recordStep(
      'searching',
      'Searching the Web',
      `Querying Bing, DuckDuckGo, and Wikipedia for "${searchQuery}"...`,
      'search',
      { query: searchQuery }
    );
    searchResults = await searchWebEdge(prompt);
    if (searchResults.length > 0) {
      const readPagesCount = searchResults.filter((s) => Boolean(s.excerpt)).length;
      const sourceNames = searchResults
        .slice(0, 5)
        .map((s) => {
          try {
            return new URL(s.url).hostname.replace(/^www\./, '');
          } catch {
            return s.title;
          }
        })
        .join(', ');
      recordStep(
        'reading',
        'Reading Live Sources',
        `Collected ${searchResults.length} web results${readPagesCount > 0 ? ` and extracted ${readPagesCount} full page excerpts` : ''} (${sourceNames}).`,
        'globe',
        { sources: searchResults.map((s) => ({ title: s.title, url: s.url })) }
      );
    } else {
      recordStep('reading', 'Direct Knowledge', 'No web hits matched; answering from model knowledge.', 'cpu');
    }
  }

  const cleanRequested = (customModel || '').trim();
  const isReasoningModel =
    reasoning ||
    /r1|qwq|think|reason|gemma-4|qwen3/i.test(cleanRequested);

  const orderedSpaces = getOrderedFreeSpaces(cleanRequested, isReasoningModel);
  const selectedLabel = cleanRequested && cleanRequested !== 'auto' ? cleanRequested : 'Auto (Best Free)';
  recordStep(
    'synthesizing',
    isReasoningModel ? 'Reasoning & Synthesizing' : 'Generating Answer',
    `Selected ${selectedLabel} via free Hugging Face runner (${orderedSpaces[0]?.id || 'auto'})...`,
    'sparkles'
  );

  let baseSystemInstruction = buildAISystemInstruction(personality);
  if (isReasoningModel) {
    baseSystemInstruction +=
      ' When solving the request, FIRST output your genuine step-by-step reasoning inside <think>...</think> tags (breaking down the question, checking facts from web sources if provided, and verifying your logic), then give a clear, accurate final response after </think>.';
  }

  let searchContext = '';
  if (searchResults.length > 0) {
    searchContext =
      `\n\n[Live Web Search Context for "${prompt}"]:\n` +
      searchResults
        .map((r, i) => {
          const body = r.excerpt ? `${r.snippet} | Page Excerpt: ${r.excerpt}` : r.snippet;
          return `[Source ${i + 1}] (${r.title} - ${r.url}): ${body}`;
        })
        .join('\n') +
      `\nUse the live web facts above accurately and concisely.`;
  }
  const fullSystemInstruction = baseSystemInstruction + searchContext;

  let replyText = '';
  let thinkingText = '';
  let modelUsed = '';
  const errors: string[] = [];

  if (cleanRequested.toLowerCase() !== 'openai-fast') {
    for (const space of orderedSpaces) {
      // Skip gemma-4 zero-gpu spaces if user has no HF token to save 1s latency
      if (space.kind === 'gemma4' && (!huggingFaceKey || !huggingFaceKey.startsWith('hf_'))) {
        continue;
      }
      const res = await callFreeHuggingFaceSpace(space, {
        prompt,
        systemInstruction: fullSystemInstruction,
        history,
        huggingFaceKey,
        reasoning: isReasoningModel,
        maxTokens: isReasoningModel ? 1400 : 1024,
        temperature: isReasoningModel ? 0.25 : 0.3,
        timeoutMs: 18000,
        onThinkingChunk: (chunk) => {
          thinkingText = chunk;
          onThinking?.(chunk);
        },
        onReplyChunk: (partial) => {
          onToken?.(partial);
        },
      });
      if (res.reply) {
        replyText = res.reply;
        if (res.thinking) thinkingText = res.thinking;
        modelUsed = cleanRequested && cleanRequested !== 'auto' ? `${cleanRequested} (${space.id})` : space.id;
        break;
      }
      if (res.error) {
        errors.push(`${space.id} -> ${res.error}`);
      }
    }
  }

  if (!replyText) {
    const chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: fullSystemInstruction },
    ];
    if (Array.isArray(history) && history.length > 0) {
      for (const msg of history) {
        if (msg?.role && msg?.text) {
          chatMessages.push({
            role: msg.role === 'user' ? 'user' : 'assistant',
            content: String(msg.text),
          });
        }
      }
    }
    chatMessages.push({ role: 'user', content: prompt });

    const freeFallback = await callFreePollinations(chatMessages);
    if (freeFallback.reply) {
      replyText = freeFallback.reply;
      if (freeFallback.thinking) thinkingText = freeFallback.thinking;
      modelUsed = 'openai-fast';
    } else if (freeFallback.error) {
      errors.push(freeFallback.error);
    }
  }

  if (thinkingText) {
    recordStep('reasoning', 'Model Thinking', thinkingText, 'brain', { isRealThinking: true });
  }

  return {
    reply: replyText,
    thinking: thinkingText || undefined,
    modelUsed: modelUsed || orderedSpaces[0]?.id,
    sources: searchResults.map((s) => ({ title: s.title, url: s.url })),
    steps,
    errorDetail: replyText ? undefined : errors[0] || 'Free AI models are temporarily busy. Please try again.',
  };
}

export const runOpenRouterAssistantEdge = runHuggingFaceAssistantEdge;

export interface OpenRouterFilePayload {
  prompt?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  sizeFormatted?: string;
  kind?: string;
  imageDataUrl?: string;
  previewImageUrls?: string[];
  fileDataUrl?: string;
  extractedText?: string;
  binarySummary?: string;
  history?: Array<{ role?: string; text?: string }>;
  model?: string;
  reasoning?: boolean;
}

export async function runHuggingFaceFileAnalysis(params: {
  huggingFaceKey?: string;
  openRouterKey?: string;
  openRouterApiKey?: string;
  payload: OpenRouterFilePayload;
}): Promise<{ reply: string; thinking?: string; modelUsed?: string; errorDetail?: string }> {
  const huggingFaceKey = params.huggingFaceKey || params.openRouterKey || params.openRouterApiKey || '';
  const { payload } = params;
  const prompt = (payload.prompt || '').trim();
  const fileName = (payload.fileName || '').trim() || 'uploaded-file';
  const mimeType = (payload.mimeType || '').trim().toLowerCase() || 'application/octet-stream';
  const sizeLabel =
    payload.sizeFormatted ||
    (payload.sizeBytes ? `${(payload.sizeBytes / (1024 * 1024)).toFixed(2)} MB` : 'unknown size');
  const kind = payload.kind || (mimeType.startsWith('image/') ? 'image' : 'file');

  const contextLines = [
    `Uploaded File: "${fileName}"`,
    `Kind: ${kind}`,
    `MIME Type: ${mimeType}`,
    `Size: ${sizeLabel}`,
    payload.binarySummary ? `\nFile Metadata & Inspection:\n${payload.binarySummary}` : '',
    payload.extractedText ? `\nExtracted File Content / Structure:\n${payload.extractedText.slice(0, 60000)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const defaultQuestion = `Analyze and explain this uploaded file ("${fileName}").`;
  const textInstruction = `${contextLines}\n\nUser Question: ${prompt || defaultQuestion}`;
  let systemInstruction = `${buildAISystemInstruction()} You are inspecting an uploaded file for the user. Answer directly and accurately.`;
  if (payload.reasoning) {
    systemInstruction +=
      ' First write your step-by-step file inspection reasoning inside <think>...</think> tags, then write your final answer after </think>.';
  }

  const candidateImageUrl = [payload.imageDataUrl, ...(payload.previewImageUrls || [])].find((u) =>
    isValidImageDataUrl(u)
  );

  if (candidateImageUrl) {
    const visionResult = await runHuggingFaceImageToText({
      imageDataUrl: candidateImageUrl,
      prompt: prompt || (kind === 'video' ? `Analyze this frame from video "${fileName}".` : ''),
      taskHint: prompt ? 'qa' : 'detailed',
      model: payload.model,
      huggingFaceKey,
    });
    if (visionResult.success && visionResult.text) {
      return {
        reply: visionResult.text,
        modelUsed: visionResult.modelUsed || 'gemma-3-12b-it',
      };
    }
  }

  const orderedSpaces = getOrderedFreeSpaces(payload.model, Boolean(payload.reasoning));
  const errors: string[] = [];

  for (const space of orderedSpaces) {
    if (space.kind === 'gemma4' && (!huggingFaceKey || !huggingFaceKey.startsWith('hf_'))) {
      continue;
    }
    const res = await callFreeHuggingFaceSpace(space, {
      prompt: textInstruction,
      systemInstruction,
      history: payload.history,
      huggingFaceKey,
      reasoning: Boolean(payload.reasoning),
      maxTokens: 1400,
      temperature: 0.25,
      timeoutMs: 20000,
    });
    if (res.reply) {
      return { reply: res.reply, thinking: res.thinking, modelUsed: space.id };
    }
    if (res.error) {
      errors.push(`${space.id} -> ${res.error}`);
    }
  }

  const chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemInstruction },
  ];
  if (Array.isArray(payload.history) && payload.history.length > 0) {
    for (const msg of payload.history.slice(-8)) {
      if (msg?.role && msg?.text) {
        chatMessages.push({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: String(msg.text),
        });
      }
    }
  }
  chatMessages.push({ role: 'user', content: textInstruction });

  const freeFallback = await callFreePollinations(chatMessages, 15000);
  if (freeFallback.reply) {
    return { reply: freeFallback.reply, thinking: freeFallback.thinking, modelUsed: 'openai-fast' };
  }
  if (freeFallback.error) {
    errors.push(freeFallback.error);
  }

  return { reply: '', errorDetail: errors[0] || 'Free AI file analysis could not generate a response.' };
}

export const runOpenRouterFileAnalysis = runHuggingFaceFileAnalysis;
