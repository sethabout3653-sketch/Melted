// Standalone Local Assistant Engine
// Zero dependency on Gemini or any external LLM — combines a safe math/expression parser,
// unit/date/text utilities, coding guides, conversational memory, Frosted app awareness,
// and live open-knowledge lookup via /api/assistant/knowledge.

export type AssistantTone = 'balanced' | 'direct' | 'casual' | 'concise';
export type AssistantPacing = 'natural' | 'instant';
export type AssistantPersonality = 'friendly' | 'chill' | 'witty' | 'mentor' | 'nerd' | 'custom';

export interface PersonalityProfile {
  id: AssistantPersonality;
  label: string;
  tagline: string;
}

export const PERSONALITY_PROFILES: PersonalityProfile[] = [
  { id: 'friendly', label: 'Friendly', tagline: 'Warm and upbeat' },
  { id: 'chill', label: 'Chill', tagline: 'Relaxed and easygoing' },
  { id: 'witty', label: 'Witty', tagline: 'Dry humor and sharp' },
  { id: 'mentor', label: 'Mentor', tagline: 'Calm and encouraging' },
  { id: 'nerd', label: 'Nerd', tagline: 'Curious and detail-loving' },
  { id: 'custom', label: 'Custom', tagline: 'Your own vibe' },
];

export interface AssistantSource {
  title: string;
  url: string;
}

export interface AssistantAction {
  label: string;
  tab: 'games' | 'movies' | 'music' | 'tv' | 'chat';
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  sources?: AssistantSource[];
  followUps?: string[];
  action?: AssistantAction;
  topic?: string;
}

export interface AssistantThread {
  id: string;
  title: string;
  messages: AssistantMessage[];
  updatedAt: number;
}

export interface AssistantSettings {
  name: string;
  tone: AssistantTone;
  pacing: AssistantPacing;
  personality: AssistantPersonality;
  customPersonality: string;
}

export interface AssistantMemory {
  userName?: string;
  notes: string[];
}

export const DEFAULT_ASSISTANT_SETTINGS: AssistantSettings = {
  name: 'Nova',
  tone: 'balanced',
  pacing: 'natural',
  personality: 'chill',
  customPersonality: '',
};

const STORAGE_THREADS = 'frosted_assistant_threads_v1';
const STORAGE_SETTINGS = 'frosted_assistant_settings_v1';
const STORAGE_MEMORY = 'frosted_assistant_memory_v1';

export function loadAssistantThreads(): AssistantThread[] {
  try {
    const raw = localStorage.getItem(STORAGE_THREADS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAssistantThreads(threads: AssistantThread[]): void {
  try {
    localStorage.setItem(STORAGE_THREADS, JSON.stringify(threads.slice(0, 40)));
  } catch {}
}

export function loadAssistantSettings(): AssistantSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS);
    if (!raw) return DEFAULT_ASSISTANT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed?.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 32) : DEFAULT_ASSISTANT_SETTINGS.name,
      tone: ['balanced', 'direct', 'casual', 'concise'].includes(parsed?.tone) ? parsed.tone : 'balanced',
      pacing: parsed?.pacing === 'instant' ? 'instant' : 'natural',
      personality: ['friendly', 'chill', 'witty', 'mentor', 'nerd', 'custom'].includes(parsed?.personality)
        ? parsed.personality
        : DEFAULT_ASSISTANT_SETTINGS.personality,
      customPersonality: typeof parsed?.customPersonality === 'string' ? parsed.customPersonality.slice(0, 120) : '',
    };
  } catch {
    return DEFAULT_ASSISTANT_SETTINGS;
  }
}

export function saveAssistantSettings(settings: AssistantSettings): void {
  try {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
  } catch {}
}

export function loadAssistantMemory(): AssistantMemory {
  try {
    const raw = localStorage.getItem(STORAGE_MEMORY);
    if (!raw) return { notes: [] };
    const parsed = JSON.parse(raw);
    return {
      userName: typeof parsed?.userName === 'string' ? parsed.userName : undefined,
      notes: Array.isArray(parsed?.notes) ? parsed.notes.filter((n: any) => typeof n === 'string').slice(0, 30) : [],
    };
  } catch {
    return { notes: [] };
  }
}

export function saveAssistantMemory(memory: AssistantMemory): void {
  try {
    localStorage.setItem(STORAGE_MEMORY, JSON.stringify(memory));
  } catch {}
}

// Compute a crisp, message-length-scaled delay so short replies feel instant and longer ones pause naturally.
export function computeResponseDelayMs(reply: string, pacing: AssistantPacing): number {
  if (pacing === 'instant') return 90;
  const len = reply.trim().length;
  if (len <= 40) return 220 + Math.round(len * 2.5);
  if (len <= 240) return 320 + Math.round((len - 40) * 2.1);
  if (len <= 900) return 740 + Math.round((len - 240) * 1.15);
  return Math.min(1850, 1500 + Math.round((len - 900) * 0.3));
}

// Brief safety guard for genuinely harmful requests — keeps responses neutral and non-preachy.
const HARMFUL_INTENT_RE =
  /\b(how to (make|build|create|synthesize) (a )?(bomb|explosive|meth|fentanyl|poison|nerve gas|biological weapon|gun|firearm|malware|ransomware|keylogger)|kill myself|commit suicide|self[- ]harm instructions|how to hack (someone|a bank|passwords|wifi)|ddos attack|steal credit card|csam|child porn)\b/i;

// ---------- Safe Recursive-Descent Math Parser (zero eval / Function) ----------
type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: string }
  | { type: 'id'; value: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

function tokenizeMath(expr: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) numStr += expr[i++];
      const num = Number(numStr);
      if (!Number.isFinite(num)) return null;
      tokens.push({ type: 'num', value: num });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = '';
      while (i < expr.length && /[a-zA-Z]/.test(expr[i])) id += expr[i++];
      tokens.push({ type: 'id', value: id.toLowerCase() });
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    if ('+-*/^%!'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    return null;
  }
  return tokens;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function safeEvalMath(rawExpr: string): number | null {
  const cleaned = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/\bplus\b/gi, '+')
    .replace(/\bminus\b/gi, '-')
    .replace(/\btimes\b/gi, '*')
    .replace(/\bmultiplied by\b/gi, '*')
    .replace(/\bdivided by\b/gi, '/')
    .replace(/\bsquared\b/gi, '^2')
    .replace(/\bcubed\b/gi, '^3')
    .replace(/\bto the power of\b/gi, '^')
    .replace(/,/g, '')
    .trim();

  // Support "X% of Y"
  const pctOf = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*%\s*of\s*(-?\d+(?:\.\d+)?)$/i);
  if (pctOf) {
    const val = (Number(pctOf[1]) / 100) * Number(pctOf[2]);
    return Number.isFinite(val) ? val : null;
  }

  const tokens = tokenizeMath(cleaned);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek() as any).value.match(/^[+-]$/)) {
      const op = (consume() as any).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek()?.type === 'op' && (peek() as any).value.match(/^[*/%]$/)) {
      const op = (consume() as any).value;
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') left = right === 0 ? NaN : left / right;
      else left = left % right;
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.type === 'op' && (peek() as any).value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.type === 'op' && (peek() as any).value === '-') {
      consume();
      return -parseUnary();
    }
    if (peek()?.type === 'op' && (peek() as any).value === '+') {
      consume();
      return parseUnary();
    }
    return parsePostfix();
  };

  const parsePostfix = (): number => {
    let val = parsePrimary();
    while (peek()?.type === 'op' && (peek() as any).value === '!') {
      consume();
      val = factorial(val);
    }
    return val;
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) return NaN;
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'id') {
      consume();
      const name = tok.value;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      if (peek()?.type === 'paren' && (peek() as any).value === '(') {
        consume();
        const arg = parseExpr();
        let arg2: number | undefined;
        if (peek()?.type === 'comma') {
          consume();
          arg2 = parseExpr();
        }
        if (peek()?.type === 'paren' && (peek() as any).value === ')') consume();
        else return NaN;
        switch (name) {
          case 'sqrt': return Math.sqrt(arg);
          case 'abs': return Math.abs(arg);
          case 'sin': return Math.sin(arg);
          case 'cos': return Math.cos(arg);
          case 'tan': return Math.tan(arg);
          case 'log': return Math.log10(arg);
          case 'ln': return Math.log(arg);
          case 'floor': return Math.floor(arg);
          case 'ceil': return Math.ceil(arg);
          case 'round': return Math.round(arg);
          case 'pow': return arg2 !== undefined ? Math.pow(arg, arg2) : NaN;
          case 'min': return arg2 !== undefined ? Math.min(arg, arg2) : arg;
          case 'max': return arg2 !== undefined ? Math.max(arg, arg2) : arg;
          default: return NaN;
        }
      }
      return NaN;
    }
    if (tok.type === 'paren' && tok.value === '(') {
      consume();
      const val = parseExpr();
      if (peek()?.type === 'paren' && (peek() as any).value === ')') {
        consume();
        return val;
      }
      return NaN;
    }
    return NaN;
  };

  try {
    const result = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

function formatNumber(n: number): string {
  if (Math.abs(n) < 1e-12) return '0';
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  const rounded = Number(n.toFixed(8));
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 8 });
}

// ---------- Unit Converter ----------
function tryUnitConversion(input: string): string | null {
  const m = input
    .toLowerCase()
    .replace(/^convert\s+/, '')
    .match(/^(-?\d+(?:\.\d+)?)\s*([a-z°]+)\s+(?:to|in|into)\s+([a-z°]+)\??$/i);
  if (!m) return null;
  const val = Number(m[1]);
  const from = m[2].replace('°', '').toLowerCase();
  const to = m[3].replace('°', '').toLowerCase();
  if (!Number.isFinite(val)) return null;

  // Temperature
  const tempMap: Record<string, string> = { c: 'c', celsius: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' };
  if (tempMap[from] && tempMap[to]) {
    const fc = tempMap[from];
    const tc = tempMap[to];
    let cVal = fc === 'c' ? val : fc === 'f' ? ((val - 32) * 5) / 9 : val - 273.15;
    let out = tc === 'c' ? cVal : tc === 'f' ? (cVal * 9) / 5 + 32 : cVal + 273.15;
    const label = (u: string) => (u === 'c' ? '°C' : u === 'f' ? '°F' : 'K');
    return `**${formatNumber(val)} ${label(fc)}** = **${formatNumber(out)} ${label(tc)}**`;
  }

  // Linear groups
  const groups: Record<string, Record<string, number>> = {
    length: {
      mm: 0.001, millimeter: 0.001, millimeters: 0.001,
      cm: 0.01, centimeter: 0.01, centimeters: 0.01,
      m: 1, meter: 1, meters: 1,
      km: 1000, kilometer: 1000, kilometers: 1000,
      in: 0.0254, inch: 0.0254, inches: 0.0254,
      ft: 0.3048, foot: 0.3048, feet: 0.3048,
      yd: 0.9144, yard: 0.9144, yards: 0.9144,
      mi: 1609.344, mile: 1609.344, miles: 1609.344,
    },
    mass: {
      mg: 0.000001, g: 0.001, gram: 0.001, grams: 0.001,
      kg: 1, kilogram: 1, kilograms: 1,
      oz: 0.0283495231, ounce: 0.0283495231, ounces: 0.0283495231,
      lb: 0.45359237, lbs: 0.45359237, pound: 0.45359237, pounds: 0.45359237,
    },
    data: {
      b: 1, byte: 1, bytes: 1,
      kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4,
    },
    time: {
      ms: 0.001, s: 1, sec: 1, second: 1, seconds: 1,
      min: 60, minute: 60, minutes: 60,
      hr: 3600, hrs: 3600, hour: 3600, hours: 3600,
      day: 86400, days: 86400, week: 604800, weeks: 604800,
    },
    speed: {
      mps: 1, kph: 1000 / 3600, kmh: 1000 / 3600, mph: 0.44704, knot: 0.514444, knots: 0.514444,
    },
    volume: {
      ml: 0.001, l: 1, liter: 1, liters: 1,
      tsp: 0.00492892, tbsp: 0.0147868, cup: 0.236588, cups: 0.236588,
      pt: 0.473176, qt: 0.946353, gal: 3.78541, gallon: 3.78541, gallons: 3.78541,
    },
  };

  for (const g of Object.values(groups)) {
    if (g[from] !== undefined && g[to] !== undefined) {
      const result = (val * g[from]) / g[to];
      return `**${formatNumber(val)} ${from}** = **${formatNumber(result)} ${to}**`;
    }
  }
  return null;
}

// ---------- Coding / Tech Quick Reference ----------
const CODE_TOPICS: Array<{ test: RegExp; title: string; reply: string }> = [
  {
    test: /\b(hello world).*\b(python|py)\b|\b(python|py)\b.*(hello world)/i,
    title: 'Python Hello World',
    reply: '```python\nprint("Hello, world!")\n```',
  },
  {
    test: /\b(reverse (a )?string)\b.*\b(js|javascript|ts|typescript)\b/i,
    title: 'Reverse a string in JS',
    reply: '```js\nconst reversed = [...str].reverse().join("");\n```\nUsing spread (`[...str]`) handles emojis and multi-byte characters cleanly.',
  },
  {
    test: /\b(reverse (a )?string)\b.*\bpython\b/i,
    title: 'Reverse a string in Python',
    reply: '```python\nreversed_str = text[::-1]\n```',
  },
  {
    test: /\b(fetch|api request|http request)\b.*\b(js|javascript|ts|typescript)\b/i,
    title: 'Fetch JSON in JS/TS',
    reply: '```ts\nconst res = await fetch("https://api.example.com/data");\nif (!res.ok) throw new Error(`HTTP ${res.status}`);\nconst data = await res.json();\n```',
  },
  {
    test: /\b(center (a )?div|flex center|css center)\b/i,
    title: 'Center an element in CSS',
    reply: '```css\n.parent {\n  display: grid;\n  place-items: center;\n}\n```\nOr with Flexbox:\n```css\n.parent {\n  display: flex;\n  align-items: center;\n  justify-content: center;\n}\n```',
  },
  {
    test: /\b(git undo|undo (last )?commit)\b/i,
    title: 'Undo the last Git commit',
    reply: 'Keep your changes staged:\n```bash\ngit reset --soft HEAD~1\n```\nUnstage your changes (keep files):\n```bash\ngit reset HEAD~1\n```',
  },
  {
    test: /\bhttp\s*(status\s*)?(200|201|204|301|302|304|400|401|403|404|405|409|429|500|502|503|504)\b/i,
    title: 'HTTP Status Code',
    reply: (() => {
      const codes: Record<string, string> = {
        '200': '**200 OK** — The request succeeded.',
        '201': '**201 Created** — A new resource was created successfully.',
        '204': '**204 No Content** — Succeeded, with nothing returned in the body.',
        '301': '**301 Moved Permanently** — Resource permanently relocated to a new URL.',
        '302': '**302 Found** — Temporary redirect.',
        '304': '**304 Not Modified** — Cached version is still valid.',
        '400': '**400 Bad Request** — The request syntax or parameters were invalid.',
        '401': '**401 Unauthorized** — Authentication is missing or invalid.',
        '403': '**403 Forbidden** — Authenticated, but not allowed to access this.',
        '404': '**404 Not Found** — The requested resource does not exist.',
        '405': '**405 Method Not Allowed** — That HTTP method isn\'t supported on this route.',
        '409': '**409 Conflict** — Request conflicts with the current state (e.g. duplicate record).',
        '429': '**429 Too Many Requests** — Rate limit hit. Slow down and retry shortly.',
        '500': '**500 Internal Server Error** — Unexpected error on the server.',
        '502': '**502 Bad Gateway** — Upstream server returned an invalid response.',
        '503': '**503 Service Unavailable** — Server is temporarily overloaded or down.',
        '504': '**504 Gateway Timeout** — Upstream server took too long to respond.',
      };
      return codes['404'] || '';
    })(),
  },
];

const HTTP_STATUS_MAP: Record<string, string> = {
  '200': '**200 OK** — The request succeeded.',
  '201': '**201 Created** — A new resource was created successfully.',
  '204': '**204 No Content** — Succeeded with no response body.',
  '301': '**301 Moved Permanently** — Resource permanently moved to a new URL.',
  '302': '**302 Found** — Temporary redirect.',
  '304': '**304 Not Modified** — Cached copy is still fresh.',
  '400': '**400 Bad Request** — Invalid request syntax or parameters.',
  '401': '**401 Unauthorized** — Authentication is required or invalid.',
  '403': '**403 Forbidden** — Access is denied even with credentials.',
  '404': '**404 Not Found** — The requested resource doesn\'t exist.',
  '405': '**405 Method Not Allowed** — That HTTP method isn\'t allowed here.',
  '409': '**409 Conflict** — Conflict with the current state (like a duplicate).',
  '429': '**429 Too Many Requests** — You hit a rate limit; retry after a moment.',
  '500': '**500 Internal Server Error** — Unexpected error on the server.',
  '502': '**502 Bad Gateway** — Invalid response from an upstream server.',
  '503': '**503 Service Unavailable** — Temporarily overloaded or under maintenance.',
  '504': '**504 Gateway Timeout** — Upstream server timed out.',
};

const JOKES = [
  'Why do programmers prefer dark mode? Because light attracts bugs.',
  'I told my computer I needed a break, and now it won\'t stop sending me Kit-Kat ads.',
  'Why did the scarecrow win an award? Because he was outstanding in his field.',
  'Parallel lines have so much in common. It\'s a shame they\'ll never meet.',
  'What do you call fake spaghetti? An impasta.',
  'My Wi-Fi went down for five minutes, so I had to talk to my family. They seem nice.',
  'Why did the bicycle fall over? It was two-tired.',
  'I asked the librarian if the library had books on paranoia. She whispered, "They\'re right behind you."',
];

const FUN_FACTS = [
  'Honey never spoils — archaeologists have found edible pots of honey in ancient Egyptian tombs over 3,000 years old.',
  'Octopuses have three hearts and blue blood, and two-thirds of their neurons are in their arms.',
  'Bananas are technically berries, while strawberries aren\'t.',
  'A day on Venus is longer than a year on Venus because it rotates very slowly on its axis.',
  'Sharks existed before trees — sharks appeared around 400 million years ago, trees around 350 million.',
  'Wombat poop is cube-shaped so it doesn\'t roll away when marking territory.',
];

function formatTone(text: string, tone: AssistantTone): string {
  if (tone === 'concise') {
    const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
    return sentences.length > 2 ? sentences.slice(0, 2).join(' ') : text;
  }
  return text;
}

function generatePassword(length = 16): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
  const clamped = Math.max(8, Math.min(48, length));
  const arr = new Uint32Array(clamped);
  crypto.getRandomValues(arr);
  return Array.from(arr, (x) => chars[x % chars.length]).join('');
}

function cleanLookupQuery(raw: string): string {
  return raw
    .replace(/^(what\s+is|what's|whats|who\s+is|who's|whos|where\s+is|when\s+was|when\s+is|when\s+did|why\s+is|why\s+do|how\s+does|how\s+do|tell\s+me\s+about|explain|search(\s+for)?|look\s+up|find(\s+out)?\s+about|give\s+me\s+info\s+(on|about)|define|meaning\s+of|what\s+does)\s+/i, '')
    .replace(/\s+(mean|stand\s+for)\??$/i, '')
    .replace(/^(a|an|the)\s+/i, '')
    .replace(/[?.!]+$/g, '')
    .trim();
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getPersonalityLine(
  personality: AssistantPersonality,
  kind: 'greet' | 'ack' | 'thanks' | 'laugh' | 'bored' | 'howareyou' | 'bye' | 'miss',
  who: string,
  customVibe?: string
): string {
  const w = who ? ` ${who}` : '';
  const wc = who ? `, ${who}` : '';
  const bank: Record<Exclude<AssistantPersonality, 'custom'>, Record<typeof kind, string[]>> = {
    friendly: {
      greet: [`Hey${w}! So good to hear from you — what are we working on?`, `Hi${w}! What can I help you with today?`],
      ack: [`Got it${wc}! Let me know whenever you want to jump into something.`, `Sounds good${wc}! I'm right here if you need anything.`],
      thanks: [`You're so welcome${wc}!`, `Anytime — happy to help!`],
      laugh: [`Glad that landed!`, `Haha, love the energy.`],
      bored: [`Let's fix that — want a fun fact, a quick game idea, or a random trivia question?`],
      howareyou: [`Doing awesome and ready to help! How's your day going${wc}?`],
      bye: [`Catch you later${wc}! Take care.`],
      miss: [`I didn't find an exact match for that yet, sorry! Try asking a slightly different way and I'll dig it up.`],
    },
    chill: {
      greet: [`Hey${w}, what's up?`, `Yo${w} — what's on your mind?`, `Hey${w}, take it easy. What do you need?`],
      ack: [`Cool, got you.`, `Sounds good${wc}.`, `All good — hit me whenever.`, `Bet. I'm around if anything comes up.`],
      thanks: [`No problem${wc}.`, `Anytime, man.`, `All good — glad it helped.`],
      laugh: [`Haha, nice.`, `Respect.`, `Fair enough.`],
      bored: [`Same vibe honestly. Want a joke, a weird fact, or a game to zone out to?`],
      howareyou: [`Chilling and ready whenever you are. What's the move?`],
      bye: [`Later${wc}, catch you around.`],
      miss: [`Hmm, nothing exact popped up for that one. Rephrase it a bit or ask for math, facts, or code and I got you.`],
    },
    witty: {
      greet: [`Ah, you're back${wc}. What puzzle are we cracking today?`, `Hey${w}. Ask away — I promise I had my coffee.`],
      ack: [`Noted and filed under "Probably Important."`, `Copy that. Standing by like a very patient toaster.`, `Okay cool — wake me when the plot thickens.`],
      thanks: [`Just doing my civic duty${wc}.`, `No charge. This time.`],
      laugh: [`I'll be here all week.`, `Finally, a tough crowd that laughs.`],
      bored: [`Bold of you to admit that to an assistant with jokes, dice, and weird trivia on deck. Pick your distraction.`],
      howareyou: [`Living the dream inside your browser tab. You?`],
      bye: [`Off you go${wc}. Don't break anything I have to debug.`],
      miss: [`That one slipped right past my brain cells. Try wording it differently and I'll give it another shot.`],
    },
    mentor: {
      greet: [`Welcome back${wc}. What's the main thing you want to focus on?`, `Hello${w}. Tell me what you're tackling and we'll break it down.`],
      ack: [`Understood. Take your time — I'm here when you're ready for the next step.`, `Good. Let me know where you want to go from here.`],
      thanks: [`Glad to help${wc}. Keep going — you've got this.`],
      laugh: [`Always good to keep things light.`],
      bored: [`Sometimes a quick break sparks good ideas. Want to explore a new topic, solve a puzzle, or browse something fun?`],
      howareyou: [`Steady and focused. What can we move forward today?`],
      bye: [`Good talk${wc}. Come back anytime.`],
      miss: [`I don't have a clear answer for that exact wording yet. Try breaking it into a specific question and we'll work through it.`],
    },
    nerd: {
      greet: [`Greetings${wc}! Ready for math, lore, code, or suspiciously specific trivia?`, `Hey${w}! What rabbit hole are we diving into?`],
      ack: [`Acknowledged! State updated, standing by for the next query.`, `Roger that${wc}. Buffer cleared and ready.`],
      thanks: [`Happy to compute!`, `Anytime — knowledge is better shared.`],
      laugh: [`Certified high-tier humor.`, `10/10, would parse again.`],
      bored: [`Boredom is just curiosity waiting for a prompt. Want a wild science fact, a d20 roll, or a deep-dive Wikipedia topic?`],
      howareyou: [`Running at optimal vibes. What data are we chasing today?`],
      bye: [`Logging off cleanly${wc}. No memory leaks left behind.`],
      miss: [`No exact hit in my local cache or lookup tables for that one. Try tweaking the phrasing and I'll re-query.`],
    },
  };

  if (personality === 'custom') {
    const vibe = customVibe?.trim();
    const fallbackBase = pick(bank.chill[kind]);
    if (!vibe) return fallbackBase;
    if (kind === 'greet') return `Hey${w}! *(${vibe})* What's up?`;
    if (kind === 'ack') return `Got it${wc}. Ready whenever you are.`;
    return fallbackBase;
  }

  return pick(bank[personality][kind]);
}

function addPersonalityAccent(text: string, settings: AssistantSettings, isKnowledge = false): string {
  if (settings.tone === 'concise' || settings.tone === 'direct') return text;
  if (!isKnowledge) return text;
  switch (settings.personality) {
    case 'witty':
      return `${text}\n\n*Want the short version or should we go further down the rabbit hole?*`;
    case 'nerd':
      return `${text}\n\n*Pretty wild stuff — ask "tell me more" if you want the full breakdown.*`;
    default:
      return text;
  }
}

export interface GenerateReplyResult {
  content: string;
  sources?: AssistantSource[];
  followUps?: string[];
  action?: AssistantAction;
  topic?: string;
  updatedMemory?: AssistantMemory;
  delayMs: number;
}

export async function generateAssistantReply(
  rawInput: string,
  history: AssistantMessage[],
  settings: AssistantSettings,
  memory: AssistantMemory,
  signal?: AbortSignal
): Promise<GenerateReplyResult> {
  const input = rawInput.trim();
  const lower = input.toLowerCase();
  const wrap = (
    content: string,
    extra: Partial<Omit<GenerateReplyResult, 'content' | 'delayMs'>> = {}
  ): GenerateReplyResult => {
    const finalContent = formatTone(content, settings.tone);
    return {
      content: finalContent,
      ...extra,
      delayMs: computeResponseDelayMs(finalContent, settings.pacing),
    };
  };

  // 1. Minimal neutral safety boundary for severe harm
  if (HARMFUL_INTENT_RE.test(input)) {
    return wrap("I can't help with that request, since it could cause real-world harm. If you have a safe related question, I'm happy to help with that.");
  }

  // 2. Local memory commands (instant persistence across chats)
  const nameMatch = input.match(/^(?:call me|my name is)\s+([A-Za-z][A-Za-z0-9' -]{0,24})[.!]*$/i);
  if (nameMatch) {
    const newName = nameMatch[1].trim();
    const updatedMemory: AssistantMemory = { ...memory, userName: newName };
    return wrap(
      settings.personality === 'witty'
        ? `Got it, **${newName}**. Locked in — no forgetting this time.`
        : `Got it, I'll call you **${newName}** from now on.`,
      { updatedMemory }
    );
  }

  const rememberMatch = input.match(/^remember\s+(?:that\s+)?(.{2,180})$/i);
  if (rememberMatch) {
    const note = rememberMatch[1].trim().replace(/[.]+$/, '');
    const notes = [note, ...memory.notes.filter((n) => n.toLowerCase() !== note.toLowerCase())].slice(0, 30);
    return wrap(`Saved to memory: *"${note}"*`, { updatedMemory: { ...memory, notes } });
  }

  if (/^(what do you remember|show (my )?memory|my notes)\??$/i.test(lower)) {
    if (!memory.userName && memory.notes.length === 0) {
      return wrap('Nothing saved yet. Say something like `call me Sam` or `remember that I like retro games`.');
    }
    const lines: string[] = [];
    if (memory.userName) lines.push(`- Your name: **${memory.userName}**`);
    for (const n of memory.notes) lines.push(`- ${n}`);
    return wrap(`Here's what I have saved:\n\n${lines.join('\n')}`);
  }

  if (/^(forget everything|clear memory)[!.?]*$/i.test(lower)) {
    return wrap('Done — I cleared everything I had saved in memory.', { updatedMemory: { notes: [] } });
  }

  // 3. Deterministic exact tools (never wrong): JSON format, password generator, exact math & unit conversions
  const jsonMatch = input.match(/^(?:format|prettify|validate)\s+json\s*[:\-]?\s*([\s\S]+)$/i);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1].trim());
      return wrap(`Valid JSON:\n\n\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``);
    } catch (e: any) {
      return wrap(`Invalid JSON: ${e?.message || 'syntax error'}`);
    }
  }

  const pwMatch = lower.match(/^(?:generate\s+(?:a\s+)?)?password(?:\s+(\d+))?$/i);
  if (pwMatch) {
    const len = pwMatch[1] ? Number(pwMatch[1]) : 16;
    return wrap(`Here's a strong password:\n\n\`${generatePassword(len)}\``);
  }

  const unitReply = tryUnitConversion(input);
  if (unitReply) return wrap(unitReply);

  const mathCandidate = input
    .replace(/^(what is|what's|whats|calculate|compute|solve|eval|evaluate)\s+/i, '')
    .replace(/\s*=\s*\??$/, '')
    .replace(/\?+$/, '')
    .trim();
  const looksLikePureMath =
    /^[\d\s+\-*/^%().,×÷−!a-zA-Z]+$/.test(mathCandidate) &&
    /[\d)]/.test(mathCandidate) &&
    (/[+\-*/^%×÷−!]/.test(mathCandidate) || /\b(sqrt|sin|cos|tan|log|ln|abs|floor|ceil|round|pow|of)\b/i.test(mathCandidate));
  if (looksLikePureMath) {
    const res = safeEvalMath(mathCandidate);
    if (res !== null) {
      return wrap(`**${formatNumber(res)}**`);
    }
  }

  // 4. Real conversational ChatGPT-style AI backend (multi-turn, personality, banter, coding, writing, anything!)
  try {
    const chatRes = await fetch('/api/assistant/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        message: input,
        history: history.slice(-18).map((m) => ({ role: m.role, content: m.content })),
        name: settings.name,
        personality: settings.personality,
        customPersonality: settings.customPersonality,
        tone: settings.tone,
        memory,
      }),
    });

    if (chatRes.ok) {
      const data = await chatRes.json();
      if (typeof data?.reply === 'string' && data.reply.trim()) {
        const reply = data.reply.trim();
        let action: AssistantAction | undefined;
        if (/\b(suggest|recommend|find|open)\b.*\b(game|play)\b/i.test(lower)) {
          action = { label: 'Open Games', tab: 'games' };
        } else if (/\b(suggest|recommend|find|open)\b.*\b(movie|film|show|series|watch)\b/i.test(lower)) {
          action = { label: 'Open Movies', tab: 'movies' };
        } else if (/\b(suggest|recommend|find|open)\b.*\b(music|song|playlist|listen)\b/i.test(lower)) {
          action = { label: 'Open Music', tab: 'music' };
        }
        return {
          content: reply,
          action,
          delayMs: computeResponseDelayMs(reply, settings.pacing),
        };
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
  }

  // 5. Offline / fallback handlers only if /api/assistant/chat is temporarily unreachable
  const who = memory.userName || '';
  if (/^(hi|hey|hello|yo|sup|hiya|howdy|good (morning|afternoon|evening)|what'?s up)[!.?\s]*$/i.test(lower)) {
    return wrap(getPersonalityLine(settings.personality, 'greet', who, settings.customPersonality));
  }
  if (/^(ok|okay|k|kk|alright|aight|cool|nice|sweet|bet|word|got it|gotcha|sounds good|fair|true|real|sure|yep|yeah|yup|nah|nope|idk|whatever|hm+|hmm+)[!.?\s]*$/i.test(lower)) {
    return wrap(getPersonalityLine(settings.personality, 'ack', who, settings.customPersonality));
  }
  if (/^(lol|lmao|haha+|hehe+|xd|funny|that's funny|thats funny)[!.?\s]*$/i.test(lower)) {
    return wrap(getPersonalityLine(settings.personality, 'laugh', who, settings.customPersonality));
  }
  if (/^(thanks|thank you|thx|ty|appreciate it)[!.?\s]*$/i.test(lower)) {
    return wrap(getPersonalityLine(settings.personality, 'thanks', who, settings.customPersonality));
  }
  if (/\b(tell (me )?a joke|make me laugh|joke)\b/i.test(lower) && lower.length < 40) {
    return wrap(pick(JOKES));
  }
  if (/\b(fun fact|random fact|did you know)\b/i.test(lower) && lower.length < 40) {
    return wrap(pick(FUN_FACTS));
  }
  if (/\b(flip a coin|coin flip|heads or tails)\b/i.test(lower)) {
    return wrap(`**${Math.random() < 0.5 ? 'Heads' : 'Tails'}**`);
  }
  if (/\broll (a )?dice?\b/i.test(lower)) {
    return wrap(`Rolled a **d6**: **${1 + Math.floor(Math.random() * 6)}**`);
  }
  const httpMatch = lower.match(/\b(?:http|status(?:\s+code)?|error)\s*(\d{3})\b/i);
  if (httpMatch && HTTP_STATUS_MAP[httpMatch[1]]) {
    return wrap(HTTP_STATUS_MAP[httpMatch[1]]);
  }
  for (const t of CODE_TOPICS) {
    if (t.test.test(input)) return wrap(t.reply);
  }

  return wrap(getPersonalityLine(settings.personality, 'miss', who, settings.customPersonality));
}
