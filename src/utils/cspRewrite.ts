/**
 * Port of binary-person/rammerhead v1.3.1 CSP rewriter (`src/util/cspRewrite.js`).
 * Rewrites Content-Security-Policy headers & <meta> policies for the proxy instead of
 * stripping them, while permitting Rammerhead's runtime, workers, trusted-types policy,
 * rewritten inline script hashes, and same-origin framing inside FrostHub.
 */

export const RH_CSP_SCRIPTS = [
  '/hammerhead.js',
  '/rammerhead.js',
  '/task.js',
  '/iframe-task.js',
  '/worker-hammerhead.js',
];
export const RH_CSP_WORKERS = ['/transport-worker.js'];
export const RH_CSP_CONNECT = ['/messaging', '/syncLocalStorage', '/api/'];
export const RH_TRUSTED_POLICY_NAME = 'hammerhead';

const KEYWORD_RE = /^'[^']*'$/;
const KEEP_SCHEMES_RE = /^(data|blob|filesystem|mediastream):$/i;
const WEB_SCHEMES_RE = /^(https?|wss?):$/i;
const SOURCE_LIST_RE = /(-src(-elem|-attr)?|^form-action|^base-uri|^navigate-to)$/;
const DROP_DIRECTIVES = new Set(['report-uri', 'report-to', 'frame-ancestors']);

export interface CspRewriteOptions {
  origins: string[];
  nonce?: string;
  https?: boolean;
  hashes?: Record<string, string[]>;
  paths?: {
    scripts?: string[];
    workers?: string[];
    connect?: string[];
    messaging?: string;
  };
}

function hasInlineKeyword(sources: string[]): boolean {
  let inline = false;
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i].toLowerCase();
    if (/^'(nonce-|sha(256|384|512)-|strict-dynamic')/.test(s)) return false;
    if (s === "'unsafe-inline'") inline = true;
  }
  return inline;
}

function addUnique(list: string[], values: string[]): void {
  for (let i = 0; i < values.length; i++) {
    if (list.indexOf(values[i]) === -1) list.push(values[i]);
  }
}

function joinOriginPaths(origins: string[], paths: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < origins.length; i++) {
    for (let j = 0; j < paths.length; j++) {
      out.push(origins[i] + paths[j]);
    }
  }
  return out;
}

function toSocketOrigins(origins: string[]): string[] {
  return origins.map((o) => o.replace(/^http/, 'ws'));
}

export function rewriteCspPolicy(policy: string, options: CspRewriteOptions): string {
  const origins = (options.origins || []).filter(Boolean);
  const directives: Array<{ name: string; sources: string[] }> = [];
  const byName: Record<string, { name: string; sources: string[] }> = {};

  const parts = String(policy || '').split(';');
  for (let i = 0; i < parts.length; i++) {
    const tokens = parts[i].trim().split(/[\t\n\f\r ]+/);
    const name = (tokens.shift() || '').toLowerCase();
    if (!name || byName[name] || DROP_DIRECTIVES.has(name)) continue;
    if (!options.https && (name === 'upgrade-insecure-requests' || name === 'block-all-mixed-content')) {
      continue;
    }
    const directive = { name, sources: tokens.filter(Boolean) };
    byName[name] = directive;
    directives.push(directive);
  }

  for (let d = 0; d < directives.length; d++) {
    const dir = directives[d];
    if (dir.name === 'sandbox') {
      // Keep allow-same-origin without widening other sandbox flags (never force allow-scripts)
      addUnique(dir.sources, ['allow-same-origin']);
      continue;
    }
    if (dir.name === 'trusted-types') {
      dir.sources = dir.sources.filter((s) => s.toLowerCase() !== "'none'");
      addUnique(dir.sources, [RH_TRUSTED_POLICY_NAME, 'default']);
      continue;
    }
    if (!SOURCE_LIST_RE.test(dir.name)) continue;

    const mapped: string[] = [];
    for (let k = 0; k < dir.sources.length; k++) {
      const source = dir.sources[k];
      if (KEYWORD_RE.test(source) || source === '*' || KEEP_SCHEMES_RE.test(source)) {
        addUnique(mapped, [source]);
        const hashed = options.hashes?.[source];
        if (hashed?.length) addUnique(mapped, hashed);
        if (source.toLowerCase() === "'self'") addUnique(mapped, origins);
      } else if (WEB_SCHEMES_RE.test(source)) {
        addUnique(mapped, [source]);
        addUnique(mapped, origins);
      } else {
        addUnique(mapped, origins);
        addUnique(mapped, [source]);
      }
    }
    dir.sources = mapped;
  }

  const effective = (names: string[]) => {
    for (let i = 0; i < names.length; i++) {
      if (byName[names[i]]) return byName[names[i]];
    }
    return null;
  };

  const allow = (directive: { name: string; sources: string[] } | null, values: string[]) => {
    if (!directive) return;
    directive.sources = directive.sources.filter((s) => s.toLowerCase() !== "'none'");
    addUnique(directive.sources, values);
  };

  const scripts = effective(['script-src-elem', 'script-src', 'default-src']);
  if (scripts) {
    const nonce = options.nonce && !hasInlineKeyword(scripts.sources) ? [`'nonce-${options.nonce}'`] : [];
    allow(scripts, nonce.concat(joinOriginPaths(origins, options.paths?.scripts || RH_CSP_SCRIPTS)));
  }

  allow(
    effective(['worker-src', 'child-src', 'script-src', 'default-src']),
    joinOriginPaths(origins, options.paths?.workers || RH_CSP_WORKERS)
  );

  allow(
    effective(['connect-src', 'default-src']),
    joinOriginPaths(origins, options.paths?.connect || RH_CSP_CONNECT).concat(
      joinOriginPaths(toSocketOrigins(origins), [options.paths?.messaging || '/messaging'])
    )
  );

  return directives
    .map((dir) => (dir.sources.length ? `${dir.name} ${dir.sources.join(' ')}` : dir.name))
    .join('; ');
}

export function rewriteCspHeader(header: string, options: CspRewriteOptions): string {
  return String(header || '')
    .split(',')
    .map((policy) => rewriteCspPolicy(policy, options))
    .filter(Boolean)
    .join(', ');
}
