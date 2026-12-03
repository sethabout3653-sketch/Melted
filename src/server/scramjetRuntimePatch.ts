const EVAL_PROXY_SENSITIVE_RE =
  '/\\b(?:location|top|parent|frameElement|document|cookie|window|self|globalThis|postMessage|eval|import|origin|Function|history|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|Worker|SharedWorker|ServiceWorker|navigator|open|href)\\b/';

export function patchScramjetRuntimeJs(code: string): string {
  if (!code || typeof code !== 'string') return code;
  let out = code;

  // 0. Ensure safe runtime defaults: disable heavy WASM sourcemaps and enable allowFailedIntercepts + allowInvalidJs
  out = out.replace(
    'sourcemaps:!0,destructureRewrites:!0,allowInvalidJs:!0,debugTrampolines:!1,allowFailedIntercepts:!1',
    'sourcemaps:!1,destructureRewrites:!0,allowInvalidJs:!0,debugTrampolines:!1,allowFailedIntercepts:!0'
  );

  // 1. Guard Proxy prepareStackTrace against empty CallSite arrays
  out = out.replace(
    't[0].getFileName()&&!t[0].getFileName().startsWith',
    't[0]?.getFileName()&&!t[0]?.getFileName().startsWith'
  );

  // 2. Ensure allowFailedIntercepts catches internal Scramjet hook errors while rethrowing native target errors (scramjet.js & scramjet.mjs)
  out = out.replace(
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts"))return(r.apply(a),s)?o:n(a.fn,a.this,a.args);',
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts")){try{r.apply(a)}catch(e){if(s)throw e}return s?o:n(a.fn,a.this,a.args)}'
  );
  out = out.replace(
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts"))return(r.apply(a),o)?s:n(a.fn,a.this,a.args);',
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts")){try{r.apply(a)}catch(e){if(o)throw e}return o?s:n(a.fn,a.this,a.args)}'
  );

  // 3. Guard Function constructor proxy with fast-path and try/catch fallback
  out = out.replace(
    'function n(e,t){let r=e.call().toString(),n=(0,i.o)(`return ${r}`,"(function proxy)",t.context,t.meta);e.return(e.fn(n)())}',
    `function n(e,t){let o=e.call(),r=o.toString();if(!${EVAL_PROXY_SENSITIVE_RE}.test(r)){e.return(o);return}try{let n=(0,i.o)(\`return \${r}\`,"(function proxy)",t.context,t.meta);e.return(e.fn(n)())}catch{e.return(o)}}`
  );

  // 4. Guard logger fmt() when Error.stackTraceLimit <= 3 or stack has <= 3 frames
  out = out.replace(
    't[e].getFunctionName()&&(r+=`${t[e].getFunctionName()} -> `+r);return r+(t[0].getFunctionName()||"Anonymous")',
    't[e]?.getFunctionName()&&(r+=`${t[e]?.getFunctionName()} -> `+r);return r+(t[0]?.getFunctionName()||"Anonymous")'
  );

  // 5. Guard direct eval proxy: skip oxc WASM on non-proxy eval probes (e.g. YouTube syntax checks) and catch parse/WASM errors
  out = out.replace(
    'value:function(t){return(e.box.instanceof(t,"TrustedScript")&&(t=(0,n.Qf)(t)),"string"!=typeof t)?t:(0,i.o)(t,"(direct eval proxy)",e.context,e.meta)}',
    `value:function(t){if(e.box.instanceof(t,"TrustedScript")&&(t=(0,n.Qf)(t)),"string"!=typeof t)return t;if(!${EVAL_PROXY_SENSITIVE_RE}.test(t))return t;try{return(0,i.o)(t,"(direct eval proxy)",e.context,e.meta)}catch{return t}}`
  );

  // 6. Guard indirect eval proxy identically
  out = out.replace(
    'return(e.box.instanceof(a,"TrustedScript")&&(a=(0,n.Qf)(a)),"string"!=typeof a)?a:t((0,i.o)(a,"(indirect eval proxy)",e.context,e.meta))',
    `if(e.box.instanceof(a,"TrustedScript")&&(a=(0,n.Qf)(a)),"string"!=typeof a)return a;let u=a;if(${EVAL_PROXY_SENSITIVE_RE}.test(a)){try{u=(0,i.o)(a,"(indirect eval proxy)",e.context,e.meta)}catch{u=a}}return t(u)`
  );

  // 7. Allow resetting poisoned oxc WASM instance after Rust panics/RuntimeError and cache WebAssembly.Module compilation
  out = out.replace(
    'function x(e){if(void 0!==i)return i;',
    'function x(e){if(e?.reset){i=void 0;g=null;o=null;if(!e.module)return}if(void 0!==i)return i;'
  );

  out = out.replace(
    'let l="\\0asm".split("").map(e=>e.charCodeAt(0)),c=[];',
    'let l="\\0asm".split("").map(e=>e.charCodeAt(0)),c=[],__sjMod;'
  );

  out = out.replace(
    '(0,n.QR)({module:new WebAssembly.Module(i)});',
    '(0,n.QR)({module:__sjMod||(__sjMod=new WebAssembly.Module(i))});'
  );

  out = out.replace(
    'r={rewriter:new n.LW,inUse:!1},c.push(r)):r=c[A],r.inUse=!0,[r.rewriter,()=>r.inUse=!1]',
    'r={rewriter:new n.LW,inUse:!1},c.push(r)):r=c[A],r.inUse=!0,[r.rewriter,(e,f)=>{if(e){let e=c.indexOf(r);-1!==e&&c.splice(e,1);if(f){c.length=0;(0,n.QR)({reset:!0})}}else r.inUse=!1}]'
  );

  // 8. Evict poisoned Rewriter / reset WASM on panic in rewrite_js/rewrite_js_bytes and return original JS safely (scramjet.js)
  out = out.replace(
    'try{let n,c=(0,o.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:d,errors:p}=n;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:d,map:g,errors:p}}finally{c()}',
    'let d=!1,f=!1;try{let n,c=(0,o.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:p,errors:m}=n;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:p,map:g,errors:m}}catch(err){d=!0;f=(typeof WebAssembly!=="undefined"&&err instanceof WebAssembly.RuntimeError)||/unreachable|out of bounds|recursive use/i.test(String(err));return{js:e,tag:"",map:null,errors:[]}}finally{c(d,f)}'
  );

  // Same rewrite_js/rewrite_js_bytes patch for scramjet.mjs (uses s.wU / o.time / s.hS)
  out = out.replace(
    'try{let n,c=(0,s.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&o.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:d,errors:p}=n;return{js:"string"==typeof e?(0,s.hS)(u):u,tag:d,map:g,errors:p}}finally{c()}',
    'let d=!1,f=!1;try{let n,c=(0,s.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&o.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:p,errors:m}=n;return{js:"string"==typeof e?(0,s.hS)(u):u,tag:p,map:g,errors:m}}catch(err){d=!0;f=(typeof WebAssembly!=="undefined"&&err instanceof WebAssembly.RuntimeError)||/unreachable|out of bounds|recursive use/i.test(String(err));return{js:e,tag:"",map:null,errors:[]}}finally{c(d,f)}'
  );

  // 9. Never let logger warnings or missing base/origin inside rewriteJs catch block crash allowInvalidJs fallback (scramjet.js & scramjet.mjs)
  out = out.replace(
    'catch(a){if(s.warn("failed rewriting js for",t||"(unknown)",a.message,"string"!=typeof e?(0,o.hS)(e):e),(0,i.U5)("allowInvalidJs",r,n.base))return e;throw a}',
    'catch(a){try{t!=="(direct eval proxy)"&&t!=="(indirect eval proxy)"&&s.warn("failed rewriting js for",t||"(unknown)",a?.message||a,"string"!=typeof e?(0,o.hS)(e):e)}catch{}if((0,i.U5)("allowInvalidJs",r,n?.base||n?.origin))return e;throw a}'
  );
  out = out.replace(
    'catch(a){if(o.warn("failed rewriting js for",t||"(unknown)",a.message,"string"!=typeof e?(0,s.hS)(e):e),(0,i.U5)("allowInvalidJs",r,n.base))return e;throw a}',
    'catch(a){try{t!=="(direct eval proxy)"&&t!=="(indirect eval proxy)"&&o.warn("failed rewriting js for",t||"(unknown)",a?.message||a,"string"!=typeof e?(0,s.hS)(e):e)}catch{}if((0,i.U5)("allowInvalidJs",r,n?.base||n?.origin))return e;throw a}'
  );

  return out;
}

export function patchScramjetControllerApiJs(code: string): string {
  if (!code || typeof code !== 'string') return code;
  let out = code;
  // Ensure controller default flags disable sourcemaps and enable allowInvalidJs + allowFailedIntercepts
  out = out.replace(
    'flags:{...i.sb.flags,allowFailedIntercepts:!0}',
    'flags:{...i.sb.flags,sourcemaps:!1,allowInvalidJs:!0,allowFailedIntercepts:!0}'
  );
  // Preserve controller defaults instead of letting base defaultConfig overwrite them
  out = out.replace('this.scramjetConfig=$(l,i.sb)', 'this.scramjetConfig=$(i.sb,l)');
  return out;
}
