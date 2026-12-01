import { parseScript, parseModule } from 'meriyah';
import LRUCache from 'lru-cache';

export type SethjetUrlRewriter = (rawUrl: string, baseUrl: URL) => string;

interface TextPatch {
  start: number;
  end: number;
  text: string;
}

const SAFE_SEARCH_PARAMS: Array<{ match: (host: string, path: string, sp: URLSearchParams) => boolean; key: string; val: string }> = [
  {
    match: (h, p, sp) => (h === 'google.com' || h.endsWith('.google.com')) && (p === '/search' || sp.has('q')),
    key: 'safe',
    val: 'off',
  },
  {
    match: (h, p, sp) => (h === 'duckduckgo.com' || h.endsWith('.duckduckgo.com')) && (sp.has('q') || p === '/'),
    key: 'kp',
    val: '-2',
  },
  {
    match: (h, p) => (h === 'bing.com' || h.endsWith('.bing.com')) && p.startsWith('/search'),
    key: 'adlt',
    val: 'off',
  },
];

export function applySafeSearchOff(u: URL): URL {
  try {
    const h = u.hostname.toLowerCase();
    const p = u.pathname;
    for (const rule of SAFE_SEARCH_PARAMS) {
      if (rule.match(h, p, u.searchParams)) {
        u.searchParams.set(rule.key, rule.val);
      }
    }
  } catch {}
  return u;
}

export function createUrlRewriter(prefix: string): SethjetUrlRewriter {
  const cleanPrefix = prefix.endsWith('/') ? prefix : `${prefix}/`;
  return (rawUrl: string, baseUrl: URL): string => {
    const s = String(rawUrl || '').trim();
    if (!s) return rawUrl;
    const lower = s.toLowerCase();
    if (
      s.startsWith('#') ||
      lower.startsWith('data:') ||
      lower.startsWith('blob:') ||
      lower.startsWith('javascript:') ||
      lower.startsWith('mailto:') ||
      lower.startsWith('tel:') ||
      lower.startsWith('about:') ||
      s.startsWith('/sethjet/') ||
      s.startsWith('/sethjet-http/') ||
      s.startsWith('/api/yt-')
    ) {
      return rawUrl;
    }
    try {
      const resolved = new URL(s, baseUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
        return rawUrl;
      }
      applySafeSearchOff(resolved);
      return `${cleanPrefix}${encodeURIComponent(resolved.href)}`;
    } catch {
      return rawUrl;
    }
  };
}

export function decodeProxyTargetUrl(
  rawOrPath: string,
  prefixes: string[] = ['/sethjet-http/', '/sethjet/']
): URL | null {
  try {
    const raw = String(rawOrPath || '');
    for (const pfx of prefixes) {
      const idx = raw.indexOf(pfx);
      if (idx === -1) continue;
      const after = raw.slice(idx + pfx.length);
      if (!after) return null;

      // Strip fragment if any
      const hashIdx = after.indexOf('#');
      const noHash = hashIdx !== -1 ? after.slice(0, hashIdx) : after;

      const qIdx = noHash.indexOf('?');
      const encodedPart = qIdx !== -1 ? noHash.slice(0, qIdx) : noHash;
      const extraQuery = qIdx !== -1 ? noHash.slice(qIdx + 1) : '';

      let decoded = encodedPart;
      try {
        decoded = decodeURIComponent(encodedPart);
      } catch {}

      decoded = decoded
        .replace(/^https:\/+([^/])/i, 'https://$1')
        .replace(/^http:\/+([^/])/i, 'http://$1');

      if (!/^https?:\/\//i.test(decoded)) {
        if (decoded.startsWith('//')) decoded = `https:${decoded}`;
        else if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$|:|\?)/i.test(decoded)) decoded = `https://${decoded}`;
        else return null;
      }

      // If extraQuery came from browser form submit or unencoded URL (?k=v), merge cleanly without clobbering raw upstream query
      if (extraQuery) {
        const parsedBase = new URL(decoded);
        const filteredPairs = extraQuery
          .split('&')
          .filter((pair) => pair && !/^__sj_(?:boot|mode)=/i.test(pair));
        if (filteredPairs.length > 0) {
          const extraParams = new URLSearchParams(filteredPairs.join('&'));
          extraParams.forEach((v, k) => {
            parsedBase.searchParams.set(k, v);
          });
          decoded = parsedBase.href;
        }
      }

      const parsed = new URL(decoded);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      return applySafeSearchOff(parsed);
    }
  } catch {}
  return null;
}

function collectPatternNames(pattern: any, target: Set<string>): void {
  if (!pattern || typeof pattern !== 'object') return;
  switch (pattern.type) {
    case 'Identifier':
      if (pattern.name) target.add(pattern.name);
      break;
    case 'ObjectPattern':
      for (const prop of pattern.properties || []) {
        collectPatternNames(prop.type === 'RestElement' ? prop.argument : prop.value, target);
      }
      break;
    case 'ArrayPattern':
      for (const el of pattern.elements || []) {
        collectPatternNames(el, target);
      }
      break;
    case 'AssignmentPattern':
      collectPatternNames(pattern.left, target);
      break;
    case 'RestElement':
      collectPatternNames(pattern.argument, target);
      break;
  }
}

function collectFunctionScopeNames(fnNode: any): Set<string> {
  const names = new Set<string>();
  for (const param of fnNode.params || []) {
    collectPatternNames(param, names);
  }
  if (fnNode.id?.name) {
    names.add(fnNode.id.name);
  }
  const scanBody = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression'
    ) {
      if (node.type === 'FunctionDeclaration' && node.id?.name) {
        names.add(node.id.name);
      }
      return;
    }
    if (node.type === 'VariableDeclaration') {
      for (const decl of node.declarations || []) {
        collectPatternNames(decl.id, names);
      }
    }
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'range' || key === 'type') continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) scanBody(item);
      } else if (val && typeof val === 'object' && typeof val.type === 'string') {
        scanBody(val);
      }
    }
  };
  if (fnNode.body) scanBody(fnNode.body);
  return names;
}

const TRACKED_IDENTIFIERS = new Set(['location', 'top', 'parent', 'frameElement']);
const INTERCEPTED_MEMBERS = new Set([
  'location',
  'top',
  'parent',
  'frameElement',
  'origin',
  'domain',
  'cookie',
  'referrer',
  'URL',
  'documentURI',
]);
const INTERCEPTED_ASSIGNMENTS = new Set(['location', 'domain', 'cookie']);

function applyPatches(code: string, patches: TextPatch[]): string {
  if (!patches.length) return code;
  // Sort descending by start; resolve overlapping spans by keeping outer replacement
  patches.sort((a, b) => a.start - b.start || b.end - a.end);
  const nonOverlapping: TextPatch[] = [];
  let cursor = -1;
  for (const p of patches) {
    if (p.start < cursor) continue;
    nonOverlapping.push(p);
    cursor = p.end;
  }
  let out = '';
  let lastIdx = 0;
  for (const p of nonOverlapping) {
    out += code.slice(lastIdx, p.start) + p.text;
    lastIdx = p.end;
  }
  out += code.slice(lastIdx);
  return out;
}

/**
 * Custom SethJet ES2025 JavaScript AST Rewriter powered by Meriyah.
 * Rewrites location, top/parent/frameElement, document.cookie, document.domain, postMessage,
 * dynamic import(), eval(), and Worker constructors without breaking minified code or regexes.
 */
const JS_REWRITE_CACHE = new LRUCache<string, string>({
  max: 160,
});

function quickHashStr(s: string): string {
  let h = 2166136261;
  const step = s.length > 4096 ? Math.floor(s.length / 512) : 1;
  for (let i = 0; i < s.length; i += step) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${s.length}:${h >>> 0}`;
}

/**
 * Fast syntax-safe rewrite for very large JS bundles (or edge runtimes)
 * using zero-quote runtime helpers, lookbehind guards (never corrupting obj.window.location),
 * and assignment guards (never producing invalid LHS).
 */
function rewriteLargeBundleFast(code: string): string {
  return code
    .replace(/(?<![.\w$])(?:window\.document|window|document|top|parent|self|globalThis)\.location\s*=(?!=)/g, (m) => {
      const target = m.slice(0, m.indexOf('=')).trim();
      return `(globalThis.__sj$?globalThis.__sj$.loc():${target}).href=`;
    })
    .replace(/(?<![.\w$])window\.document\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.loc():window.document.location)')
    .replace(/(?<![.\w$])window\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.loc():window.location)')
    .replace(/(?<![.\w$])self\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.loc():self.location)')
    .replace(/(?<![.\w$])globalThis\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.loc():globalThis.location)')
    .replace(/(?<![.\w$])document\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.loc():document.location)')
    .replace(/(?<![.\w$])top\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.loc():top.location)')
    .replace(/(?<![.\w$])parent\.location(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.loc():parent.location)')
    .replace(/(?<![.\w$])window\.top(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.top():window.top)')
    .replace(/(?<![.\w$])self\.top(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.top():self.top)')
    .replace(/(?<![.\w$])window\.parent(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.parent():window.parent)')
    .replace(/(?<![.\w$])self\.parent(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.parent():self.parent)')
    .replace(/(?<![.\w$])window\.frameElement(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.frame():window.frameElement)')
    .replace(/(?<![.\w$])document\.domain(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.domain():document.domain)')
    .replace(/(?<![.\w$])document\.cookie(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.cookie():document.cookie)')
    .replace(/(?<![.\w$])document\.referrer(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.ref():document.referrer)')
    .replace(/(?<![.\w$])document\.URL(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.docUrl():document.URL)')
    .replace(/(?<![.\w$])document\.documentURI(?!\s*(?:=(?!=)|[+\-*/%&|^]=|\?\?=|\+\+|--))/g, '(globalThis.__sj$?globalThis.__sj$.docUrl():document.documentURI)');
}

export function rewriteJs(
  code: string,
  options?: { isModule?: boolean; baseUrl?: URL; prefix?: string }
): string {
  if (!code || typeof code !== 'string') return code;
  const prefix = options?.prefix || '/sethjet/';
  const rewriteUrl = options?.baseUrl ? createUrlRewriter(prefix) : null;
  // Fast exit if the script doesn't reference any sandboxed globals/APIs
  if (
    !/\b(?:location|top|parent|frameElement|domain|cookie|referrer|documentURI|URL|postMessage|import|eval|origin)\b/.test(
      code
    )
  ) {
    return code;
  }

  const cacheable = code.length >= 512 && code.length <= 4 * 1024 * 1024;
  const cacheKey = cacheable ? `${prefix}|${options?.isModule ? 'm' : 's'}|${options?.baseUrl?.origin || ''}|${quickHashStr(code)}` : '';
  if (cacheKey) {
    const hit = JS_REWRITE_CACHE.get(cacheKey);
    if (hit !== undefined) {
      return hit;
    }
  }

  const isEdgeWorker = typeof (globalThis as any).WebSocketPair !== 'undefined';
  const astMaxBytes = isEdgeWorker ? 350_000 : 2_200_000;
  if (code.length > astMaxBytes) {
    const fastOut = rewriteLargeBundleFast(code);
    if (cacheKey) JS_REWRITE_CACHE.set(cacheKey, fastOut);
    return fastOut;
  }

  let ast: any;
  const parseOpts: any = {
    ranges: true,
    next: true,
    raw: false,
    webcompat: true,
  };
  try {
    ast = options?.isModule ? parseModule(code, parseOpts) : parseScript(code, parseOpts);
  } catch {
    try {
      ast = options?.isModule ? parseScript(code, parseOpts) : parseModule(code, parseOpts);
    } catch {
      // Unparseable snippet — return untouched rather than corrupting script execution
      return code;
    }
  }

  const patches: TextPatch[] = [];
  const scopeStack: Array<Set<string>> = [new Set()];

  // Collect top-level declarations
  for (const stmt of ast.body || []) {
    if (stmt.type === 'FunctionDeclaration' && stmt.id?.name) {
      scopeStack[0].add(stmt.id.name);
    } else if (stmt.type === 'ClassDeclaration' && stmt.id?.name) {
      scopeStack[0].add(stmt.id.name);
    } else if (stmt.type === 'VariableDeclaration') {
      for (const decl of stmt.declarations || []) {
        collectPatternNames(decl.id, scopeStack[0]);
      }
    } else if (stmt.type === 'ImportDeclaration') {
      for (const spec of stmt.specifiers || []) {
        if (spec.local?.name) scopeStack[0].add(spec.local.name);
      }
    }
  }

  const isShadowed = (name: string): boolean => {
    for (let i = scopeStack.length - 1; i >= 0; i--) {
      if (scopeStack[i].has(name)) return true;
    }
    return false;
  };

  const addPatch = (start: number, end: number, text: string) => {
    if (typeof start === 'number' && typeof end === 'number' && start >= 0 && end >= start) {
      patches.push({ start, end, text });
    }
  };

  const walk = (node: any, parentNode: any, parentKey: string) => {
    if (!node || typeof node !== 'object') return;

    // 1. Static import/export module specifiers in ESM
    if (
      (node.type === 'ImportDeclaration' ||
        node.type === 'ExportNamedDeclaration' ||
        node.type === 'ExportAllDeclaration') &&
      node.source &&
      typeof node.source.value === 'string'
    ) {
      const sVal = node.source.value;
      if (
        !sVal.startsWith('/sethjet/') &&
        !sVal.startsWith('/sethjet-http/') &&
        typeof node.source.start === 'number' &&
        typeof node.source.end === 'number'
      ) {
        const rewrittenSpec =
          rewriteUrl && options?.baseUrl
            ? rewriteUrl(sVal, options.baseUrl)
            : `__SETHJET_ESM__:${sVal}`;
        addPatch(
          node.source.start,
          node.source.end,
          JSON.stringify(rewrittenSpec)
        );
      }
    }

    // Skip assignment pattern targets (only walk default values & computed keys)
    if (
      node.type === 'ObjectPattern' ||
      node.type === 'ArrayPattern' ||
      node.type === 'RestElement'
    ) {
      if (node.type === 'ObjectPattern') {
        for (const prop of node.properties || []) {
          if (prop.type === 'RestElement') continue;
          if (prop.computed && prop.key) walk(prop.key, prop, 'key');
          if (prop.value?.type === 'AssignmentPattern') {
            if (prop.value.right) walk(prop.value.right, prop.value, 'right');
          } else if (prop.value) {
            walk(prop.value, prop, 'value');
          }
        }
      } else if (node.type === 'ArrayPattern') {
        for (const el of node.elements || []) {
          if (!el) continue;
          if (el.type === 'AssignmentPattern') {
            if (el.right) walk(el.right, el, 'right');
          } else {
            walk(el, node, 'elements');
          }
        }
      }
      return;
    }

    // 2. Dynamic import(expr)
    if (node.type === 'ImportExpression' && node.source) {
      const srcExpr = rewriteSubExpr(node.source, node, 'source');
      addPatch(
        node.source.start,
        node.source.end,
        `(globalThis.__sj$?globalThis.__sj$.url(${srcExpr}):${srcExpr})`
      );
      return;
    }

    // 3. eval(arg) -> eval(globalThis.__sj$.rewriteJs(arg))
    if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'Identifier' &&
      node.callee.name === 'eval' &&
      !isShadowed('eval') &&
      node.arguments?.length === 1
    ) {
      const arg = node.arguments[0];
      const argSrc = rewriteSubExpr(arg, node, 'arguments');
      addPatch(
        arg.start,
        arg.end,
        `(globalThis.__sj$?globalThis.__sj$.rewriteJs(${argSrc}):${argSrc})`
      );
      return;
    }

    // 4. obj.postMessage(...) -> __sj$.postMsg(obj, ...)
    if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'MemberExpression' &&
      node.callee.object?.type !== 'Super' &&
      !node.callee.computed &&
      node.callee.property?.type === 'Identifier' &&
      node.callee.property.name === 'postMessage' &&
      !node.optional
    ) {
      const targetSrc = rewriteSubExpr(node.callee.object, node.callee, 'object');
      const argsSrc = (node.arguments || [])
        .map((a: any) => rewriteSubExpr(a, node, 'arguments'))
        .join(',');
      const callArgs = argsSrc ? `${targetSrc},${argsSrc}` : targetSrc;
      addPatch(
        node.start,
        node.end,
        `(globalThis.__sj$?globalThis.__sj$.postMsg(${callArgs}):(${targetSrc}).postMessage(${argsSrc}))`
      );
      return;
    }

    // 5. Bare location = rhs
    if (
      node.type === 'AssignmentExpression' &&
      node.operator === '=' &&
      node.left?.type === 'Identifier' &&
      node.left.name === 'location' &&
      !isShadowed('location')
    ) {
      const rhsSrc = rewriteSubExpr(node.right, node, 'right');
      addPatch(
        node.start,
        node.end,
        `(globalThis.__sj$?globalThis.__sj$.setLoc(${rhsSrc}):(location=${rhsSrc}))`
      );
      return;
    }

    // 6. obj.location = rhs / obj.domain = rhs / obj.cookie = rhs
    if (
      node.type === 'AssignmentExpression' &&
      node.operator === '=' &&
      node.left?.type === 'MemberExpression' &&
      node.left.object?.type !== 'Super' &&
      !node.left.computed &&
      node.left.property?.type === 'Identifier' &&
      INTERCEPTED_ASSIGNMENTS.has(node.left.property.name)
    ) {
      const propName = node.left.property.name;
      const objSrc = rewriteSubExpr(node.left.object, node.left, 'object');
      const rhsSrc = rewriteSubExpr(node.right, node, 'right');
      addPatch(
        node.start,
        node.end,
        `(globalThis.__sj$?globalThis.__sj$.setMember(${objSrc},${JSON.stringify(propName)},${rhsSrc}):((${objSrc}).${propName}=${rhsSrc}))`
      );
      return;
    }

    const isNonRvalueTarget =
      (parentNode?.type === 'AssignmentExpression' && parentKey === 'left') ||
      (parentNode?.type === 'UpdateExpression' && parentKey === 'argument') ||
      (parentNode?.type === 'UnaryExpression' && parentNode.operator === 'delete' && parentKey === 'argument') ||
      (parentNode?.type === 'ForInStatement' && parentKey === 'left') ||
      (parentNode?.type === 'ForOfStatement' && parentKey === 'left') ||
      (parentNode?.type === 'AssignmentPattern' && parentKey === 'left') ||
      (parentNode?.type === 'ArrayPattern') ||
      (parentNode?.type === 'ObjectPattern') ||
      (parentNode?.type === 'RestElement');

    // 7. MemberExpression reads (window.location, document.cookie, window.top, etc.)
    if (
      node.type === 'MemberExpression' &&
      node.object?.type !== 'Super' &&
      !node.computed &&
      node.property?.type === 'Identifier' &&
      INTERCEPTED_MEMBERS.has(node.property.name) &&
      !isNonRvalueTarget &&
      !(parentNode?.type === 'CallExpression' && parentKey === 'callee') &&
      !node.optional
    ) {
      const propName = node.property.name;
      const objSrc = rewriteSubExpr(node.object, node, 'object');
      addPatch(
        node.start,
        node.end,
        `(globalThis.__sj$?globalThis.__sj$.member(${objSrc},${JSON.stringify(propName)}):(${objSrc}).${propName})`
      );
      return;
    }

    // 8. Bare global identifier reads (location, top, parent, frameElement)
    if (node.type === 'Identifier' && TRACKED_IDENTIFIERS.has(node.name) && !isShadowed(node.name)) {
      const skip =
        isNonRvalueTarget ||
        (parentNode?.type === 'MemberExpression' && parentKey === 'property' && !parentNode.computed) ||
        (parentNode?.type === 'Property' && parentKey === 'key' && !parentNode.computed && !parentNode.shorthand) ||
        (parentNode?.type === 'MethodDefinition' && parentKey === 'key' && !parentNode.computed) ||
        (parentNode?.type === 'PropertyDefinition' && parentKey === 'key' && !parentNode.computed) ||
        (parentNode?.type === 'VariableDeclarator' && parentKey === 'id') ||
        (parentNode?.type === 'FunctionDeclaration' && parentKey === 'id') ||
        (parentNode?.type === 'FunctionExpression' && parentKey === 'id') ||
        (parentNode?.type === 'ClassDeclaration' && parentKey === 'id') ||
        (parentNode?.type === 'ClassExpression' && parentKey === 'id') ||
        (parentNode?.type === 'LabeledStatement' && parentKey === 'label') ||
        (parentNode?.type === 'BreakStatement' && parentKey === 'label') ||
        (parentNode?.type === 'ContinueStatement' && parentKey === 'label') ||
        (parentNode?.type === 'ImportSpecifier') ||
        (parentNode?.type === 'ImportDefaultSpecifier') ||
        (parentNode?.type === 'ImportNamespaceSpecifier') ||
        (parentNode?.type === 'ExportSpecifier');

      if (!skip) {
        if (parentNode?.type === 'Property' && parentNode.shorthand && parentKey === 'value') {
          addPatch(
            node.start,
            node.end,
            `${node.name}:(globalThis.__sj$?globalThis.__sj$.global(${JSON.stringify(node.name)},${node.name}):${node.name})`
          );
        } else {
          addPatch(
            node.start,
            node.end,
            `(globalThis.__sj$?globalThis.__sj$.global(${JSON.stringify(node.name)},${node.name}):${node.name})`
          );
        }
        return;
      }
    }

    // Scope management for functions & blocks
    let pushedScope = false;
    if (
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression'
    ) {
      scopeStack.push(collectFunctionScopeNames(node));
      pushedScope = true;
    } else if (
      node.type === 'BlockStatement' ||
      node.type === 'ForStatement' ||
      node.type === 'ForInStatement' ||
      node.type === 'ForOfStatement'
    ) {
      const blockScope = new Set<string>();
      const bodyList = Array.isArray(node.body) ? node.body : [];
      for (const stmt of bodyList) {
        if (stmt?.type === 'VariableDeclaration' && stmt.kind !== 'var') {
          for (const decl of stmt.declarations || []) collectPatternNames(decl.id, blockScope);
        } else if (stmt?.type === 'ClassDeclaration' && stmt.id?.name) {
          blockScope.add(stmt.id.name);
        }
      }
      if (node.init?.type === 'VariableDeclaration' && Array.isArray(node.init.declarations)) {
        for (const decl of node.init.declarations) collectPatternNames(decl.id, blockScope);
      }
      if (node.left?.type === 'VariableDeclaration' && Array.isArray(node.left.declarations)) {
        for (const decl of node.left.declarations) collectPatternNames(decl.id, blockScope);
      }
      if (blockScope.size > 0) {
        scopeStack.push(blockScope);
        pushedScope = true;
      }
    } else if (node.type === 'CatchClause' && node.param) {
      const catchScope = new Set<string>();
      collectPatternNames(node.param, catchScope);
      scopeStack.push(catchScope);
      pushedScope = true;
    }

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'range' || key === 'start' || key === 'end' || key === 'type') continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item === 'object' && typeof item.type === 'string') {
            walk(item, node, key);
          }
        }
      } else if (val && typeof val === 'object' && typeof val.type === 'string') {
        walk(val, node, key);
      }
    }

    if (pushedScope) {
      scopeStack.pop();
    }
  };

  function rewriteSubExpr(exprNode: any, parentNode: any, parentKey: string): string {
    if (!exprNode || typeof exprNode.start !== 'number' || typeof exprNode.end !== 'number') return 'undefined';
    const savedLen = patches.length;
    walk(exprNode, parentNode, parentKey);
    if (patches.length === savedLen) {
      return code.slice(exprNode.start, exprNode.end);
    }
    const subPatches = patches.splice(savedLen).map((p) => ({
      start: p.start - exprNode.start,
      end: p.end - exprNode.start,
      text: p.text,
    }));
    return applyPatches(code.slice(exprNode.start, exprNode.end), subPatches);
  }

  walk(ast, null, '');
  const result = applyPatches(code, patches);
  if (cacheKey) {
    JS_REWRITE_CACHE.set(cacheKey, result);
  }
  return result;
}

export function rewriteCss(css: string, baseUrl: URL, prefix = '/sethjet/'): string {
  if (!css || typeof css !== 'string') return css;
  const rewriteUrl = createUrlRewriter(prefix);
  return css
    .replace(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)/gi, (_m, q, rawUrl) => {
      const rewritten = rewriteUrl(rawUrl, baseUrl);
      return `url(${q || '"'}${rewritten}${q || '"'})`;
    })
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (_m, q, rawUrl) => {
      const rewritten = rewriteUrl(rawUrl, baseUrl);
      return `@import ${q}${rewritten}${q}`;
    });
}

function rewriteSrcset(srcset: string, baseUrl: URL, rewriteUrl: SethjetUrlRewriter): string {
  return srcset
    .split(',')
    .map((entry) => {
      const trimmed = entry.trim();
      if (!trimmed) return trimmed;
      const parts = trimmed.split(/\s+/);
      if (parts[0]) {
        parts[0] = rewriteUrl(parts[0], baseUrl);
      }
      return parts.join(' ');
    })
    .join(', ');
}

export function rewriteHtml(
  html: string,
  targetUrl: URL,
  options?: {
    prefix?: string;
    cookieDump?: string;
    clientScripts?: string[];
  }
): string {
  if (!html || typeof html !== 'string') return html;
  const prefix = options?.prefix || '/sethjet/';
  const rewriteUrl = createUrlRewriter(prefix);
  let out = html;

  // Stash <script>...</script> and <style>...</style> bodies before attribute regexes run
  // so JS template literals like `<img src="${url}">` or CSS strings inside styles stay intact.
  const stashedScripts: Array<{ open: string; attrs: string; body: string; close: string }> = [];
  out = out.replace(/(<script\b([^>]*)>)([\s\S]*?)(<\/script>)/gi, (_m, open, attrs, body, close) => {
    const idx = stashedScripts.length;
    stashedScripts.push({ open, attrs: attrs || '', body: body || '', close });
    return `\u0000SJ_SCRIPT_${idx}\u0000`;
  });

  const stashedStyles: Array<{ open: string; body: string; close: string }> = [];
  out = out.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, open, body, close) => {
    const idx = stashedStyles.length;
    stashedStyles.push({ open, body: body || '', close });
    return `\u0000SJ_STYLE_${idx}\u0000`;
  });

  // Extract <base href="..."> before removing <base> tags so relative URLs resolve properly
  let resolveBase = targetUrl;
  const baseHrefMatch = out.match(/<base\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if (baseHrefMatch) {
    const rawBaseHref = (baseHrefMatch[1] ?? baseHrefMatch[2] ?? baseHrefMatch[3] ?? '').trim();
    if (rawBaseHref) {
      try {
        resolveBase = new URL(rawBaseHref, targetUrl);
      } catch {}
    }
  }

  // 1. Strip blocking meta CSP / X-Frame-Options tags and <base> tags
  out = out.replace(
    /<meta[^>]+http-equiv\s*=\s*["']?\s*(?:Content-Security-Policy|X-Frame-Options)\s*["']?[^>]*>/gi,
    ''
  );
  // Rewrite <meta http-equiv="refresh" content="0;url=..."> so it stays inside proxy instead of escaping to root
  out = out.replace(
    /(<meta\b[^>]*http-equiv\s*=\s*["']?\s*refresh\s*["']?[^>]*\bcontent\s*=\s*)(["'])([^"']*)\2/gi,
    (_m, pre, q, contentVal) => {
      const updatedContent = String(contentVal).replace(
        /(url\s*=\s*)([^\s;"']+)/i,
        (_m2, uPre, rawU) => `${uPre}${rewriteUrl(rawU, resolveBase)}`
      );
      return `${pre}${q}${updatedContent}${q}`;
    }
  );
  out = out.replace(/<base\b[^>]*>/gi, '');

  // 2. Strip SRI integrity & CSP nonce attributes so rewritten assets execute cleanly
  out = out.replace(/\s+(?:integrity|nonce)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Helper to rewrite URL attributes inside an HTML tag string
  const decodeAttrEntities = (v: string): string =>
    v.replace(/&amp;/gi, '&').replace(/&#38;/g, '&');

  const rewriteTagUrlAttrs = (chunk: string): string => {
    return chunk
      .replace(
        /(\s(?:href|src|action|formaction|poster|data-src|data-href)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi,
        (_m, attrPrefix, dq, sq, uq) => {
          const val = decodeAttrEntities(dq !== undefined ? dq : sq !== undefined ? sq : uq);
          const quote = dq !== undefined ? '"' : sq !== undefined ? "'" : '"';
          return `${attrPrefix}${quote}${rewriteUrl(val, resolveBase)}${quote}`;
        }
      )
      .replace(/(\ssrcset\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (_m, attrPrefix, dq, sq) => {
        const val = decodeAttrEntities(dq !== undefined ? dq : sq);
        const quote = dq !== undefined ? '"' : "'";
        return `${attrPrefix}${quote}${rewriteSrcset(val, resolveBase, rewriteUrl)}${quote}`;
      });
  };

  // 3. Rewrite HTML element URL attributes & style="..." attributes (outside stashed script/style bodies)
  out = rewriteTagUrlAttrs(out);
  out = out.replace(/(\sstyle\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (_m, attrPrefix, dq, sq) => {
    const val = dq !== undefined ? dq : sq;
    const quote = dq !== undefined ? '"' : "'";
    return `${attrPrefix}${quote}${rewriteCss(val, resolveBase, prefix)}${quote}`;
  });

  // 4. Restore and rewrite stashed <style> blocks
  out = out.replace(/\u0000SJ_STYLE_(\d+)\u0000/g, (_m, idStr) => {
    const entry = stashedStyles[Number(idStr)];
    if (!entry) return '';
    return `${entry.open}${rewriteCss(entry.body, targetUrl, prefix)}${entry.close}`;
  });

  // 5. Restore and rewrite stashed <script> opening tags (src/integrity/nonce) & JS AST bodies
  out = out.replace(/\u0000SJ_SCRIPT_(\d+)\u0000/g, (_m, idStr) => {
    const entry = stashedScripts[Number(idStr)];
    if (!entry) return '';
    const cleanOpen = rewriteTagUrlAttrs(
      entry.open.replace(/\s+(?:integrity|nonce)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    );
    const trimmed = String(entry.body || '').trim();
    if (!trimmed) return `${cleanOpen}${entry.body}${entry.close}`;

    const typeMatch = String(entry.attrs || '').match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const scriptType = (typeMatch ? typeMatch[1] || typeMatch[2] || typeMatch[3] || '' : '').toLowerCase();
    if (scriptType === 'importmap') {
      try {
        const mapJson = JSON.parse(trimmed);
        if (mapJson && typeof mapJson.imports === 'object') {
          for (const k of Object.keys(mapJson.imports)) {
            mapJson.imports[k] = rewriteUrl(mapJson.imports[k], targetUrl);
          }
        }
        return `${cleanOpen}${JSON.stringify(mapJson)}${entry.close}`;
      } catch {
        return `${cleanOpen}${entry.body}${entry.close}`;
      }
    }
    if (scriptType && scriptType !== 'text/javascript' && scriptType !== 'application/javascript' && scriptType !== 'module') {
      return `${cleanOpen}${entry.body}${entry.close}`;
    }
    const rewrittenBody = rewriteJs(entry.body, { isModule: scriptType === 'module', baseUrl: targetUrl, prefix });
    return `${cleanOpen}${rewrittenBody}${entry.close}`;
  });

  // 6. Inject SethJet client metadata & runtime scripts at very top of <head>
  const clientMeta = {
    targetHref: targetUrl.href,
    prefix,
    cookies: options?.cookieDump || '',
  };
  const scripts = options?.clientScripts || [
    '/sethjet/sethjet.config.js',
    '/sethjet/sethjet.rewriter.js',
    '/sethjet/sethjet.client.js',
  ];
  const injection =
    `<script data-sethjet="true">window.__SETHJET_META__=${JSON.stringify(clientMeta)};</script>` +
    scripts.map((s) => `<script data-sethjet="true" src="${s}"></script>`).join('');

  if (/<head\b[^>]*>/i.test(out)) {
    out = out.replace(/<head\b[^>]*>/i, (m) => `${m}${injection}`);
  } else if (/<html\b[^>]*>/i.test(out)) {
    out = out.replace(/<html\b[^>]*>/i, (m) => `${m}<head>${injection}</head>`);
  } else {
    out = `${injection}${out}`;
  }

  return out;
}

export function rewriteJsWithEsmUrls(code: string, baseUrl: URL, prefix = '/sethjet/', isModule = false): string {
  return rewriteJs(code, { isModule, baseUrl, prefix });
}
