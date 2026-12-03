import { parseScript, parseModule } from 'meriyah';
import LRUCache from 'lru-cache';

export type ScramjetHttpUrlRewriter = (rawUrl: string, baseUrl: URL) => string;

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

export function createUrlRewriter(prefix: string): ScramjetHttpUrlRewriter {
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
      s.startsWith('/scramjet/') ||
      s.startsWith('/scramjet-http/') ||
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
  prefixes: string[] = ['/scramjet-http/', '/scramjet/']
): URL | null {
  try {
    const raw = String(rawOrPath || '');
    for (const pfx of prefixes) {
      const idx = raw.indexOf(pfx);
      if (idx === -1) continue;
      let after = raw.slice(idx + pfx.length);
      if (!after) return null;

      try {
        after = decodeURIComponent(after);
      } catch {}

      const hashIdx = after.indexOf('#');
      const noHash = hashIdx !== -1 ? after.slice(0, hashIdx) : after;

      const qIdx = noHash.indexOf('?');
      const encodedPart = qIdx !== -1 ? noHash.slice(0, qIdx) : noHash;
      const extraQuery = qIdx !== -1 ? noHash.slice(qIdx + 1) : '';

      let decoded = encodedPart.trim();
      try {
        decoded = decodeURIComponent(decoded);
      } catch {}

      decoded = decoded
        .replace(/^https:\/+([^/])/i, 'https://$1')
        .replace(/^http:\/+([^/])/i, 'http://$1');

      if (!/^https?:\/\//i.test(decoded)) {
        if (decoded.startsWith('//')) decoded = `https:${decoded}`;
        else if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$|:|\?)/i.test(decoded)) decoded = `https://${decoded}`;
        else {
          const match = decoded.match(/(https?:\/\/[^\s]+)/i);
          if (match && match[1]) {
            decoded = match[1];
          } else {
            return null;
          }
        }
      }

      if (extraQuery) {
        try {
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
        } catch {}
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

const JS_REWRITE_CACHE = new LRUCache<string, string>({ max: 160 });

function quickHashStr(s: string): string {
  let h = 2166136261;
  const step = s.length > 4096 ? Math.floor(s.length / 512) : 1;
  for (let i = 0; i < s.length; i += step) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${s.length}:${h >>> 0}`;
}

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
  const prefix = options?.prefix || '/scramjet-http/';
  const rewriteUrl = options?.baseUrl ? createUrlRewriter(prefix) : null;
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
    if (hit !== undefined) return hit;
  }

  const isEdgeWorker = typeof (globalThis as any).WebSocketPair !== 'undefined';
  const astMaxBytes = isEdgeWorker ? 350_000 : 2_200_000;
  if (code.length > astMaxBytes) {
    const fastOut = rewriteLargeBundleFast(code);
    if (cacheKey) JS_REWRITE_CACHE.set(cacheKey, fastOut);
    return fastOut;
  }

  let ast: any;
  const parseOpts: any = { ranges: true, next: true, raw: false, webcompat: true };
  try {
    ast = options?.isModule ? parseModule(code, parseOpts) : parseScript(code, parseOpts);
  } catch {
    try {
      ast = options?.isModule ? parseScript(code, parseOpts) : parseModule(code, parseOpts);
    } catch {
      return code;
    }
  }

  const patches: TextPatch[] = [];
  const scopeStack: Array<Set<string>> = [new Set()];

  for (const stmt of ast.body || []) {
    if (stmt.type === 'FunctionDeclaration' && stmt.id?.name) scopeStack[0].add(stmt.id.name);
    else if (stmt.type === 'ClassDeclaration' && stmt.id?.name) scopeStack[0].add(stmt.id.name);
    else if (stmt.type === 'VariableDeclaration') {
      for (const decl of stmt.declarations || []) collectPatternNames(decl.id, scopeStack[0]);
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

    if (
      (node.type === 'ImportDeclaration' ||
        node.type === 'ExportNamedDeclaration' ||
        node.type === 'ExportAllDeclaration') &&
      node.source &&
      typeof node.source.value === 'string'
    ) {
      const sVal = node.source.value;
      if (
        !sVal.startsWith('/scramjet/') &&
        !sVal.startsWith('/scramjet-http/') &&
        typeof node.source.start === 'number' &&
        typeof node.source.end === 'number'
      ) {
        const rewrittenSpec =
          rewriteUrl && options?.baseUrl
            ? rewriteUrl(sVal, options.baseUrl)
            : sVal;
        addPatch(node.source.start, node.source.end, JSON.stringify(rewrittenSpec));
      }
    }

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

    if (node.type === 'ImportExpression' && node.source) {
      const srcExpr = rewriteSubExpr(node.source, node, 'source');
      addPatch(
        node.source.start,
        node.source.end,
        `(globalThis.__sj$?globalThis.__sj$.url(${srcExpr}):${srcExpr})`
      );
      return;
    }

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

    if (pushedScope) scopeStack.pop();
  };

  function rewriteSubExpr(exprNode: any, parentNode: any, parentKey: string): string {
    if (!exprNode || typeof exprNode.start !== 'number' || typeof exprNode.end !== 'number') return 'undefined';
    const savedLen = patches.length;
    walk(exprNode, parentNode, parentKey);
    if (patches.length === savedLen) return code.slice(exprNode.start, exprNode.end);
    const subPatches = patches.splice(savedLen).map((p) => ({
      start: p.start - exprNode.start,
      end: p.end - exprNode.start,
      text: p.text,
    }));
    return applyPatches(code.slice(exprNode.start, exprNode.end), subPatches);
  }

  walk(ast, null, '');
  const result = applyPatches(code, patches);
  if (cacheKey) JS_REWRITE_CACHE.set(cacheKey, result);
  return result;
}

export function rewriteCss(css: string, baseUrl: URL, prefix = '/scramjet-http/'): string {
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

function rewriteSrcset(srcset: string, baseUrl: URL, rewriteUrl: ScramjetHttpUrlRewriter): string {
  return srcset
    .split(',')
    .map((entry) => {
      const trimmed = entry.trim();
      if (!trimmed) return trimmed;
      const parts = trimmed.split(/\s+/);
      if (parts[0]) parts[0] = rewriteUrl(parts[0], baseUrl);
      return parts.join(' ');
    })
    .join(', ');
}

function buildHttpFallbackClientShim(targetHref: string, prefix: string, cookieDump: string): string {
  return `<script data-scramjet-http-shim="true">
(function(){
  if (window.__sj$) return;
  var realBase = new URL(${JSON.stringify(targetHref)});
  var pfx = ${JSON.stringify(prefix)};
  var rawCookieDump = ${JSON.stringify(cookieDump)};
  var memCookies = {};
  try { memCookies = rawCookieDump ? JSON.parse(rawCookieDump) : {}; } catch(e) {}

  function rwUrl(u) {
    if (!u || typeof u !== 'string') return u;
    var s = u.trim();
    var l = s.toLowerCase();
    if (!s || s[0] === '#' || l.indexOf('data:') === 0 || l.indexOf('blob:') === 0 || l.indexOf('javascript:') === 0 || l.indexOf('mailto:') === 0 || l.indexOf('about:') === 0 || s.indexOf('/scramjet/') === 0 || s.indexOf('/scramjet-http/') === 0 || s.indexOf('/api/yt-') === 0) return s;
    try {
      var abs = new URL(s, realBase);
      if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return s;
      return pfx + encodeURIComponent(abs.href);
    } catch(e) { return s; }
  }

  function unRw(s) {
    try {
      var i = String(s).indexOf(pfx);
      if (i !== -1) {
        var dec = decodeURIComponent(String(s).slice(i + pfx.length).split('#')[0].split('?')[0]);
        if (/^https?:\\/\\//i.test(dec)) return dec;
      }
    } catch(e) {}
    return realBase.href;
  }

  var locProxy = {
    get href() { return realBase.href; },
    set href(v) { location.href = rwUrl(v); },
    get origin() { return realBase.origin; },
    get protocol() { return realBase.protocol; },
    get host() { return realBase.host; },
    get hostname() { return realBase.hostname; },
    get port() { return realBase.port; },
    get pathname() { return realBase.pathname; },
    set pathname(v) { var n = new URL(realBase.href); n.pathname = v; location.href = rwUrl(n.href); },
    get search() { return realBase.search; },
    set search(v) { var n = new URL(realBase.href); n.search = v; location.href = rwUrl(n.href); },
    get hash() { return location.hash; },
    set hash(v) { location.hash = v; },
    assign: function(v) { location.assign(rwUrl(v)); },
    replace: function(v) { location.replace(rwUrl(v)); },
    reload: function() { location.reload(); },
    toString: function() { return realBase.href; }
  };

  function getCookieStr() {
    var out = [];
    for (var k in memCookies) {
      var c = memCookies[k];
      if (c && c.name) out.push(c.name + '=' + c.value);
    }
    return out.join('; ');
  }

  function setCookieStr(v) {
    var first = String(v || '').split(';')[0];
    var eq = first.indexOf('=');
    if (eq > 0) {
      var name = first.slice(0, eq).trim();
      var val = first.slice(eq + 1).trim();
      memCookies[realBase.hostname + '|/|' + name] = { name: name, value: val, domain: realBase.hostname, path: '/' };
      try {
        fetch('/__scramjet_cookie', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUrl: realBase.href, cookie: v }),
          keepalive: true
        }).catch(function(){});
      } catch(e) {}
    }
  }

  globalThis.__sj$ = {
    loc: function() { return locProxy; },
    top: function() { return window; },
    parent: function() { return window; },
    frame: function() { return null; },
    domain: function() { return realBase.hostname; },
    cookie: getCookieStr,
    ref: function() { return ''; },
    docUrl: function() { return unRw(location.href); },
    url: rwUrl,
    rewriteJs: function(c) { return c; },
    postMsg: function(t) { return t && t.postMessage ? t.postMessage.apply(t, Array.prototype.slice.call(arguments, 1)) : undefined; },
    setLoc: function(v) { location.href = rwUrl(v); },
    setMember: function(o, k, v) {
      if (k === 'location') { location.href = rwUrl(v); return v; }
      if (k === 'cookie' && o === document) { setCookieStr(v); return v; }
      if (k === 'domain' && o === document) { return v; }
      o[k] = v; return v;
    },
    member: function(o, k) {
      if ((o === window || o === document || o === self) && k === 'location') return locProxy;
      if ((o === window || o === self) && (k === 'top' || k === 'parent')) return window;
      if ((o === window || o === self) && k === 'frameElement') return null;
      if ((o === window || o === self) && k === 'origin') return realBase.origin;
      if (o === document && k === 'cookie') return getCookieStr();
      if (o === document && k === 'domain') return realBase.hostname;
      if (o === document && (k === 'URL' || k === 'documentURI')) return unRw(location.href);
      return o[k];
    },
    global: function(k, fallback) {
      if (k === 'location') return locProxy;
      if (k === 'top' || k === 'parent') return window;
      if (k === 'frameElement') return null;
      return fallback;
    }
  };

  var origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function(input, init) {
      try {
        if (typeof input === 'string') input = rwUrl(input);
        else if (input instanceof Request) input = new Request(rwUrl(input.url), input);
      } catch(e) {}
      return origFetch.call(this, input, init);
    };
  }
  var origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(m, u) {
    var args = Array.prototype.slice.call(arguments);
    if (typeof u === 'string') args[1] = rwUrl(u);
    return origOpen.apply(this, args);
  };
  var origPush = history.pushState;
  history.pushState = function(s, t, u) {
    return origPush.call(this, s, t, u ? rwUrl(String(u)) : u);
  };
  var origReplace = history.replaceState;
  history.replaceState = function(s, t, u) {
    return origReplace.call(this, s, t, u ? rwUrl(String(u)) : u);
  };
})();
</script>`;
}

export function rewriteHtml(
  html: string,
  targetUrl: URL,
  options?: {
    prefix?: string;
    cookieDump?: string;
  }
): string {
  if (!html || typeof html !== 'string') return html;
  const prefix = options?.prefix || '/scramjet-http/';
  const rewriteUrl = createUrlRewriter(prefix);
  let out = html;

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

  let resolveBase = targetUrl;
  const baseHrefMatch = out.match(/<base\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if (baseHrefMatch) {
    const rawBaseHref = (baseHrefMatch[1] ?? baseHrefMatch[2] ?? baseHrefMatch[3] ?? '').trim();
    if (rawBaseHref) {
      try { resolveBase = new URL(rawBaseHref, targetUrl); } catch {}
    }
  }

  out = out.replace(
    /<meta[^>]+http-equiv\s*=\s*["']?\s*(?:Content-Security-Policy|X-Frame-Options)\s*["']?[^>]*>/gi,
    ''
  );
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
  out = out.replace(/\s+(?:integrity|nonce)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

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

  out = rewriteTagUrlAttrs(out);
  out = out.replace(/(\sstyle\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (_m, attrPrefix, dq, sq) => {
    const val = dq !== undefined ? dq : sq;
    const quote = dq !== undefined ? '"' : "'";
    return `${attrPrefix}${quote}${rewriteCss(val, resolveBase, prefix)}${quote}`;
  });

  out = out.replace(/\u0000SJ_STYLE_(\d+)\u0000/g, (_m, idStr) => {
    const entry = stashedStyles[Number(idStr)];
    if (!entry) return '';
    return `${entry.open}${rewriteCss(entry.body, targetUrl, prefix)}${entry.close}`;
  });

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

  const injection = buildHttpFallbackClientShim(targetUrl.href, prefix, options?.cookieDump || '');

  if (/<head\b[^>]*>/i.test(out)) {
    out = out.replace(/<head\b[^>]*>/i, (m) => `${m}${injection}`);
  } else if (/<html\b[^>]*>/i.test(out)) {
    out = out.replace(/<html\b[^>]*>/i, (m) => `${m}<head>${injection}</head>`);
  } else {
    out = `${injection}${out}`;
  }

  return out;
}

export function rewriteJsWithEsmUrls(code: string, baseUrl: URL, prefix = '/scramjet-http/', isModule = false): string {
  return rewriteJs(code, { isModule, baseUrl, prefix });
}
