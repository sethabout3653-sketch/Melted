import express from 'express';
import fs from 'fs';
import path from 'path';
import * as esbuild from 'esbuild';

export type GitHubToolName =
  | 'list_files'
  | 'search_files'
  | 'search_code'
  | 'read_file'
  | 'patch_file'
  | 'edit_file'
  | 'delete_file'
  | 'manage_repo'
  | 'manage_branches'
  | 'manage_issues'
  | 'github_api';

export interface GitHubPreviewLine {
  type: 'add' | 'remove' | 'context' | 'info';
  text: string;
}

export interface GitHubToolLog {
  id: string;
  tool: GitHubToolName;
  path?: string;
  status: 'running' | 'ok' | 'error';
  summary: string;
  branch?: string;
  commitSha?: string;
  commitUrl?: string;
  previewTitle?: string;
  previewLines?: GitHubPreviewLine[];
}

interface RegisterGitHubAssistantOptions {
  readOpenRouterApiKey: () => string;
  readGroqApiKey: () => string;
  envDir: string;
}

const GITHUB_SEGMENT_RE = /^[A-Za-z0-9._-]{1,100}$/;
const GITHUB_BRANCH_RE = /^[A-Za-z0-9._/-]{1,120}$/;
const ALLOWED_HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

function readEnvFileKey(envPath: string, keys: string[]): string {
  try {
    if (!fs.existsSync(envPath)) return '';
    const content = fs.readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const k = trimmed.slice(0, eq).trim();
      if (!keys.includes(k)) continue;
      let v = trimmed.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1).trim();
      }
      if (v && !v.includes('your_')) return v;
    }
  } catch {}
  return '';
}

function readGitHubToken(envDir: string): string {
  const keys = ['GITHUB_TOKEN', 'GH_TOKEN', 'GITHUB_PERSONAL_ACCESS_TOKEN', 'GITHUB_PAT'];
  for (const k of keys) {
    const val = (process.env[k] || '').trim();
    if (val && !val.includes('your_')) return val;
  }
  for (const file of ['.env.local', '.env']) {
    const val = readEnvFileKey(path.resolve(envDir, file), keys);
    if (val) return val;
  }
  return '';
}

function isValidRepoSegment(val: unknown): val is string {
  return typeof val === 'string' && GITHUB_SEGMENT_RE.test(val) && val !== '.' && val !== '..';
}

function sanitizeRepoPath(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return '';
  if (typeof raw !== 'string') return null;
  const p = raw.trim().replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
  if (p.includes('\0') || p.includes('\r') || p.includes('\n')) return null;
  if (p === '') return '';
  const parts = p.split('/');
  if (parts.some((seg) => !seg || seg === '.' || seg === '..')) return null;
  if (p.length > 300) return null;
  return p;
}

function sanitizeBranch(raw: unknown, fallback = 'main'): string {
  if (typeof raw !== 'string') return fallback;
  const b = raw.trim();
  if (!b || !GITHUB_BRANCH_RE.test(b) || b.includes('..') || b.startsWith('/') || b.endsWith('/')) {
    return fallback;
  }
  return b;
}

function encodePathSegments(repoPath: string): string {
  if (!repoPath) return '';
  return repoPath
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
}

function sanitizeGitHubUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'github.com' || parsed.hostname.endsWith('.github.io'))
    ) {
      return parsed.toString();
    }
  } catch {}
  return undefined;
}

// Strict validation so universal github_api tool can ONLY call relative paths on https://api.github.com
function sanitizeGitHubApiEndpoint(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const ep = raw.trim();
  if (!ep.startsWith('/')) return null;
  if (ep.startsWith('//') || ep.includes('://') || ep.includes('\\') || ep.includes('@')) return null;
  if (/[\s\r\n\0]/.test(ep)) return null;
  const pathOnly = ep.split('?')[0];
  if (pathOnly.split('/').some((seg) => seg === '..')) return null;
  if (ep.length > 500) return null;
  return ep;
}

async function ghFetch(token: string, apiPath: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://api.github.com${apiPath}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Frosted-Assistant/1.0',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
    signal: AbortSignal.timeout(15000),
  });
}

function buildPatchPreview(findStr: string, replaceStr: string): GitHubPreviewLine[] {
  const lines: GitHubPreviewLine[] = [];
  const oldLines = findStr.replace(/\r\n/g, '\n').split('\n').slice(0, 14);
  const newLines = replaceStr.replace(/\r\n/g, '\n').split('\n').slice(0, 14);
  for (const l of oldLines) lines.push({ type: 'remove', text: l });
  for (const l of newLines) lines.push({ type: 'add', text: l });
  return lines;
}

function buildFilePreview(content: string, kind: 'add' | 'context' = 'add', maxLines = 18): GitHubPreviewLine[] {
  const raw = content.replace(/\r\n/g, '\n').split('\n');
  const out: GitHubPreviewLine[] = raw.slice(0, maxLines).map((line) => ({ type: kind, text: line }));
  if (raw.length > maxLines) {
    out.push({ type: 'info', text: `... +${raw.length - maxLines} more line${raw.length - maxLines === 1 ? '' : 's'}` });
  }
  return out;
}

function buildCompactDiff(before: string, after: string): GitHubPreviewLine[] {
  const a = before.replace(/\r\n/g, '\n').split('\n');
  const b = after.replace(/\r\n/g, '\n').split('\n');
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }
  const out: GitHubPreviewLine[] = [];
  if (start > 0) {
    out.push({ type: 'context', text: a[start - 1] });
  }
  for (let i = start; i <= endA && out.length < 14; i++) {
    out.push({ type: 'remove', text: a[i] });
  }
  for (let i = start; i <= endB && out.length < 26; i++) {
    out.push({ type: 'add', text: b[i] });
  }
  if (endB + 1 < b.length && out.length < 28) {
    out.push({ type: 'context', text: b[endB + 1] });
  }
  if (out.length === 0) {
    return [{ type: 'info', text: 'File content unchanged' }];
  }
  return out;
}

const SEARCH_STOP_WORDS = new Set([
  'the', 'a', 'an', 'in', 'on', 'to', 'of', 'for', 'my', 'our', 'your', 'this', 'that', 'is', 'it', 'and', 'or',
  'app', 'repo', 'repository', 'project', 'file', 'files', 'code', 'tab', 'tabs', 'page', 'pages', 'view', 'views',
  'screen', 'section', 'component', 'components', 'edit', 'update', 'fix', 'change', 'make', 'add', 'remove', 'delete',
  'please', 'can', 'you', 'with', 'from', 'into', 'new', 'some', 'all', 'just', 'like', 'more', 'better',
]);

function extractSearchTokens(text: string): string[] {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9/_.-]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  const meaningful = raw.filter((t) => !SEARCH_STOP_WORDS.has(t));
  return Array.from(new Set(meaningful.length > 0 ? meaningful : raw)).slice(0, 8);
}

function rankRepoTreePaths(tree: any[], queryText: string, limit = 25): Array<{ path: string; type: 'dir' | 'file'; score: number }> {
  const qLower = queryText.trim().toLowerCase();
  const tokens = extractSearchTokens(queryText);
  if (tokens.length === 0 && !qLower) return [];

  const ranked: Array<{ path: string; type: 'dir' | 'file'; score: number }> = [];
  for (const node of tree) {
    if (typeof node?.path !== 'string') continue;
    const p = node.path;
    const pLower = p.toLowerCase();
    const baseName = pLower.split('/').pop() || pLower;
    const isDir = node.type === 'tree';

    let score = 0;
    if (qLower && pLower.includes(qLower)) score += 90;
    if (qLower && baseName.includes(qLower)) score += 60;

    let tokenHits = 0;
    for (const tok of tokens) {
      if (baseName.includes(tok)) {
        score += 55;
        tokenHits++;
      } else if (pLower.includes(tok)) {
        score += 22;
        tokenHits++;
      }
    }
    if (score === 0) continue;
    if (tokenHits > 1) score += tokenHits * 15;

    if (!isDir) {
      if (/^src\/(components|views|pages|screens|features)\//i.test(p)) score += 20;
      else if (/^src\//i.test(p)) score += 10;
      if (/\.(tsx|jsx|ts|js|html|css)$/i.test(p)) score += 8;
      if (/(view|page|screen|panel|player)\.(tsx|jsx|ts|js)$/i.test(baseName)) score += 12;
      if (/(lock|config|modal)/i.test(baseName) && !tokens.some((t) => baseName.includes(t))) score -= 12;
      if (/(package-lock\.json|bun\.lock|\.png$|\.jpg$|\.svg$|\.webp$|\.ico$|dist\/)/i.test(p)) score -= 40;
    } else {
      score -= 8;
    }

    if (score > 0) {
      ranked.push({ path: p, type: isDir ? 'dir' : 'file', score });
    }
  }

  return ranked.sort((a, b) => b.score - a.score || a.path.length - b.path.length).slice(0, limit);
}

function buildCodeOutline(lines: string[]): string[] {
  const outline: string[] = [];
  for (let i = 0; i < lines.length && outline.length < 20; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;
    const isDecl =
      /^(export\s+)?(default\s+)?(async\s+)?(function|class)\s+[A-Za-z0-9_]+/.test(trimmed) ||
      /^(export\s+)?const\s+[A-Z][A-Za-z0-9_]*\s*[:=]/.test(trimmed) ||
      /^return\s*\(\s*$/.test(trimmed) ||
      /^\{\/\*\s*[A-Za-z0-9][^*/]{2,45}\s*\*\/\}$/.test(trimmed);
    if (isDecl) {
      outline.push(`L${i + 1}: ${trimmed.slice(0, 75)}`);
    }
  }
  return outline;
}

const groqCooldownUntil = new Map<string, number>();

function parseDurationHeaderMs(raw: string | null): number {
  if (!raw) return 0;
  const s = raw.trim().toLowerCase();
  if (!s) return 0;
  let totalMs = 0;
  const minMatch = /(\d+(?:\.\d+)?)m(?!s)/.exec(s);
  const secMatch = /(\d+(?:\.\d+)?)s/.exec(s);
  const msMatch = /(\d+(?:\.\d+)?)ms/.exec(s);
  if (minMatch) totalMs += Number(minMatch[1]) * 60_000;
  if (secMatch) totalMs += Number(secMatch[1]) * 1_000;
  if (msMatch) totalMs += Number(msMatch[1]);
  if (totalMs > 0) return Math.round(totalMs);
  const plain = Number(s);
  return Number.isFinite(plain) && plain > 0 ? Math.round(plain * 1000) : 0;
}

function parseGroqCooldownMs(resp: Response, errBodyText: string): number {
  const retryAfter = parseDurationHeaderMs(resp.headers.get('retry-after'));
  const resetTokens = parseDurationHeaderMs(resp.headers.get('x-ratelimit-reset-tokens'));
  let fromBody = 0;
  const m = /try again in\s+(\d+(?:\.\d+)?)\s*(ms|s|m)/i.exec(errBodyText);
  if (m) {
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > 0) {
      fromBody = m[2].toLowerCase() === 'm' ? n * 60_000 : m[2].toLowerCase() === 'ms' ? n : n * 1000;
    }
  }
  const best = Math.max(retryAfter, resetTokens, Math.round(fromBody));
  return Math.min(30_000, Math.max(3_500, best + 400));
}

export function readOpenRouterApiKeyFromEnv(envDir: string): string {
  const keys = [
    'OPENROUTER_API_KEY',
    'OPEN_ROUTER_API_KEY',
    'OPENROUTER_KEY',
    'OPENROUTER_TOKEN',
    'VITE_OPENROUTER_API_KEY',
  ];
  for (const k of keys) {
    const val = (process.env[k] || '').trim();
    if (val && !val.includes('your_')) return val;
  }
  for (const file of ['.env.local', '.env']) {
    const val = readEnvFileKey(path.resolve(envDir, file), keys);
    if (val) return val;
  }
  return '';
}

const PAID_OPENROUTER_CODING_MODELS = [
  'anthropic/claude-sonnet-4',
  'anthropic/claude-3.7-sonnet',
  'openai/gpt-4.1',
  'qwen/qwen3-coder',
  'deepseek/deepseek-chat-v3-0324',
];

const PAID_OPENROUTER_CHAT_MODELS = [
  'anthropic/claude-sonnet-4',
  'openai/gpt-4.1',
  'deepseek/deepseek-chat-v3-0324',
  'qwen/qwen3-coder',
];

const FREE_OPENROUTER_PRIORITY_MODELS = [
  'qwen/qwen3-coder:free',
  'deepseek/deepseek-chat-v3-0324:free',
  'openai/gpt-oss-120b:free',
  'qwen/qwen3-235b-a22b:free',
  'qwen/qwen3-32b:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'deepseek/deepseek-r1-0528:free',
  'mistralai/mistral-small-3.1-24b-instruct:free',
  'google/gemma-3-27b-it:free',
];

const openRouterCatalogCache = new Map<
  string,
  { models: string[]; isFreeTier: boolean; fetchedAt: number }
>();

export async function resolveBestOpenRouterModels(
  apiKey: string,
  mode: 'coding' | 'chat'
): Promise<{ models: string[]; isFreeTier: boolean }> {
  const cacheKey = `${apiKey.slice(-8)}:${mode}`;
  const cached = openRouterCatalogCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 10 * 60_000) {
    return { models: cached.models, isFreeTier: cached.isFreeTier };
  }

  let isFreeTier = true;
  let liveModels: Array<{ id: string; supportsTools: boolean; isFree: boolean; contextLen: number }> = [];

  try {
    const [keyRes, modelsRes] = await Promise.all([
      fetch('https://openrouter.ai/api/v1/auth/key', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(5000),
      }).catch(() => null),
      fetch('https://openrouter.ai/api/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(7000),
      }).catch(() => null),
    ]);

    if (keyRes && keyRes.ok) {
      const kd = await keyRes.json().catch(() => null);
      const info = kd?.data;
      if (info) {
        const freeFlag = info.is_free_tier === true;
        const limitRem = info.limit_remaining;
        isFreeTier = freeFlag || (typeof limitRem === 'number' && limitRem <= 0.001);
      }
    }

    if (modelsRes && modelsRes.ok) {
      const md = await modelsRes.json().catch(() => null);
      if (Array.isArray(md?.data)) {
        liveModels = md.data.map((m: any) => {
          const id = String(m?.id || '');
          const params: string[] = Array.isArray(m?.supported_parameters) ? m.supported_parameters : [];
          const pPrompt = Number(m?.pricing?.prompt ?? 1);
          const pComp = Number(m?.pricing?.completion ?? 1);
          return {
            id,
            supportsTools: params.includes('tools'),
            isFree: id.endsWith(':free') || (pPrompt === 0 && pComp === 0),
            contextLen: Number(m?.context_length || 0),
          };
        });
      }
    }
  } catch {}

  const liveById = new Map(liveModels.map((m) => [m.id, m]));
  const picked: string[] = [];
  const addIfUnique = (id: string) => {
    if (id && !picked.includes(id)) picked.push(id);
  };

  if (!isFreeTier) {
    const paidList = mode === 'coding' ? PAID_OPENROUTER_CODING_MODELS : PAID_OPENROUTER_CHAT_MODELS;
    for (const id of paidList) {
      if (liveById.size === 0 || liveById.has(id)) addIfUnique(id);
    }
  }

  for (const id of FREE_OPENROUTER_PRIORITY_MODELS) {
    const info = liveById.get(id);
    if (liveById.size === 0) {
      addIfUnique(id);
    } else if (info && (mode === 'chat' || info.supportsTools)) {
      addIfUnique(id);
    }
  }

  // Add additional strong live :free models (especially tool-capable ones for coding)
  if (liveModels.length > 0) {
    const extraFree = liveModels
      .filter(
        (m) =>
          m.isFree &&
          m.id.endsWith(':free') &&
          !picked.includes(m.id) &&
          (mode === 'chat' || m.supportsTools) &&
          !/vision|vl|whisper|embed|guard|audio/i.test(m.id)
      )
      .sort((a, b) => {
        const aCode = /coder|deepseek|qwen|claude|gpt-oss|llama-3\.3|mistral/i.test(a.id) ? 1 : 0;
        const bCode = /coder|deepseek|qwen|claude|gpt-oss|llama-3\.3|mistral/i.test(b.id) ? 1 : 0;
        return bCode - aCode || b.contextLen - a.contextLen;
      })
      .slice(0, 6);
    for (const m of extraFree) addIfUnique(m.id);
  }

  addIfUnique('openrouter/free');

  openRouterCatalogCache.set(cacheKey, { models: picked, isFreeTier, fetchedAt: Date.now() });
  return { models: picked, isFreeTier };
}

// Ranked list of Groq's strongest vibe-coding models (fallback only if OPENROUTER_API_KEY is not set)
const PREFERRED_GROQ_CODING_MODELS = [
  'moonshotai/kimi-k2-instruct-0905',
  'moonshotai/kimi-k2-instruct',
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'qwen/qwen3-32b',
  'llama-3.3-70b-versatile',
];

let cachedCodingModels: { keyHash: string; models: string[]; fetchedAt: number } | null = null;

async function resolveBestGroqCodingModels(groqKey: string): Promise<string[]> {
  const keySig = groqKey.slice(-8);
  if (cachedCodingModels && cachedCodingModels.keyHash === keySig && Date.now() - cachedCodingModels.fetchedAt < 10 * 60_000) {
    return cachedCodingModels.models;
  }
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${groqKey}` },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const json = await res.json();
      const liveIds = new Set<string>(
        Array.isArray(json?.data) ? json.data.map((m: any) => String(m?.id || '')) : []
      );
      const picked = PREFERRED_GROQ_CODING_MODELS.filter((id) => liveIds.has(id));
      if (picked.length > 0) {
        cachedCodingModels = { keyHash: keySig, models: picked, fetchedAt: Date.now() };
        return picked;
      }
    }
  } catch {}
  return ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b'];
}

// Pre-commit syntax validator using esbuild + JSON.parse so broken JSX/TS/JS/JSON never gets pushed to GitHub
async function validateCodeSyntax(filePath: string, content: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.json') {
    try {
      JSON.parse(content);
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: `Invalid JSON in ${filePath}: ${err?.message || 'parse error'}` };
    }
  }
  const loaderMap: Record<string, esbuild.Loader> = {
    '.tsx': 'tsx',
    '.ts': 'ts',
    '.jsx': 'jsx',
    '.js': 'js',
    '.mjs': 'js',
    '.cjs': 'js',
    '.css': 'css',
  };
  const loader = loaderMap[ext];
  if (!loader) return { ok: true };

  try {
    await esbuild.transform(content, {
      loader,
      sourcefile: filePath,
      jsx: 'preserve',
    });
    return { ok: true };
  } catch (err: any) {
    const first = Array.isArray(err?.errors) && err.errors.length > 0 ? err.errors[0] : null;
    if (first?.location) {
      const loc = first.location;
      return {
        ok: false,
        error: `Syntax error in ${filePath} at line ${loc.line}:${loc.column}: ${first.text}${loc.lineText ? ` | Line: ${String(loc.lineText).trim()}` : ''}`,
      };
    }
    return {
      ok: false,
      error: `Syntax error in ${filePath}: ${String(err?.message || 'parse failed').slice(0, 260)}`,
    };
  }
}

const GITHUB_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'List repo directory contents.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string' }, branch: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_files',
      description: 'Find file paths by keyword.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string' }, branch: { type: 'string' } },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_code',
      description: 'Grep lines inside a file (pass path) or repo-wide.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Term or term1|term2' },
          path: { type: 'string' },
          branch: { type: 'string' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read file lines (pass start_line/end_line for large files).',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          start_line: { type: 'number' },
          end_line: { type: 'number' },
          branch: { type: 'string' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'patch_file',
      description: 'Replace snippet in file & push directly to branch.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          find: { type: 'string' },
          replace: { type: 'string' },
          message: { type: 'string' },
          branch: { type: 'string' },
        },
        required: ['path', 'find', 'replace', 'message'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Create or overwrite file & push directly to branch.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          content: { type: 'string' },
          message: { type: 'string' },
          branch: { type: 'string' },
        },
        required: ['path', 'content', 'message'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_file',
      description: 'Delete a file & push directly to branch.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          message: { type: 'string' },
          branch: { type: 'string' },
        },
        required: ['path', 'message'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'manage_repo',
      description: 'List/create/update/delete GitHub repos.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list_repos', 'create_repo', 'update_repo', 'delete_repo'] },
          name: { type: 'string' },
          description: { type: 'string' },
          private: { type: 'boolean' },
          homepage: { type: 'string' },
          default_branch: { type: 'string' },
          topics: { type: 'array', items: { type: 'string' } },
        },
        required: ['action'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'manage_branches',
      description: 'List/create/delete branches or list commits.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'create', 'delete', 'list_commits'] },
          branch: { type: 'string' },
          from_branch: { type: 'string' },
        },
        required: ['action'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'manage_issues',
      description: 'List/create/update/comment on issues.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'create', 'update', 'comment'] },
          issue_number: { type: 'number' },
          title: { type: 'string' },
          body: { type: 'string' },
          state: { type: 'string', enum: ['open', 'closed'] },
          labels: { type: 'array', items: { type: 'string' } },
        },
        required: ['action'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'github_api',
      description: 'Call any GitHub REST API endpoint (releases, workflows, Pages, settings, etc.).',
      parameters: {
        type: 'object',
        properties: {
          method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] },
          endpoint: { type: 'string' },
          body: { type: 'object' },
          summary: { type: 'string' },
        },
        required: ['method', 'endpoint'],
      },
    },
  },
];

// Trim older tool outputs aggressively so Groq stays well under per-minute TPM limits
function compactAgentMessages(messages: any[], maxToolChars: number, keepRecentTools: number): any[] {
  const toolIndices: number[] = [];
  for (let i = 0; i < messages.length; i++) {
    if (messages[i]?.role === 'tool') toolIndices.push(i);
  }
  const keepSet = new Set(toolIndices.slice(-keepRecentTools));

  return messages.map((m, idx) => {
    if (m?.role === 'tool' && typeof m.content === 'string') {
      if (!keepSet.has(idx) && m.content.length > 260) {
        return { ...m, content: `${m.content.slice(0, 220)}...[trimmed]` };
      }
      if (m.content.length > maxToolChars) {
        return { ...m, content: `${m.content.slice(0, maxToolChars)}...[truncated]` };
      }
    }
    if (m?.role === 'assistant' && Array.isArray(m.tool_calls)) {
      const compactCalls = m.tool_calls.map((tc: any) => {
        if (
          (tc?.function?.name === 'edit_file' || tc?.function?.name === 'patch_file') &&
          typeof tc.function.arguments === 'string' &&
          tc.function.arguments.length > 900
        ) {
          return {
            ...tc,
            function: {
              ...tc.function,
              arguments: JSON.stringify({ note: 'change already pushed' }),
            },
          };
        }
        return tc;
      });
      return { ...m, tool_calls: compactCalls };
    }
    return m;
  });
}

export function registerGitHubAssistantRoutes(
  app: express.Express,
  options: RegisterGitHubAssistantOptions
): void {
  // Check server-side GitHub connection status & automatically list accessible repos (never exposes token)
  app.get('/api/assistant/github/status', async (_req, res) => {
    const token = readGitHubToken(options.envDir);
    const hasOpenRouter = Boolean(options.readOpenRouterApiKey());
    const hasAi = hasOpenRouter || Boolean(options.readGroqApiKey());
    if (!token) {
      return res.json({
        success: true,
        configured: false,
        aiConfigured: hasAi,
        aiProvider: hasOpenRouter ? 'openrouter' : 'groq',
        repos: [],
      });
    }

    try {
      const [userRes, reposRes] = await Promise.all([
        ghFetch(token, '/user'),
        ghFetch(token, '/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member'),
      ]);

      if (!userRes.ok) {
        return res.json({
          success: true,
          configured: false,
          aiConfigured: hasAi,
          aiProvider: hasOpenRouter ? 'openrouter' : 'groq',
          error: 'The server GitHub token could not be verified.',
          repos: [],
        });
      }

      const rawScopes = userRes.headers.get('x-oauth-scopes') || '';
      const scopes = rawScopes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const tokenType = token.startsWith('github_pat_') ? 'fine-grained' : 'classic';

      const user = await userRes.json();
      const rawRepos = reposRes.ok ? await reposRes.json() : [];
      const repos = Array.isArray(rawRepos)
        ? rawRepos.map((r: any) => ({
            id: Number(r.id),
            fullName: String(r.full_name || ''),
            owner: String(r.owner?.login || ''),
            name: String(r.name || ''),
            defaultBranch: String(r.default_branch || 'main'),
            private: Boolean(r.private),
            updatedAt: String(r.updated_at || ''),
            description: typeof r.description === 'string' ? r.description : '',
            canPush: r.permissions?.push !== false,
          }))
        : [];

      return res.json({
        success: true,
        configured: true,
        aiConfigured: hasAi,
        aiProvider: hasOpenRouter ? 'openrouter' : 'groq',
        tokenType,
        scopes,
        user: {
          login: String(user.login || ''),
          name: typeof user.name === 'string' ? user.name : undefined,
          avatarUrl: typeof user.avatar_url === 'string' ? user.avatar_url : undefined,
        },
        repos,
      });
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        configured: false,
        error: err?.message || 'Failed to reach GitHub.',
      });
    }
  });

  // Browse directory listing directly for repo preview
  app.get('/api/assistant/github/files', async (req, res) => {
    const token = readGitHubToken(options.envDir);
    if (!token) {
      return res.status(503).json({ success: false, error: 'GitHub token is not configured on the server.' });
    }
    const owner = req.query.owner;
    const repo = req.query.repo;
    const branch = sanitizeBranch(req.query.branch);
    const repoPath = sanitizeRepoPath(req.query.path);
    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo) || repoPath === null) {
      return res.status(400).json({ success: false, error: 'Invalid repository or path.' });
    }

    try {
      const encoded = encodePathSegments(repoPath);
      const r = await ghFetch(
        token,
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents${encoded ? `/${encoded}` : ''}?ref=${encodeURIComponent(branch)}`
      );
      if (!r.ok) {
        return res.status(r.status).json({ success: false, error: `GitHub returned HTTP ${r.status}` });
      }
      const data = await r.json();
      if (!Array.isArray(data)) {
        return res.json({ success: true, type: 'file', path: repoPath, name: data?.name || repoPath });
      }
      const items = data
        .map((item: any) => ({
          name: String(item.name || ''),
          path: String(item.path || ''),
          type: item.type === 'dir' ? 'dir' : 'file',
          size: Number(item.size || 0),
        }))
        .sort((a: any, b: any) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
      return res.json({ success: true, type: 'dir', path: repoPath, items });
    } catch (err: any) {
      return res.status(502).json({ success: false, error: err?.message || 'GitHub request failed' });
    }
  });

  // AI Tool-Calling Agent with full GitHub access + live NDJSON streaming preview
  app.post('/api/assistant/github/agent', express.json({ limit: '4mb' }), async (req, res) => {
    const token = readGitHubToken(options.envDir);
    if (!token) {
      return res.status(503).json({
        success: false,
        error: 'GitHub token is not configured on the server yet. Add GITHUB_TOKEN in Settings → Secrets.',
      });
    }
    const openRouterKey = options.readOpenRouterApiKey();
    const groqKey = options.readGroqApiKey();
    const useOpenRouter = Boolean(openRouterKey);
    if (!openRouterKey && !groqKey) {
      return res.status(503).json({
        success: false,
        error: 'OpenRouter API key is not configured on the server yet. Add OPENROUTER_API_KEY in Settings → Secrets.',
      });
    }

    const body = req.body || {};
    const owner = body.owner;
    const repo = body.repo;
    const defaultBranch = sanitizeBranch(body.branch, 'main');
    const prompt = typeof body.message === 'string' ? body.message.trim().slice(0, 4000) : '';
    const wantsStream = body.stream === true;

    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
      return res.status(400).json({ success: false, error: 'Select a valid repository first.' });
    }
    if (!prompt) {
      return res.status(400).json({ success: false, error: 'Message is required.' });
    }

    if (wantsStream) {
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
    }

    const emitEvent = (evt: Record<string, unknown>) => {
      if (!wantsStream || res.writableEnded) return;
      try {
        res.write(`${JSON.stringify(evt)}\n`);
      } catch {}
    };

    const baseRepoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const toolLogs: GitHubToolLog[] = [];
    let reposChanged = false;

    const pushLog = (log: GitHubToolLog) => {
      const idx = toolLogs.findIndex((t) => t.id === log.id);
      if (idx >= 0) toolLogs[idx] = log;
      else toolLogs.push(log);
      emitEvent({ type: 'tool', log });
    };

    const formatGitHubError = async (
      resp: Response,
      actionLabel: string,
      targetLabel: string,
      branchName: string
    ): Promise<string> => {
      const raw = await resp.text().catch(() => '');
      let ghMsg = '';
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.message) ghMsg = String(parsed.message);
      } catch {
        ghMsg = raw.slice(0, 180);
      }
      if (resp.status === 403) {
        return `GitHub denied permission (HTTP 403) while trying to ${actionLabel} ${targetLabel}. Make sure your classic token has the required scope (e.g., repo / delete_repo / workflow). ${ghMsg}`.trim();
      }
      if (resp.status === 404) {
        return `GitHub returned HTTP 404 for ${targetLabel} on branch '${branchName}'. Confirm the path/branch exists and your token can access ${owner}/${repo}. ${ghMsg}`.trim();
      }
      if (resp.status === 409) {
        return `Conflict (HTTP 409) on ${targetLabel}. Re-read the file and try again. ${ghMsg}`.trim();
      }
      return `Failed to ${actionLabel} ${targetLabel} (HTTP ${resp.status}): ${ghMsg}`.trim();
    };

    const executeTool = async (name: string, args: any): Promise<string> => {
      const logId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const toolName = (GITHUB_TOOLS.some((t) => t.function.name === name) ? name : 'github_api') as GitHubToolName;
      const activeBranch = sanitizeBranch(args?.branch, defaultBranch);

      try {
        if (name === 'list_files') {
          const p = sanitizeRepoPath(args?.path);
          if (p === null) {
            pushLog({ id: logId, tool: 'list_files', status: 'error', summary: 'Invalid directory path' });
            return JSON.stringify({ error: 'Invalid directory path' });
          }
          pushLog({
            id: logId,
            tool: 'list_files',
            path: p || '/',
            status: 'running',
            summary: `Listing ${p || '/'} on ${activeBranch}...`,
            branch: activeBranch,
          });
          const enc = encodePathSegments(p);
          const r = await ghFetch(token, `${baseRepoPath}/contents${enc ? `/${enc}` : ''}?ref=${encodeURIComponent(activeBranch)}`);
          if (!r.ok) {
            const msg = await formatGitHubError(r, 'list', p || '/', activeBranch);
            pushLog({ id: logId, tool: 'list_files', path: p || '/', status: 'error', summary: msg, branch: activeBranch });
            return JSON.stringify({ error: msg });
          }
          const data = await r.json();
          const list = Array.isArray(data)
            ? data.slice(0, 60).map((d: any) => ({ name: d.name, path: d.path, type: d.type }))
            : [{ name: data.name, path: data.path, type: data.type }];
          pushLog({
            id: logId,
            tool: 'list_files',
            path: p || '/',
            status: 'ok',
            summary: `Listed ${list.length} item${list.length === 1 ? '' : 's'} in ${p || '/'}`,
            branch: activeBranch,
            previewTitle: `${p || '/'} (${list.length} items)`,
            previewLines: list.slice(0, 14).map((item) => ({
              type: 'info' as const,
              text: `${item.type === 'dir' ? '📁' : '📄'} ${item.path}`,
            })),
          });
          return JSON.stringify({ path: p || '/', branch: activeBranch, items: list });
        }

        if (name === 'search_files') {
          const q = typeof args?.query === 'string' ? args.query.trim() : '';
          if (!q) return JSON.stringify({ error: 'Query is required' });
          pushLog({
            id: logId,
            tool: 'search_files',
            path: q,
            status: 'running',
            summary: `Searching files matching "${q}"...`,
            branch: activeBranch,
          });
          const r = await ghFetch(token, `${baseRepoPath}/git/trees/${encodeURIComponent(activeBranch)}?recursive=1`);
          if (!r.ok) {
            const msg = await formatGitHubError(r, 'search', q, activeBranch);
            pushLog({ id: logId, tool: 'search_files', path: q, status: 'error', summary: msg, branch: activeBranch });
            return JSON.stringify({ error: msg });
          }
          const data = await r.json();
          const tree: any[] = Array.isArray(data?.tree) ? data.tree : [];
          const matches = rankRepoTreePaths(tree, q, 30).map(({ path: p, type }) => ({ path: p, type }));
          pushLog({
            id: logId,
            tool: 'search_files',
            path: q,
            status: 'ok',
            summary: `Found ${matches.length} match${matches.length === 1 ? '' : 'es'} for "${q}"`,
            branch: activeBranch,
            previewTitle: `Best matches for "${q}"`,
            previewLines: matches.slice(0, 12).map((m) => ({
              type: 'info' as const,
              text: `${m.type === 'dir' ? '📁' : '📄'} ${m.path}`,
            })),
          });
          return JSON.stringify({ query: q, matches });
        }

        if (name === 'search_code') {
          const qRaw = typeof args?.query === 'string' ? args.query.trim() : '';
          const targetPath = sanitizeRepoPath(args?.path);
          if (!qRaw) return JSON.stringify({ error: 'Query is required' });

          if (targetPath) {
            pushLog({
              id: logId,
              tool: 'search_code',
              path: targetPath,
              status: 'running',
              summary: `Searching "${qRaw}" inside ${targetPath}...`,
              branch: activeBranch,
            });
            const r = await ghFetch(
              token,
              `${baseRepoPath}/contents/${encodePathSegments(targetPath)}?ref=${encodeURIComponent(activeBranch)}`
            );
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'search inside', targetPath, activeBranch);
              pushLog({ id: logId, tool: 'search_code', path: targetPath, status: 'error', summary: msg, branch: activeBranch });
              return JSON.stringify({ error: msg });
            }
            const data = await r.json();
            if (data?.type !== 'file') {
              return JSON.stringify({ error: `${targetPath} is not a file` });
            }
            let decoded = '';
            if (typeof data?.content === 'string' && data.content.length > 0) {
              decoded = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
            } else if (typeof data?.sha === 'string') {
              const blobRes = await ghFetch(token, `${baseRepoPath}/git/blobs/${encodeURIComponent(data.sha)}`);
              if (blobRes.ok) {
                const blobData = await blobRes.json();
                if (typeof blobData?.content === 'string') {
                  decoded = Buffer.from(blobData.content.replace(/\n/g, ''), 'base64').toString('utf8');
                }
              }
            }
            const lines = decoded.split('\n');
            const terms = qRaw
              .split('|')
              .map((t: string) => t.trim().toLowerCase())
              .filter(Boolean);
            const hits: Array<{ line: number; text: string }> = [];
            for (let i = 0; i < lines.length && hits.length < 16; i++) {
              const lower = lines[i].toLowerCase();
              if (terms.some((t: string) => lower.includes(t))) {
                hits.push({ line: i + 1, text: lines[i].trim().slice(0, 100) });
              }
            }
            pushLog({
              id: logId,
              tool: 'search_code',
              path: targetPath,
              status: 'ok',
              summary: `Found ${hits.length} match${hits.length === 1 ? '' : 'es'} in ${targetPath}`,
              branch: activeBranch,
              previewTitle: `Matches in ${targetPath} (${lines.length} lines)`,
              previewLines:
                hits.length > 0
                  ? hits.slice(0, 14).map((h) => ({ type: 'context' as const, text: `L${h.line}: ${h.text}` }))
                  : [{ type: 'info', text: `No lines matched "${qRaw}"` }],
            });
            return JSON.stringify({
              path: targetPath,
              totalLines: lines.length,
              matches: hits,
              hint:
                hits.length > 0
                  ? 'Call read_file with start_line/end_line around the matching line numbers, then call patch_file.'
                  : 'Try broader or single-word terms with search_code, or check the file outline from read_file.',
            });
          }

          // Repo-wide code search via GitHub Code Search API
          pushLog({
            id: logId,
            tool: 'search_code',
            path: qRaw,
            status: 'running',
            summary: `Searching code for "${qRaw}" across ${owner}/${repo}...`,
          });
          const searchQ = `${qRaw.slice(0, 120)} repo:${owner}/${repo}`;
          const r = await ghFetch(token, `/search/code?q=${encodeURIComponent(searchQ)}&per_page=15`);
          if (!r.ok) {
            const msg = await formatGitHubError(r, 'search code for', qRaw, activeBranch);
            pushLog({ id: logId, tool: 'search_code', path: qRaw, status: 'error', summary: msg });
            return JSON.stringify({ error: msg });
          }
          const data = await r.json();
          const items = Array.isArray(data?.items)
            ? data.items.map((it: any) => ({ path: String(it.path || ''), name: String(it.name || '') }))
            : [];
          pushLog({
            id: logId,
            tool: 'search_code',
            path: qRaw,
            status: 'ok',
            summary: `Found ${items.length} file${items.length === 1 ? '' : 's'} containing "${qRaw}"`,
            previewTitle: `Code search: "${qRaw}"`,
            previewLines: items.slice(0, 12).map((it: any) => ({ type: 'info' as const, text: `📄 ${it.path}` })),
          });
          return JSON.stringify({ query: qRaw, files: items });
        }

        if (name === 'read_file') {
          const p = sanitizeRepoPath(args?.path);
          if (!p) {
            pushLog({ id: logId, tool: 'read_file', status: 'error', summary: 'Invalid file path' });
            return JSON.stringify({ error: 'Invalid file path' });
          }
          pushLog({
            id: logId,
            tool: 'read_file',
            path: p,
            status: 'running',
            summary: `Reading ${p} on ${activeBranch}...`,
            branch: activeBranch,
          });
          const r = await ghFetch(token, `${baseRepoPath}/contents/${encodePathSegments(p)}?ref=${encodeURIComponent(activeBranch)}`);
          if (!r.ok) {
            const msg = await formatGitHubError(r, 'read', p, activeBranch);
            pushLog({ id: logId, tool: 'read_file', path: p, status: 'error', summary: msg, branch: activeBranch });
            return JSON.stringify({ error: msg });
          }
          const data = await r.json();
          if (data?.type !== 'file') {
            return JSON.stringify({ error: `${p} is not a file` });
          }
          let decoded = '';
          if (typeof data?.content === 'string' && data.content.length > 0) {
            decoded = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
          } else if (typeof data?.sha === 'string') {
            const blobRes = await ghFetch(token, `${baseRepoPath}/git/blobs/${encodeURIComponent(data.sha)}`);
            if (blobRes.ok) {
              const blobData = await blobRes.json();
              if (typeof blobData?.content === 'string') {
                decoded = Buffer.from(blobData.content.replace(/\n/g, ''), 'base64').toString('utf8');
              }
            }
          }
          const lines = decoded.split('\n');
          const startLine = Number.isFinite(Number(args?.start_line)) ? Math.max(1, Math.floor(Number(args.start_line))) : 1;
          const endLine = Number.isFinite(Number(args?.end_line)) ? Math.min(lines.length, Math.floor(Number(args.end_line))) : lines.length;
          const sliced = lines.slice(startLine - 1, endLine).join('\n');
          const maxChars = 4600;
          const truncated = sliced.length > maxChars;
          const outContent = truncated ? sliced.slice(0, maxChars) : sliced;
          const outline = truncated ? buildCodeOutline(lines) : undefined;
          pushLog({
            id: logId,
            tool: 'read_file',
            path: p,
            status: 'ok',
            summary: `Read ${p} (lines ${startLine}–${endLine} of ${lines.length}${truncated ? ', sliced' : ''})`,
            branch: activeBranch,
            previewTitle: `${p} (lines ${startLine}–${endLine})`,
            previewLines: buildFilePreview(outContent, 'context', 12),
          });
          return JSON.stringify({
            path: p,
            totalLines: lines.length,
            startLine,
            endLine,
            truncated,
            ...(outline && outline.length > 0 ? { outline } : {}),
            hint: truncated
              ? 'File is large. Use search_code(path, query) or the outline line numbers above, then read_file(path, start_line, end_line) on the exact section, then patch_file.'
              : 'Now call patch_file (or edit_file) to apply and commit the edit.',
            content: outContent,
          });
        }

        if (name === 'patch_file') {
          const p = sanitizeRepoPath(args?.path);
          const findStr = typeof args?.find === 'string' ? args.find : null;
          const replaceStr = typeof args?.replace === 'string' ? args.replace : null;
          const commitMsg =
            typeof args?.message === 'string' && args.message.trim()
              ? args.message.trim().slice(0, 200)
              : `Update ${p || 'file'}`;
          if (!p || !findStr || replaceStr === null) {
            pushLog({ id: logId, tool: 'patch_file', path: p || undefined, status: 'error', summary: 'Invalid patch arguments' });
            return JSON.stringify({ error: 'Valid path, non-empty find string, and replace string are required' });
          }

          const liveDiff = buildPatchPreview(findStr, replaceStr);
          pushLog({
            id: logId,
            tool: 'patch_file',
            path: p,
            status: 'running',
            summary: `Patching ${p} on ${activeBranch}...`,
            branch: activeBranch,
            previewTitle: `Editing ${p}`,
            previewLines: liveDiff,
          });

          const headCheck = await ghFetch(
            token,
            `${baseRepoPath}/contents/${encodePathSegments(p)}?ref=${encodeURIComponent(activeBranch)}`
          );
          if (!headCheck.ok) {
            const msg = await formatGitHubError(headCheck, 'read', p, activeBranch);
            pushLog({ id: logId, tool: 'patch_file', path: p, status: 'error', summary: msg, branch: activeBranch });
            return JSON.stringify({ error: msg });
          }
          const headData = await headCheck.json();
          if (headData?.type !== 'file') {
            return JSON.stringify({ error: `${p} is not a text file` });
          }
          let rawOriginal = '';
          if (typeof headData?.content === 'string' && headData.content.length > 0) {
            rawOriginal = Buffer.from(headData.content.replace(/\n/g, ''), 'base64').toString('utf8');
          } else if (typeof headData?.sha === 'string') {
            const blobRes = await ghFetch(token, `${baseRepoPath}/git/blobs/${encodeURIComponent(headData.sha)}`);
            if (blobRes.ok) {
              const blobData = await blobRes.json();
              if (typeof blobData?.content === 'string') {
                rawOriginal = Buffer.from(blobData.content.replace(/\n/g, ''), 'base64').toString('utf8');
              }
            }
          }

          const hasCrlf = rawOriginal.includes('\r\n');
          const normOriginal = rawOriginal.replace(/\r\n/g, '\n');
          const normFind = findStr.replace(/\r\n/g, '\n');
          const normReplace = replaceStr.replace(/\r\n/g, '\n');

          let updatedNorm: string | null = null;
          if (normOriginal.includes(normFind)) {
            updatedNorm = normOriginal.replace(normFind, normReplace);
          } else {
            const origLines = normOriginal.split('\n');
            const findLines = normFind.split('\n').map((l: string) => l.trim());
            while (findLines.length > 0 && findLines[findLines.length - 1] === '') findLines.pop();
            if (findLines.length > 0) {
              for (let i = 0; i <= origLines.length - findLines.length; i++) {
                let matched = true;
                for (let j = 0; j < findLines.length; j++) {
                  if (origLines[i + j].trim() !== findLines[j]) {
                    matched = false;
                    break;
                  }
                }
                if (matched) {
                  origLines.splice(i, findLines.length, ...normReplace.split('\n'));
                  updatedNorm = origLines.join('\n');
                  break;
                }
              }
            }
          }

          if (updatedNorm === null) {
            pushLog({
              id: logId,
              tool: 'patch_file',
              path: p,
              status: 'error',
              summary: `Snippet not found in ${p} — retrying`,
              branch: activeBranch,
            });
            return JSON.stringify({
              error: `Could not find that exact snippet in ${p}. Call read_file to inspect exact lines first, or use edit_file if it is a small file.`,
            });
          }

          const finalContent = hasCrlf ? updatedNorm.replace(/\n/g, '\r\n') : updatedNorm;

          const syntaxCheck = await validateCodeSyntax(p, finalContent);
          if (!syntaxCheck.ok) {
            pushLog({
              id: logId,
              tool: 'patch_file',
              path: p,
              status: 'error',
              summary: `Blocked broken syntax in ${p} — auto-fixing before push`,
              branch: activeBranch,
              previewTitle: 'Syntax check caught an error (not pushed)',
              previewLines: [{ type: 'remove', text: syntaxCheck.error }],
            });
            return JSON.stringify({
              error: `PUSH BLOCKED — ${syntaxCheck.error}. Read the surrounding lines carefully, make sure all JSX tags and braces match cleanly, and call patch_file again.`,
            });
          }

          const putRes = await ghFetch(token, `${baseRepoPath}/contents/${encodePathSegments(p)}`, {
            method: 'PUT',
            body: JSON.stringify({
              message: commitMsg,
              content: Buffer.from(finalContent, 'utf8').toString('base64'),
              branch: activeBranch,
              sha: headData.sha,
            }),
          });
          if (!putRes.ok) {
            const msg = await formatGitHubError(putRes, 'update', p, activeBranch);
            pushLog({ id: logId, tool: 'patch_file', path: p, status: 'error', summary: msg, branch: activeBranch });
            return JSON.stringify({ error: msg });
          }
          const putData = await putRes.json();
          const commitSha = typeof putData?.commit?.sha === 'string' ? putData.commit.sha.slice(0, 7) : undefined;
          const commitUrl = sanitizeGitHubUrl(putData?.commit?.html_url);
          pushLog({
            id: logId,
            tool: 'patch_file',
            path: p,
            status: 'ok',
            summary: `Edited ${p} → pushed to ${activeBranch}`,
            branch: activeBranch,
            commitSha,
            commitUrl,
            previewTitle: `Diff committed to ${p}`,
            previewLines: buildCompactDiff(normOriginal, updatedNorm),
          });
          return JSON.stringify({ success: true, action: 'patched', path: p, branch: activeBranch, commitSha, commitUrl });
        }

        if (name === 'edit_file') {
          const p = sanitizeRepoPath(args?.path);
          const content = typeof args?.content === 'string' ? args.content : null;
          const commitMsg =
            typeof args?.message === 'string' && args.message.trim()
              ? args.message.trim().slice(0, 200)
              : `Update ${p || 'file'}`;
          if (!p || content === null) {
            pushLog({ id: logId, tool: 'edit_file', path: p || undefined, status: 'error', summary: 'Invalid path or missing content' });
            return JSON.stringify({ error: 'Valid path and content string are required.' });
          }

          pushLog({
            id: logId,
            tool: 'edit_file',
            path: p,
            status: 'running',
            summary: `Writing ${p} to ${activeBranch}...`,
            branch: activeBranch,
            previewTitle: `Writing ${p}`,
            previewLines: buildFilePreview(content, 'add', 16),
          });

          let existingSha: string | undefined;
          let existingContent: string | null = null;
          const headCheck = await ghFetch(
            token,
            `${baseRepoPath}/contents/${encodePathSegments(p)}?ref=${encodeURIComponent(activeBranch)}`
          );
          if (headCheck.ok) {
            const headData = await headCheck.json();
            if (typeof headData?.sha === 'string') existingSha = headData.sha;
            if (typeof headData?.content === 'string' && headData.content.length > 0) {
              existingContent = Buffer.from(headData.content.replace(/\n/g, ''), 'base64').toString('utf8');
            }
          }

          const syntaxCheck = await validateCodeSyntax(p, content);
          if (!syntaxCheck.ok) {
            pushLog({
              id: logId,
              tool: 'edit_file',
              path: p,
              status: 'error',
              summary: `Blocked broken syntax in ${p} — auto-fixing before push`,
              branch: activeBranch,
              previewTitle: 'Syntax check caught an error (not pushed)',
              previewLines: [{ type: 'remove', text: syntaxCheck.error }],
            });
            return JSON.stringify({
              error: `PUSH BLOCKED — ${syntaxCheck.error}. Fix the syntax error and call edit_file again.`,
            });
          }

          const putRes = await ghFetch(token, `${baseRepoPath}/contents/${encodePathSegments(p)}`, {
            method: 'PUT',
            body: JSON.stringify({
              message: commitMsg,
              content: Buffer.from(content, 'utf8').toString('base64'),
              branch: activeBranch,
              ...(existingSha ? { sha: existingSha } : {}),
            }),
          });

          if (!putRes.ok) {
            const msg = await formatGitHubError(putRes, existingSha ? 'update' : 'create', p, activeBranch);
            pushLog({ id: logId, tool: 'edit_file', path: p, status: 'error', summary: msg, branch: activeBranch });
            return JSON.stringify({ error: msg });
          }

          const putData = await putRes.json();
          const commitSha = typeof putData?.commit?.sha === 'string' ? putData.commit.sha.slice(0, 7) : undefined;
          const commitUrl = sanitizeGitHubUrl(putData?.commit?.html_url);
          pushLog({
            id: logId,
            tool: 'edit_file',
            path: p,
            status: 'ok',
            summary: `${existingSha ? 'Updated' : 'Created'} ${p} → pushed to ${activeBranch}`,
            branch: activeBranch,
            commitSha,
            commitUrl,
            previewTitle: existingSha ? `Diff committed to ${p}` : `Created ${p}`,
            previewLines:
              existingContent !== null
                ? buildCompactDiff(existingContent, content)
                : buildFilePreview(content, 'add', 18),
          });
          return JSON.stringify({
            success: true,
            action: existingSha ? 'updated' : 'created',
            path: p,
            branch: activeBranch,
            commitSha,
            commitUrl,
          });
        }

        if (name === 'delete_file') {
          const p = sanitizeRepoPath(args?.path);
          const commitMsg =
            typeof args?.message === 'string' && args.message.trim()
              ? args.message.trim().slice(0, 200)
              : `Delete ${p || 'file'}`;
          if (!p) {
            pushLog({ id: logId, tool: 'delete_file', status: 'error', summary: 'Invalid file path' });
            return JSON.stringify({ error: 'Valid file path is required' });
          }

          pushLog({
            id: logId,
            tool: 'delete_file',
            path: p,
            status: 'running',
            summary: `Deleting ${p} from ${activeBranch}...`,
            branch: activeBranch,
          });

          const headCheck = await ghFetch(
            token,
            `${baseRepoPath}/contents/${encodePathSegments(p)}?ref=${encodeURIComponent(activeBranch)}`
          );
          if (!headCheck.ok) {
            const msg = await formatGitHubError(headCheck, 'find', p, activeBranch);
            pushLog({ id: logId, tool: 'delete_file', path: p, status: 'error', summary: msg, branch: activeBranch });
            return JSON.stringify({ error: msg });
          }
          const headData = await headCheck.json();
          if (Array.isArray(headData)) {
            pushLog({ id: logId, tool: 'delete_file', path: p, status: 'error', summary: `${p} is a folder, not a file` });
            return JSON.stringify({ error: `${p} is a directory. Specify individual file paths to delete.` });
          }
          const delRes = await ghFetch(token, `${baseRepoPath}/contents/${encodePathSegments(p)}`, {
            method: 'DELETE',
            body: JSON.stringify({
              message: commitMsg,
              sha: headData.sha,
              branch: activeBranch,
            }),
          });
          if (!delRes.ok) {
            const msg = await formatGitHubError(delRes, 'delete', p, activeBranch);
            pushLog({ id: logId, tool: 'delete_file', path: p, status: 'error', summary: msg, branch: activeBranch });
            return JSON.stringify({ error: msg });
          }
          const delData = await delRes.json();
          const commitSha = typeof delData?.commit?.sha === 'string' ? delData.commit.sha.slice(0, 7) : undefined;
          const commitUrl = sanitizeGitHubUrl(delData?.commit?.html_url);
          pushLog({
            id: logId,
            tool: 'delete_file',
            path: p,
            status: 'ok',
            summary: `Deleted ${p} → pushed to ${activeBranch}`,
            branch: activeBranch,
            commitSha,
            commitUrl,
            previewTitle: `Removed ${p}`,
            previewLines: [{ type: 'remove', text: `Deleted file: ${p}` }],
          });
          return JSON.stringify({ success: true, path: p, branch: activeBranch, commitSha, commitUrl });
        }

        if (name === 'manage_repo') {
          const action = String(args?.action || '');
          if (action === 'list_repos') {
            pushLog({ id: logId, tool: 'manage_repo', status: 'running', summary: 'Listing GitHub repositories...' });
            const r = await ghFetch(token, '/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator,organization_member');
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'list', 'repositories', activeBranch);
              pushLog({ id: logId, tool: 'manage_repo', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            const list = await r.json();
            const repos = Array.isArray(list)
              ? list.map((x: any) => ({
                  full_name: x.full_name,
                  private: Boolean(x.private),
                  default_branch: x.default_branch,
                  description: x.description || '',
                }))
              : [];
            pushLog({
              id: logId,
              tool: 'manage_repo',
              status: 'ok',
              summary: `Loaded ${repos.length} repositories`,
              previewTitle: 'Repositories',
              previewLines: repos.slice(0, 12).map((x) => ({
                type: 'info' as const,
                text: `${x.full_name} (${x.private ? 'private' : 'public'} · ${x.default_branch})`,
              })),
            });
            return JSON.stringify({ repos });
          }

          if (action === 'create_repo') {
            const newName = typeof args?.name === 'string' ? args.name.trim() : '';
            if (!isValidRepoSegment(newName)) {
              pushLog({ id: logId, tool: 'manage_repo', status: 'error', summary: 'Invalid repository name' });
              return JSON.stringify({ error: 'Valid repository name is required.' });
            }
            pushLog({ id: logId, tool: 'manage_repo', status: 'running', summary: `Creating repository ${newName}...` });
            const r = await ghFetch(token, '/user/repos', {
              method: 'POST',
              body: JSON.stringify({
                name: newName,
                description: typeof args?.description === 'string' ? args.description.slice(0, 350) : undefined,
                private: Boolean(args?.private),
                auto_init: true,
              }),
            });
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'create', newName, 'main');
              pushLog({ id: logId, tool: 'manage_repo', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            const created = await r.json();
            reposChanged = true;
            const url = sanitizeGitHubUrl(created?.html_url);
            pushLog({
              id: logId,
              tool: 'manage_repo',
              status: 'ok',
              summary: `Created repository ${created.full_name}`,
              commitUrl: url,
              commitSha: 'open repo',
            });
            return JSON.stringify({ success: true, full_name: created.full_name, default_branch: created.default_branch, html_url: url });
          }

          if (action === 'update_repo') {
            const targetRepo = isValidRepoSegment(args?.name) ? args.name : repo;
            pushLog({ id: logId, tool: 'manage_repo', status: 'running', summary: `Updating settings for ${owner}/${targetRepo}...` });
            const patchBody: Record<string, unknown> = {};
            if (typeof args?.description === 'string') patchBody.description = args.description.slice(0, 350);
            if (typeof args?.homepage === 'string') patchBody.homepage = args.homepage.slice(0, 300);
            if (typeof args?.private === 'boolean') patchBody.private = args.private;
            if (typeof args?.default_branch === 'string') patchBody.default_branch = sanitizeBranch(args.default_branch, defaultBranch);

            if (Object.keys(patchBody).length > 0) {
              const r = await ghFetch(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(targetRepo)}`, {
                method: 'PATCH',
                body: JSON.stringify(patchBody),
              });
              if (!r.ok) {
                const msg = await formatGitHubError(r, 'update', `${owner}/${targetRepo}`, activeBranch);
                pushLog({ id: logId, tool: 'manage_repo', status: 'error', summary: msg });
                return JSON.stringify({ error: msg });
              }
            }
            if (Array.isArray(args?.topics)) {
              const cleanTopics = args.topics
                .filter((t: unknown) => typeof t === 'string')
                .map((t: string) => t.trim().toLowerCase().replace(/[^a-z0-9-]/g, ''))
                .filter(Boolean)
                .slice(0, 20);
              await ghFetch(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(targetRepo)}/topics`, {
                method: 'PUT',
                body: JSON.stringify({ names: cleanTopics }),
              });
            }
            reposChanged = true;
            pushLog({
              id: logId,
              tool: 'manage_repo',
              status: 'ok',
              summary: `Updated repository ${owner}/${targetRepo}`,
              commitUrl: sanitizeGitHubUrl(`https://github.com/${owner}/${targetRepo}`),
              commitSha: 'repo',
            });
            return JSON.stringify({ success: true, repo: `${owner}/${targetRepo}`, updated: Object.keys(patchBody) });
          }

          if (action === 'delete_repo') {
            const targetRepo = isValidRepoSegment(args?.name) ? args.name : repo;
            pushLog({ id: logId, tool: 'manage_repo', status: 'running', summary: `Deleting repository ${owner}/${targetRepo}...` });
            const r = await ghFetch(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(targetRepo)}`, {
              method: 'DELETE',
            });
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'delete', `${owner}/${targetRepo}`, activeBranch);
              pushLog({ id: logId, tool: 'manage_repo', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            reposChanged = true;
            pushLog({ id: logId, tool: 'manage_repo', status: 'ok', summary: `Deleted repository ${owner}/${targetRepo}` });
            return JSON.stringify({ success: true, deleted: `${owner}/${targetRepo}` });
          }

          return JSON.stringify({ error: `Unsupported manage_repo action: ${action}` });
        }

        if (name === 'manage_branches') {
          const action = String(args?.action || '');
          if (action === 'list') {
            pushLog({ id: logId, tool: 'manage_branches', status: 'running', summary: `Listing branches in ${owner}/${repo}...` });
            const r = await ghFetch(token, `${baseRepoPath}/branches?per_page=50`);
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'list branches in', `${owner}/${repo}`, activeBranch);
              pushLog({ id: logId, tool: 'manage_branches', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            const list = await r.json();
            const branches = Array.isArray(list) ? list.map((b: any) => ({ name: b.name, protected: Boolean(b.protected), sha: b.commit?.sha?.slice(0, 7) })) : [];
            pushLog({
              id: logId,
              tool: 'manage_branches',
              status: 'ok',
              summary: `Found ${branches.length} branch${branches.length === 1 ? '' : 'es'}`,
              previewTitle: 'Branches',
              previewLines: branches.slice(0, 12).map((b) => ({ type: 'info' as const, text: `${b.name} (${b.sha || ''})` })),
            });
            return JSON.stringify({ branches });
          }

          if (action === 'list_commits') {
            const b = sanitizeBranch(args?.branch, defaultBranch);
            pushLog({ id: logId, tool: 'manage_branches', status: 'running', summary: `Fetching recent commits on ${b}...`, branch: b });
            const r = await ghFetch(token, `${baseRepoPath}/commits?sha=${encodeURIComponent(b)}&per_page=15`);
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'list commits on', b, b);
              pushLog({ id: logId, tool: 'manage_branches', status: 'error', summary: msg, branch: b });
              return JSON.stringify({ error: msg });
            }
            const list = await r.json();
            const commits = Array.isArray(list)
              ? list.map((c: any) => ({
                  sha: String(c.sha || '').slice(0, 7),
                  message: String(c.commit?.message || '').split('\n')[0],
                  author: c.commit?.author?.name || '',
                  date: c.commit?.author?.date || '',
                }))
              : [];
            pushLog({
              id: logId,
              tool: 'manage_branches',
              status: 'ok',
              summary: `Loaded ${commits.length} recent commits on ${b}`,
              branch: b,
              previewTitle: `Recent commits on ${b}`,
              previewLines: commits.slice(0, 10).map((c) => ({ type: 'info' as const, text: `${c.sha}  ${c.message}` })),
            });
            return JSON.stringify({ branch: b, commits });
          }

          if (action === 'create') {
            const newBranch = sanitizeBranch(args?.branch, '');
            const fromBranch = sanitizeBranch(args?.from_branch, defaultBranch);
            if (!newBranch) return JSON.stringify({ error: 'Valid branch name is required.' });
            pushLog({ id: logId, tool: 'manage_branches', status: 'running', summary: `Creating branch ${newBranch} from ${fromBranch}...` });
            const refRes = await ghFetch(token, `${baseRepoPath}/git/ref/heads/${encodeURIComponent(fromBranch)}`);
            if (!refRes.ok) {
              const msg = await formatGitHubError(refRes, 'find base branch', fromBranch, fromBranch);
              pushLog({ id: logId, tool: 'manage_branches', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            const refData = await refRes.json();
            const createRes = await ghFetch(token, `${baseRepoPath}/git/refs`, {
              method: 'POST',
              body: JSON.stringify({ ref: `refs/heads/${newBranch}`, sha: refData?.object?.sha }),
            });
            if (!createRes.ok) {
              const msg = await formatGitHubError(createRes, 'create branch', newBranch, fromBranch);
              pushLog({ id: logId, tool: 'manage_branches', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            pushLog({ id: logId, tool: 'manage_branches', status: 'ok', summary: `Created branch ${newBranch} from ${fromBranch}`, branch: newBranch });
            return JSON.stringify({ success: true, branch: newBranch, from: fromBranch });
          }

          if (action === 'delete') {
            const target = sanitizeBranch(args?.branch, '');
            if (!target) return JSON.stringify({ error: 'Valid branch name is required.' });
            pushLog({ id: logId, tool: 'manage_branches', status: 'running', summary: `Deleting branch ${target}...` });
            const delRes = await ghFetch(token, `${baseRepoPath}/git/refs/heads/${encodeURIComponent(target)}`, { method: 'DELETE' });
            if (!delRes.ok) {
              const msg = await formatGitHubError(delRes, 'delete branch', target, target);
              pushLog({ id: logId, tool: 'manage_branches', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            pushLog({ id: logId, tool: 'manage_branches', status: 'ok', summary: `Deleted branch ${target}` });
            return JSON.stringify({ success: true, deletedBranch: target });
          }

          return JSON.stringify({ error: `Unsupported manage_branches action: ${action}` });
        }

        if (name === 'manage_issues') {
          const action = String(args?.action || '');
          if (action === 'list') {
            pushLog({ id: logId, tool: 'manage_issues', status: 'running', summary: 'Listing repository issues...' });
            const state = args?.state === 'closed' ? 'closed' : 'open';
            const r = await ghFetch(token, `${baseRepoPath}/issues?state=${state}&per_page=25`);
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'list issues in', `${owner}/${repo}`, activeBranch);
              pushLog({ id: logId, tool: 'manage_issues', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            const list = await r.json();
            const issues = Array.isArray(list)
              ? list
                  .filter((i: any) => !i.pull_request)
                  .map((i: any) => ({ number: i.number, title: i.title, state: i.state }))
              : [];
            pushLog({
              id: logId,
              tool: 'manage_issues',
              status: 'ok',
              summary: `Loaded ${issues.length} ${state} issue${issues.length === 1 ? '' : 's'}`,
              previewTitle: `${state} issues`,
              previewLines: issues.slice(0, 10).map((i) => ({ type: 'info' as const, text: `#${i.number} ${i.title}` })),
            });
            return JSON.stringify({ issues });
          }

          if (action === 'create') {
            const title = typeof args?.title === 'string' ? args.title.trim() : '';
            if (!title) return JSON.stringify({ error: 'Issue title is required.' });
            pushLog({ id: logId, tool: 'manage_issues', status: 'running', summary: `Creating issue "${title}"...` });
            const r = await ghFetch(token, `${baseRepoPath}/issues`, {
              method: 'POST',
              body: JSON.stringify({
                title: title.slice(0, 250),
                body: typeof args?.body === 'string' ? args.body.slice(0, 8000) : '',
                ...(Array.isArray(args?.labels) ? { labels: args.labels.filter((l: unknown) => typeof l === 'string').slice(0, 10) } : {}),
              }),
            });
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'create issue in', `${owner}/${repo}`, activeBranch);
              pushLog({ id: logId, tool: 'manage_issues', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            const created = await r.json();
            const url = sanitizeGitHubUrl(created?.html_url);
            pushLog({
              id: logId,
              tool: 'manage_issues',
              status: 'ok',
              summary: `Created issue #${created.number}: ${created.title}`,
              commitUrl: url,
              commitSha: `#${created.number}`,
            });
            return JSON.stringify({ success: true, number: created.number, html_url: url });
          }

          if (action === 'update') {
            const num = Math.floor(Number(args?.issue_number));
            if (!Number.isFinite(num) || num <= 0) return JSON.stringify({ error: 'Valid issue_number is required.' });
            pushLog({ id: logId, tool: 'manage_issues', status: 'running', summary: `Updating issue #${num}...` });
            const patch: Record<string, unknown> = {};
            if (typeof args?.title === 'string') patch.title = args.title.slice(0, 250);
            if (typeof args?.body === 'string') patch.body = args.body.slice(0, 8000);
            if (args?.state === 'open' || args?.state === 'closed') patch.state = args.state;
            if (Array.isArray(args?.labels)) patch.labels = args.labels.filter((l: unknown) => typeof l === 'string').slice(0, 10);
            const r = await ghFetch(token, `${baseRepoPath}/issues/${num}`, {
              method: 'PATCH',
              body: JSON.stringify(patch),
            });
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'update', `issue #${num}`, activeBranch);
              pushLog({ id: logId, tool: 'manage_issues', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            const updated = await r.json();
            pushLog({
              id: logId,
              tool: 'manage_issues',
              status: 'ok',
              summary: `Updated issue #${num} (${updated.state})`,
              commitUrl: sanitizeGitHubUrl(updated?.html_url),
              commitSha: `#${num}`,
            });
            return JSON.stringify({ success: true, number: num, state: updated.state });
          }

          if (action === 'comment') {
            const num = Math.floor(Number(args?.issue_number));
            const commentBody = typeof args?.body === 'string' ? args.body.trim() : '';
            if (!Number.isFinite(num) || num <= 0 || !commentBody) {
              return JSON.stringify({ error: 'Valid issue_number and comment body are required.' });
            }
            pushLog({ id: logId, tool: 'manage_issues', status: 'running', summary: `Commenting on issue #${num}...` });
            const r = await ghFetch(token, `${baseRepoPath}/issues/${num}/comments`, {
              method: 'POST',
              body: JSON.stringify({ body: commentBody.slice(0, 8000) }),
            });
            if (!r.ok) {
              const msg = await formatGitHubError(r, 'comment on', `issue #${num}`, activeBranch);
              pushLog({ id: logId, tool: 'manage_issues', status: 'error', summary: msg });
              return JSON.stringify({ error: msg });
            }
            const data = await r.json();
            pushLog({
              id: logId,
              tool: 'manage_issues',
              status: 'ok',
              summary: `Posted comment on issue #${num}`,
              commitUrl: sanitizeGitHubUrl(data?.html_url),
              commitSha: `#${num}`,
            });
            return JSON.stringify({ success: true, number: num });
          }

          return JSON.stringify({ error: `Unsupported manage_issues action: ${action}` });
        }

        if (name === 'github_api') {
          const method = typeof args?.method === 'string' ? args.method.toUpperCase() : '';
          const endpoint = sanitizeGitHubApiEndpoint(args?.endpoint);
          const label =
            typeof args?.summary === 'string' && args.summary.trim()
              ? args.summary.trim().slice(0, 140)
              : `${method} ${endpoint || ''}`;
          if (!ALLOWED_HTTP_METHODS.has(method) || !endpoint) {
            pushLog({ id: logId, tool: 'github_api', status: 'error', summary: 'Invalid GitHub API method or endpoint' });
            return JSON.stringify({ error: 'Valid HTTP method and relative GitHub API endpoint starting with / are required.' });
          }

          pushLog({
            id: logId,
            tool: 'github_api',
            path: endpoint,
            status: 'running',
            summary: `${label}...`,
          });

          const hasBody = args?.body !== undefined && args?.body !== null && method !== 'GET';
          const r = await ghFetch(token, endpoint, {
            method,
            ...(hasBody ? { body: JSON.stringify(args.body) } : {}),
          });

          const rawText = await r.text().catch(() => '');
          if (!r.ok) {
            let ghMsg = rawText.slice(0, 180);
            try {
              const p = JSON.parse(rawText);
              if (p?.message) ghMsg = String(p.message);
            } catch {}
            const msg = `GitHub API ${method} ${endpoint} failed (HTTP ${r.status}): ${ghMsg}`;
            pushLog({ id: logId, tool: 'github_api', path: endpoint, status: 'error', summary: msg });
            return JSON.stringify({ error: msg });
          }

          let parsed: any = null;
          try {
            parsed = rawText ? JSON.parse(rawText) : { ok: true };
          } catch {
            parsed = { text: rawText.slice(0, 2000) };
          }

          if (endpoint.startsWith('/user/repos') && method !== 'GET') reposChanged = true;

          const resultUrl = sanitizeGitHubUrl(parsed?.html_url || parsed?.commit?.html_url);
          const previewSnippet = JSON.stringify(parsed, null, 2).slice(0, 1200);
          pushLog({
            id: logId,
            tool: 'github_api',
            path: endpoint,
            status: 'ok',
            summary: label,
            commitUrl: resultUrl,
            commitSha: resultUrl ? 'view' : undefined,
            previewTitle: `${method} ${endpoint}`,
            previewLines: buildFilePreview(previewSnippet, 'context', 10),
          });
          return JSON.stringify(parsed).slice(0, 7500);
        }

        return JSON.stringify({ error: `Unknown tool: ${name}` });
      } catch (err: any) {
        pushLog({ id: logId, tool: toolName, status: 'error', summary: err?.message || 'Tool failed' });
        return JSON.stringify({ error: err?.message || 'Tool execution error' });
      }
    };

    // Pre-scan repo tree (fast single call) so the agent immediately knows the exact matching files (e.g. src/components/MusicView.tsx)
    let repoMapContext = '';
    try {
      emitEvent({ type: 'status', step: 0, text: `Scanning ${owner}/${repo} files to locate target...` });
      const treeRes = await ghFetch(token, `${baseRepoPath}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`);
      if (treeRes.ok) {
        const treeData = await treeRes.json();
        const tree: any[] = Array.isArray(treeData?.tree) ? treeData.tree : [];
        const topMatches = rankRepoTreePaths(tree, prompt, 6).map((m) => m.path);
        const componentFiles = tree
          .filter(
            (n) =>
              n?.type === 'blob' &&
              typeof n?.path === 'string' &&
              /^src\/(components|views|pages|screens)\/[^/]+\.(tsx|jsx|ts|js)$/i.test(n.path)
          )
          .map((n) => String(n.path))
          .slice(0, 18);
        const parts: string[] = [];
        if (topMatches.length > 0) {
          parts.push(`LIKELY TARGET FILES MATCHING USER REQUEST:\n- ${topMatches.join('\n- ')}`);
        }
        if (componentFiles.length > 0) {
          parts.push(`KEY UI FILES:\n${componentFiles.join(', ')}`);
        }
        repoMapContext = parts.join('\n\n');
      }
    } catch {}

    const systemPrompt = [
      `Senior GitHub vibe-coding agent on **${owner}/${repo}** (branch **${defaultBranch}**).`,
      repoMapContext,
      `RULES: Edit the MAIN exported feature component (e.g. export const MusicView in MusicView.tsx — NEVER patch small helper components like CoverImage by mistake, and never wander into unrelated nav/modal files). For large files: call search_code(path, query) -> read_file(path, start_line, end_line) -> patch_file directly to **${defaultBranch}** (no PRs). Always keep every JSX tag, paren, and brace balanced; pre-push syntax validation runs automatically. Call ONE tool per turn. Never just paste code without committing. Reply briefly with what changed & commit SHA.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-4) : [];
    const messages: any[] = [{ role: 'system', content: systemPrompt }];
    for (const h of rawHistory) {
      if ((h?.role === 'user' || h?.role === 'assistant') && typeof h?.content === 'string' && h.content.trim()) {
        messages.push({ role: h.role, content: h.content.slice(0, 500) });
      }
    }
    messages.push({ role: 'user', content: prompt });

    const openRouterResolved = useOpenRouter
      ? await resolveBestOpenRouterModels(openRouterKey, 'coding')
      : null;
    const candidateModels = useOpenRouter
      ? openRouterResolved!.models
      : await resolveBestGroqCodingModels(groqKey);
    const maxSteps = 12;
    let activeModel = candidateModels[0];
    let paidExhausted = false;

    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const finish = (payload: Record<string, unknown>, httpStatus = 200) => {
      if (wantsStream) {
        emitEvent({ type: 'done', ...payload });
        if (!res.writableEnded) res.end();
      } else {
        res.status(httpStatus).json(payload);
      }
    };

    try {
      for (let step = 0; step < maxSteps; step++) {
        emitEvent({
          type: 'status',
          step: step + 1,
          text: step === 0 ? `Analyzing request for ${owner}/${repo}...` : `Step ${step + 1} · Planning next GitHub action...`,
        });

        if (step > 0) {
          await sleep(useOpenRouter ? 450 : 1100);
        }

        let data: any = null;
        let lastErr = '';

        // Up to 3 passes: prefer cool top coding models first; automatically skip paid models on 402
        for (let pass = 0; pass < 3 && !data; pass++) {
          const now = Date.now();
          const eligible = candidateModels.filter((m) => !paidExhausted || m.endsWith(':free') || m === 'openrouter/free');
          const preferred =
            step === 0 || !eligible.includes(activeModel)
              ? eligible
              : [activeModel, ...eligible.filter((m) => m !== activeModel)];
          const coolModels = preferred.filter((m) => (groqCooldownUntil.get(m) || 0) <= now);
          const hotModels = preferred
            .filter((m) => (groqCooldownUntil.get(m) || 0) > now)
            .sort((a, b) => (groqCooldownUntil.get(a) || 0) - (groqCooldownUntil.get(b) || 0));

          let modelsToTry = coolModels;
          if (modelsToTry.length === 0) {
            const earliest = hotModels[0];
            if (!earliest) break;
            const waitMs = Math.min(20_000, Math.max(1_500, (groqCooldownUntil.get(earliest) || now) - now));
            emitEvent({
              type: 'status',
              step: step + 1,
              text: `${useOpenRouter ? 'OpenRouter' : 'Groq'} rate-limit cooldown — resuming in ${Math.max(1, Math.ceil(waitMs / 1000))}s...`,
            });
            await sleep(waitMs);
            modelsToTry = hotModels;
          }

          for (const model of modelsToTry) {
            if (paidExhausted && useOpenRouter && !model.endsWith(':free') && model !== 'openrouter/free') {
              continue;
            }
            const limitsList = useOpenRouter
              ? [
                  { maxToolChars: 8500, keepRecent: 2 },
                  { maxToolChars: 4200, keepRecent: 1 },
                ]
              : [
                  { maxToolChars: 4800, keepRecent: 1 },
                  { maxToolChars: 2400, keepRecent: 1 },
                ];

            for (let attempt = 0; attempt < 2; attempt++) {
              const limits = limitsList[Math.min(attempt, limitsList.length - 1)];
              const compacted = compactAgentMessages(messages, limits.maxToolChars, limits.keepRecent);
              try {
                const payload: Record<string, unknown> = {
                  model,
                  messages: compacted,
                  tools: GITHUB_TOOLS,
                  tool_choice: 'auto',
                  parallel_tool_calls: false,
                  temperature: 0.1,
                  max_tokens: useOpenRouter ? 3200 : 1800,
                };
                if (!useOpenRouter && model.startsWith('openai/gpt-oss-')) {
                  payload.reasoning_effort = 'low';
                }

                const endpointUrl = useOpenRouter
                  ? 'https://openrouter.ai/api/v1/chat/completions'
                  : 'https://api.groq.com/openai/v1/chat/completions';
                const reqHeaders: Record<string, string> = {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${useOpenRouter ? openRouterKey : groqKey}`,
                };
                if (useOpenRouter) {
                  reqHeaders['HTTP-Referer'] = 'https://frosted.app';
                  reqHeaders['X-Title'] = 'Frosted';
                }

                const upstream = await fetch(endpointUrl, {
                  method: 'POST',
                  headers: reqHeaders,
                  body: JSON.stringify(payload),
                  signal: AbortSignal.timeout(35000),
                });
                if (upstream.status === 402 && useOpenRouter) {
                  paidExhausted = true;
                  lastErr = 'Switching to free OpenRouter coding models...';
                  break;
                }
                if (upstream.status === 413) {
                  lastErr = 'Request exceeded token limit — retrying with smaller context.';
                  if (attempt === 0) continue;
                  break;
                }
                if (upstream.status === 429) {
                  const errText = await upstream.text().catch(() => '');
                  const cooldownMs = parseGroqCooldownMs(upstream, errText);
                  groqCooldownUntil.set(model, Date.now() + cooldownMs);
                  lastErr = `${useOpenRouter ? 'OpenRouter' : 'Groq'} rate limit reached on ${model} (HTTP 429).`;
                  break;
                }
                if (upstream.status === 404 || upstream.status === 400 || upstream.status === 503) {
                  groqCooldownUntil.set(model, Date.now() + 180_000);
                  lastErr = `Model ${model} unavailable (HTTP ${upstream.status})`;
                  break;
                }
                if (!upstream.ok) {
                  lastErr = `HTTP ${upstream.status}`;
                  break;
                }

                if (!useOpenRouter) {
                  const remTokens = Number(upstream.headers.get('x-ratelimit-remaining-tokens'));
                  if (Number.isFinite(remTokens) && remTokens < 2400) {
                    const resetMs = Math.min(18_000, Math.max(5_000, parseDurationHeaderMs(upstream.headers.get('x-ratelimit-reset-tokens')) || 10_000));
                    groqCooldownUntil.set(model, Date.now() + resetMs);
                  }
                }

                data = await upstream.json();
                activeModel = model;
                break;
              } catch (e: any) {
                lastErr = e?.message || 'request error';
                break;
              }
            }
            if (data) break;
          }
        }

        if (!data) {
          return finish(
            {
              success: false,
              error: lastErr || 'Could not reach the AI tool-calling model.',
              toolLogs,
              reposChanged,
            },
            502
          );
        }

        const assistantMessage = data?.choices?.[0]?.message;
        if (!assistantMessage) {
          return finish({ success: false, error: 'Empty response from AI model.', toolLogs, reposChanged }, 502);
        }

        const toolCalls = Array.isArray(assistantMessage.tool_calls) ? assistantMessage.tool_calls : [];
        if (toolCalls.length === 0) {
          const reply = String(assistantMessage.content || '')
            .replace(/<think>[\s\S]*?<\/think>/gi, '')
            .trim();
          return finish({
            success: true,
            reply: reply || 'Done — check the live tool actions above for details.',
            toolLogs,
            modelUsed: activeModel,
            branch: defaultBranch,
            reposChanged,
          });
        }

        // Execute strictly ONE tool call at a time (sequential, never parallel)
        const singleCall = toolCalls[0];
        const fnName = String(singleCall?.function?.name || '');
        const rawArgs = singleCall?.function?.arguments;
        messages.push({
          role: 'assistant',
          content: assistantMessage.content || '',
          tool_calls: [singleCall],
        });

        let fnArgs: any = null;
        if (rawArgs && typeof rawArgs === 'object') {
          fnArgs = rawArgs;
        } else if (typeof rawArgs === 'string') {
          try {
            fnArgs = JSON.parse(rawArgs);
          } catch {
            const errResult = JSON.stringify({
              error:
                'Your tool arguments JSON was invalid or truncated. Try calling patch_file with a smaller snippet instead of rewriting the whole file.',
            });
            pushLog({
              id: `${Date.now()}-parse`,
              tool: (GITHUB_TOOLS.some((t) => t.function.name === fnName) ? fnName : 'edit_file') as GitHubToolName,
              status: 'error',
              summary: 'Tool arguments got cut off — retrying smaller edit',
            });
            messages.push({
              role: 'tool',
              tool_call_id: String(singleCall.id || `call_${step}`),
              name: fnName,
              content: errResult,
            });
            continue;
          }
        }

        const resultStr = await executeTool(fnName, fnArgs || {});
        messages.push({
          role: 'tool',
          tool_call_id: String(singleCall.id || `call_${step}`),
          name: fnName,
          content: resultStr,
        });
      }

      return finish({
        success: true,
        reply: 'Completed the maximum tool steps for this request. Review the live actions above, and ask to continue if more edits are needed.',
        toolLogs,
        modelUsed: activeModel,
        branch: defaultBranch,
        reposChanged,
      });
    } catch (err: any) {
      return finish(
        {
          success: false,
          error: err?.message || 'GitHub agent failed.',
          toolLogs,
          reposChanged,
        },
        500
      );
    }
  });
}
