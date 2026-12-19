const EVAL_PROXY_SENSITIVE_RE =
  '/\\b(?:location|top|parent|frameElement|document|cookie|window|self|globalThis|postMessage|eval|import|origin|Function|history|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|Worker|SharedWorker|ServiceWorker|navigator|open|href)\\b/';

export function patchScramjetRuntimeJs(code: string): string {
  if (!code || typeof code !== 'string') return code;
  
  // Patch log when first time in app
  if (typeof window !== 'undefined' && !sessionStorage.getItem('scramjet_initialized')) {
  console.log('%c🔥 Scramjet Runtime Initialized', 'color: #ff6b35; font-weight: bold; font-size: 14px;');
  console.log('%cWelcome to Melted - Your AI-powered creative studio', 'color: #a8dadc; font-style: italic;');
  sessionStorage.setItem('scramjet_initialized', 'true');
  }
  
  let out = code;

  // 0a. Inject anti-bot bypass & webdriver spoofing into runtime environment
  out =
    `(function(){try{Object.defineProperty(navigator,'webdriver',{get:()=>undefined,configurable:true});if(!navigator.plugins||navigator.plugins.length===0){Object.defineProperty(navigator,'plugins',{get:()=>[{name:'PDF Viewer',filename:'internal-pdf-viewer',description:'Portable Document Format'},{name:'Chrome PDF Viewer',filename:'internal-pdf-viewer',description:'Portable Document Format'}],configurable:true});}if(!window.chrome){window.chrome={runtime:{},loadTimes:()=>({}),csi:()=>({}),app:{isInstalled:false}};}try{Object.defineProperty(navigator,'languages',{get:()=>['en-US','en'],configurable:true});}catch(e){}}catch(e){}})();\n` +
    out;

  // 0. Ensure safe runtime defaults: disable heavy WASM sourcemaps and enable allowInvalidJs
  out = out.replace(
    'sourcemaps:!0,destructureRewrites:!0,allowInvalidJs:!0,debugTrampolines:!1,allowFailedIntercepts:!1',
    'sourcemaps:!1,destructureRewrites:!0,allowInvalidJs:!0,debugTrampolines:!1,allowFailedIntercepts:!0'
  );
  out = out.replace(
    'cleanErrors:!0,sourcemaps:!0,destructureRewrites:!0,allowInvalidJs:!0,debugTrampolines:!1',
    'cleanErrors:!1,sourcemaps:!1,destructureRewrites:!0,allowInvalidJs:!0,debugTrampolines:!1'
  );

  // 0b. Replace ES2025 inline pattern modifiers `(?i:url)` with standard `/.../i` / `/.../gmi` so all JS engines can parse scramjet.js cleanly
  out = out.replace('let a=/(?i:url)\\(|@import/;', 'let a=/url\\(|@import/i;');
  out = out.replace(
    '/(?i:url)\\((?:\\s*"((?:\\\\.|[^"])+)"\\s*|\\s*\'((?:\\\\.|[^\'])+)\'\\s*|((?!\\s*[\'"])(?!\\s*\\))(?:\\\\.|[^)])+?))\\)/gm',
    '/url\\((?:\\s*"((?:\\\\.|[^"])+)"\\s*|\\s*\'((?:\\\\.|[^\'])+)\'\\s*|((?!\\s*[\'"])(?!\\s*\\))(?:\\\\.|[^)])+?))\\)/gmi'
  );
  out = out.replace(
    '/@import\\s+((?i:url)\\s*?\\(.{0,9999}?\\)|[\'"].{0,9999}?[\'"]|.{0,9999}?)($|\\s|;)/gm',
    '/@import\\s+(url\\s*?\\(.{0,9999}?\\)|[\'"].{0,9999}?[\'"]|.{0,9999}?)($|\\s|;)/gmi'
  );

  // 1. Guard Proxy prepareStackTrace against empty CallSite arrays and null filenames
  out = out.replace(
    't[0].getFileName()&&!t[0].getFileName().startsWith',
    't[0]?.getFileName()&&!t[0]?.getFileName().startsWith'
  );
  out = out.replace(
    'e.config.maskedfiles.some(e=>o.endsWith(e))',
    'e.config.maskedfiles.some(e=>o?.endsWith?.(e))'
  );
  out = out.replace(
    'e.config.maskedfiles.some(e=>s.endsWith(e))',
    'e.config.maskedfiles.some(e=>s?.endsWith?.(e))'
  );

  // 2. Ensure allowFailedIntercepts catches internal Scramjet hook errors on both apply AND construct (scramjet.js & scramjet.mjs)
  out = out.replace(
    'return(r.construct(a),o)?n:s(a.fn,a.args,a.newTarget)',
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts")){try{r.construct(a)}catch(e){if(o)throw e}return o?n:s(a.fn,a.args,a.newTarget)}return(r.construct(a),o)?n:s(a.fn,a.args,a.newTarget)'
  );
  out = out.replace(
    'return(r.construct(a),s)?n:o(a.fn,a.args,a.newTarget)',
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts")){try{r.construct(a)}catch(e){if(s)throw e}return s?n:o(a.fn,a.args,a.newTarget)}return(r.construct(a),s)?n:o(a.fn,a.args,a.newTarget)'
  );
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
    'function n(e,t){let o=e.call().toString(),n=(0,i.o)(`return ${r}`,"(function proxy)",t.context,t.meta);e.return(e.fn(n)())}',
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

  // 7. Reset poisoned OR bloated (>16 MB linear memory) oxc WASM instance cleanly while preserving compiled WebAssembly.Module cache,
  //    AND isolate FinalizationRegistry + Rewriter pointers with a WASM generation counter so GC after reset NEVER frees pointers in a new instance.
  //    v3 (scramjet@3.0.0-alpha.1): `s=null;function o()`, `n` exports, `y` Rewriter class, `S`/`I`/`C` init.
  out = out.replace(
    'let s=null;function o(){return(null===s||0===s.byteLength)&&(s=new Uint8Array(n.memory.buffer)),s}',
    'let __sjGen=0,s=null;function o(){return(null===s||0===s.byteLength||s.buffer!==n.memory.buffer)&&(s=new Uint8Array(n.memory.buffer)),s}'
  );
  out = out.replace(
    'let o=null;function s(){return(null===o||0===o.byteLength)&&(o=new Uint8Array(i.memory.buffer)),o}',
    'let __sjGen=0,o=null;function s(){return(null===o||0===o.byteLength||o.buffer!==i.memory.buffer)&&(o=new Uint8Array(i.memory.buffer)),o}'
  );
  out = out.replace(
    'let s=null;function o(){return(null===s||0===s.byteLength)&&(s=new Uint8Array(i.memory.buffer)),s}',
    'let __sjGen=0,s=null;function o(){return(null===s||0===s.byteLength||s.buffer!==i.memory.buffer)&&(s=new Uint8Array(i.memory.buffer)),s}'
  );

  out = out.replace(
    'let m="undefined"==typeof FinalizationRegistry?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(e=>n.__wbg_rewriter_free(e>>>0,1));class y{__destroy_into_raw(){let e=this.__wbg_ptr;return this.__wbg_ptr=0,m.unregister(this),e}free(){let e=this.__destroy_into_raw();n.__wbg_rewriter_free(e,0)}rewrite_js(e,t,r,i,s,o,a){let l=d(i,n.__wbindgen_malloc,n.__wbindgen_realloc),c=u,h=d(s,n.__wbindgen_malloc,n.__wbindgen_realloc),f=u,A=d(o,n.__wbindgen_malloc,n.__wbindgen_realloc),g=u,m=n.rewriter_rewrite_js(this.__wbg_ptr,e,t,r,l,c,h,f,A,g,a);if(m[2])throw p(m[1]);return p(m[0])}rewrite_js_bytes(e,t,r,i,s,a,l){let c,h=(c=(0,n.__wbindgen_malloc)(+i.length,1)>>>0,o().set(i,c/1),u=i.length,c),f=u,A=d(s,n.__wbindgen_malloc,n.__wbindgen_realloc),g=u,m=d(a,n.__wbindgen_malloc,n.__wbindgen_realloc),y=u,b=n.rewriter_rewrite_js_bytes(this.__wbg_ptr,e,t,r,h,f,A,g,m,y,l);if(b[2])throw p(b[1]);return p(b[0])}constructor(){const e=n.rewriter_new();if(e[2])throw p(e[1]);return this.__wbg_ptr=e[0]>>>0,m.register(this,this.__wbg_ptr,this),this}}',
    'let m="undefined"==typeof FinalizationRegistry?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(e=>{if(e&&e.gen===__sjGen&&e.exp===n&&n){try{n.__wbg_rewriter_free(e.ptr>>>0,1)}catch{}}});class y{__destroy_into_raw(){let e=this.__wbg_ptr;return this.__wbg_ptr=0,m.unregister(this),e}free(){let e=this.__destroy_into_raw();if(e&&this.__wasm_gen===__sjGen&&this.__wasm_exp===n&&n){try{n.__wbg_rewriter_free(e,0)}catch{}}}rewrite_js(e,t,r,i,s,o,a){if(!this.__wbg_ptr||this.__wasm_gen!==__sjGen||this.__wasm_exp!==n)throw new Error("Stale Rewriter");let l=d(i,n.__wbindgen_malloc,n.__wbindgen_realloc),c=u,h=d(s,n.__wbindgen_malloc,n.__wbindgen_realloc),f=u,A=d(o,n.__wbindgen_malloc,n.__wbindgen_realloc),g=u,m=n.rewriter_rewrite_js(this.__wbg_ptr,e,t,r,l,c,h,f,A,g,a);if(m[2])throw p(m[1]);return p(m[0])}rewrite_js_bytes(e,t,r,i,s,a,l){if(!this.__wbg_ptr||this.__wasm_gen!==__sjGen||this.__wasm_exp!==n)throw new Error("Stale Rewriter");let c,h=(c=(0,n.__wbindgen_malloc)(+i.length,1)>>>0,o().set(i,c/1),u=i.length,c),f=u,A=d(s,n.__wbindgen_malloc,n.__wbindgen_realloc),g=u,m=d(a,n.__wbindgen_malloc,n.__wbindgen_realloc),y=u,b=n.rewriter_rewrite_js_bytes(this.__wbg_ptr,e,t,r,h,f,A,g,m,y,l);if(b[2])throw p(b[1]);return p(b[0])}constructor(){const e=n.rewriter_new();if(e[2])throw p(e[1]);return this.__wbg_ptr=e[0]>>>0,this.__wasm_gen=__sjGen,this.__wasm_exp=n,m.register(this,{ptr:this.__wbg_ptr,gen:__sjGen,exp:n},this),this}}'
  );
  out = out.replace(
    'let m="undefined"==typeof FinalizationRegistry?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(e=>i.__wbg_rewriter_free(e>>>0,1));class w{__destroy_into_raw(){let e=this.__wbg_ptr;return this.__wbg_ptr=0,m.unregister(this),e}free(){let e=this.__destroy_into_raw();i.__wbg_rewriter_free(e,0)}rewrite_js(e,t,r,n,o,s,a){let A=u(n,i.__wbindgen_malloc,i.__wbindgen_realloc),l=c,h=u(o,i.__wbindgen_malloc,i.__wbindgen_realloc),g=c,d=u(s,i.__wbindgen_malloc,i.__wbindgen_realloc),p=c,m=i.rewriter_rewrite_js(this.__wbg_ptr,e,t,r,A,l,h,g,d,p,a);if(m[2])throw f(m[1]);return f(m[0])}rewrite_js_bytes(e,t,r,n,o,a,A){let l,h=(l=(0,i.__wbindgen_malloc)(+n.length,1)>>>0,s().set(n,l/1),c=n.length,l),g=c,d=u(o,i.__wbindgen_malloc,i.__wbindgen_realloc),p=c,m=u(a,i.__wbindgen_malloc,i.__wbindgen_realloc),w=c,y=i.rewriter_rewrite_js_bytes(this.__wbg_ptr,e,t,r,h,g,d,p,m,w,A);if(y[2])throw f(y[1]);return f(y[0])}constructor(){const e=i.rewriter_new();if(e[2])throw f(e[1]);return this.__wbg_ptr=e[0]>>>0,m.register(this,this.__wbg_ptr,this),this}}',
    'let m="undefined"==typeof FinalizationRegistry?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(e=>{if(e&&e.gen===__sjGen&&e.exp===i&&i){try{i.__wbg_rewriter_free(e.ptr>>>0,1)}catch{}}});class w{__destroy_into_raw(){let e=this.__wbg_ptr;return this.__wbg_ptr=0,m.unregister(this),e}free(){let e=this.__destroy_into_raw();if(e&&this.__wasm_gen===__sjGen&&this.__wasm_exp===i&&i){try{i.__wbg_rewriter_free(e,0)}catch{}}}rewrite_js(e,t,r,n,o,s,a){if(!this.__wbg_ptr||this.__wasm_gen!==__sjGen||this.__wasm_exp!==i)throw new Error("Stale Rewriter");let A=u(n,i.__wbindgen_malloc,i.__wbindgen_realloc),l=c,h=u(o,i.__wbindgen_malloc,i.__wbindgen_realloc),g=c,d=u(s,i.__wbindgen_malloc,i.__wbindgen_realloc),p=c,m=i.rewriter_rewrite_js(this.__wbg_ptr,e,t,r,A,l,h,g,d,p,a);if(m[2])throw f(m[1]);return f(m[0])}rewrite_js_bytes(e,t,r,n,o,a,A){if(!this.__wbg_ptr||this.__wasm_gen!==__sjGen||this.__wasm_exp!==i)throw new Error("Stale Rewriter");let l,h=(l=(0,i.__wbindgen_malloc)(+n.length,1)>>>0,s().set(n,l/1),c=n.length,l),g=c,d=u(o,i.__wbindgen_malloc,i.__wbindgen_realloc),p=c,m=u(a,i.__wbindgen_malloc,i.__wbindgen_realloc),w=c,y=i.rewriter_rewrite_js_bytes(this.__wbg_ptr,e,t,r,h,g,d,p,m,w,A);if(y[2])throw f(y[1]);return f(y[0])}constructor(){const e=i.rewriter_new();if(e[2])throw f(e[1]);return this.__wbg_ptr=e[0]>>>0,this.__wasm_gen=__sjGen,this.__wasm_exp=i,m.register(this,{ptr:this.__wbg_ptr,gen:__sjGen,exp:i},this),this}}'
  );
  out = out.replace(
    'let m="undefined"==typeof FinalizationRegistry?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(e=>i.__wbg_rewriter_free(e>>>0,1));class w{__destroy_into_raw(){let e=this.__wbg_ptr;return this.__wbg_ptr=0,m.unregister(this),e}free(){let e=this.__destroy_into_raw();i.__wbg_rewriter_free(e,0)}rewrite_js(e,t,r,n,s,o,a){let A=u(n,i.__wbindgen_malloc,i.__wbindgen_realloc),l=c,h=u(s,i.__wbindgen_malloc,i.__wbindgen_realloc),g=c,d=u(o,i.__wbindgen_malloc,i.__wbindgen_realloc),p=c,m=i.rewriter_rewrite_js(this.__wbg_ptr,e,t,r,A,l,h,g,d,p,a);if(m[2])throw f(m[1]);return f(m[0])}rewrite_js_bytes(e,t,r,n,s,a,A){let l,h=(l=(0,i.__wbindgen_malloc)(+n.length,1)>>>0,o().set(n,l/1),c=n.length,l),g=c,d=u(s,i.__wbindgen_malloc,i.__wbindgen_realloc),p=c,m=u(a,i.__wbindgen_malloc,i.__wbindgen_realloc),w=c,b=i.rewriter_rewrite_js_bytes(this.__wbg_ptr,e,t,r,h,g,d,p,m,w,A);if(b[2])throw f(b[1]);return f(b[0])}constructor(){let e=i.rewriter_new();if(e[2])throw f(e[1]);return this.__wbg_ptr=e[0]>>>0,m.register(this,this.__wbg_ptr,this),this}}',
    'let m="undefined"==typeof FinalizationRegistry?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(e=>{if(e&&e.gen===__sjGen&&e.exp===i&&i){try{i.__wbg_rewriter_free(e.ptr>>>0,1)}catch{}}});class w{__destroy_into_raw(){let e=this.__wbg_ptr;return this.__wbg_ptr=0,m.unregister(this),e}free(){let e=this.__destroy_into_raw();if(e&&this.__wasm_gen===__sjGen&&this.__wasm_exp===i&&i){try{i.__wbg_rewriter_free(e,0)}catch{}}}rewrite_js(e,t,r,n,s,o,a){if(!this.__wbg_ptr||this.__wasm_gen!==__sjGen||this.__wasm_exp!==i)throw new Error("Stale Rewriter");let A=u(n,i.__wbindgen_malloc,i.__wbindgen_realloc),l=c,h=u(s,i.__wbindgen_malloc,i.__wbindgen_realloc),g=c,d=u(o,i.__wbindgen_malloc,i.__wbindgen_realloc),p=c,m=i.rewriter_rewrite_js(this.__wbg_ptr,e,t,r,A,l,h,g,d,p,a);if(m[2])throw f(m[1]);return f(m[0])}rewrite_js_bytes(e,t,r,n,s,a,A){if(!this.__wbg_ptr||this.__wasm_gen!==__sjGen||this.__wasm_exp!==i)throw new Error("Stale Rewriter");let l,h=(l=(0,i.__wbindgen_malloc)(+n.length,1)>>>0,o().set(n,l/1),c=n.length,l),g=c,d=u(s,i.__wbindgen_malloc,i.__wbindgen_realloc),p=c,m=u(a,i.__wbindgen_malloc,i.__wbindgen_realloc),w=c,b=i.rewriter_rewrite_js_bytes(this.__wbg_ptr,e,t,r,h,g,d,p,m,w,A);if(b[2])throw f(b[1]);return f(b[0])}constructor(){let e=i.rewriter_new();if(e[2])throw f(e[1]);return this.__wbg_ptr=e[0]>>>0,this.__wasm_gen=__sjGen,this.__wasm_exp=i,m.register(this,{ptr:this.__wbg_ptr,gen:__sjGen,exp:i},this),this}}'
  );

  // Guard non-p() wasm-bindgen imports so invalid origin/UTF-16 surrogates never abort WASM
  out = out.replace(
    'e.wbg.__wbg_encodeURIComponent_eb634fe3333c48d2=function(e,t){return encodeURIComponent(c(e,t))}',
    'e.wbg.__wbg_encodeURIComponent_eb634fe3333c48d2=function(e,t){let s=c(e,t);try{return encodeURIComponent(s)}catch{try{return encodeURI(s)}catch{return s}}}'
  );
  out = out.replace(
    'e.wbg.__wbg_origin_af09d36f59ea0c32=function(e,t){let r=d(t.origin,n.__wbindgen_malloc,n.__wbindgen_realloc),i=u;A().setInt32(e+4,i,!0),A().setInt32(e+0,r,!0)}',
    'e.wbg.__wbg_origin_af09d36f59ea0c32=function(e,t){let r=d(String(t?.origin||""),n.__wbindgen_malloc,n.__wbindgen_realloc),i=u;A().setInt32(e+4,i,!0),A().setInt32(e+0,r,!0)}'
  );
  out = out.replace(
    'e.wbg.__wbg_encodeURIComponent_eb634fe3333c48d2=function(e,t){return encodeURIComponent(l(e,t))}',
    'e.wbg.__wbg_encodeURIComponent_eb634fe3333c48d2=function(e,t){let s=l(e,t);try{return encodeURIComponent(s)}catch{try{return encodeURI(s)}catch{return s}}}'
  );
  out = out.replace(
    'e.wbg.__wbg_origin_af09d36f59ea0c32=function(e,t){let r=u(t.origin,i.__wbindgen_malloc,i.__wbindgen_realloc),n=c;d().setInt32(e+4,n,!0),d().setInt32(e+0,r,!0)}',
    'e.wbg.__wbg_origin_af09d36f59ea0c32=function(e,t){let r=u(String(t?.origin||""),i.__wbindgen_malloc,i.__wbindgen_realloc),n=c;d().setInt32(e+4,n,!0),d().setInt32(e+0,r,!0)}'
  );

  out = out.replace(
    'function S(e,t){return n=e.exports,C.__wbindgen_wasm_module=t,f=null,s=null,n.__wbindgen_start(),n}function I(e){if(void 0!==n)return n;',
    'function S(e,t){return __sjGen++,n=e.exports,C.__wbindgen_wasm_module=t,f=null,s=null,n.__wbindgen_start(),n}function I(e){if(e?.reset){__sjGen++,n=void 0,f=null,s=null;if(!e.module)return}if(void 0!==n)return n;'
  );
  out = out.replace(
    'function C(e,t){return i=e.exports,S.__wbindgen_wasm_module=t,g=null,o=null,i.__wbindgen_start(),i}function x(e){if(void 0!==i)return i;',
    'function C(e,t){return __sjGen++,i=e.exports,S.__wbindgen_wasm_module=t,g=null,o=null,i.__wbindgen_start(),i}function x(e){if(e?.reset){__sjGen++,i=void 0,g=null,o=null;if(!e.module)return}if(void 0!==i)return i;'
  );
  out = out.replace(
    'function C(e,t){return i=e.exports,S.__wbindgen_wasm_module=t,g=null,s=null,i.__wbindgen_start(),i}function x(e){if(void 0!==i)return i;',
    'function C(e,t){return __sjGen++,i=e.exports,S.__wbindgen_wasm_module=t,g=null,s=null,i.__wbindgen_start(),i}function x(e){if(e?.reset){__sjGen++,i=void 0,g=null,s=null;if(!e.module)return}if(void 0!==i)return i;'
  );

  out = out.replace(
    'let c="\\0asm".split("").map(e=>e.charCodeAt(0)),u=[];',
    'let c="\\0asm".split("").map(e=>e.charCodeAt(0)),u=[],__sjMod;'
  );
  out = out.replace(
    'let l="\\0asm".split("").map(e=>e.charCodeAt(0)),c=[];',
    'let l="\\0asm".split("").map(e=>e.charCodeAt(0)),c=[],__sjMod;'
  );

  out = out.replace(
    '(0,i.QR)({module:new o.cu(n)});let l=u.findIndex(e=>!e.inUse),h=u.length;return -1===l?((0,s.U5)("rewriterLogs",e)&&a.log(`creating new rewriter, ${h} rewriters made already`),r={rewriter:new i.LW,inUse:!1},u.push(r)):r=u[l],r.inUse=!0,[r.rewriter,()=>r.inUse=!1]',
    'let __wm=(0,i.QR)({module:__sjMod||(__sjMod=new o.cu(n))});if(!u.some(x=>x.inUse)&&(__wm?.memory?.buffer?.byteLength||0)>16777216){for(let x of u){try{x.rewriter.free()}catch{}}u.length=0;(0,i.QR)({reset:!0});__wm=(0,i.QR)({module:__sjMod})}let l=u.findIndex(e=>!e.inUse),h=u.length;if(-1===l){(0,s.U5)("rewriterLogs",e)&&a.log(`creating new rewriter, ${h} rewriters made already`);try{r={rewriter:new i.LW,inUse:!1}}catch{for(let x of u){try{x.rewriter.free()}catch{}}u.length=0;(0,i.QR)({reset:!0});__wm=(0,i.QR)({module:__sjMod});r={rewriter:new i.LW,inUse:!1}}u.push(r)}else r=u[l];return r.inUse=!0,[r.rewriter,(e,f)=>{if(e){let k=u.indexOf(r);-1!==k&&u.splice(k,1);if(f){for(let x of u){try{x.rewriter.free()}catch{}}u.length=0;try{r.rewriter.free()}catch{}(0,i.QR)({reset:!0})}else{try{r.rewriter.free()}catch{}}}else{let k=u.indexOf(r);if(k>0){u.splice(k,1);try{r.rewriter.free()}catch{}}else r.inUse=!1;try{if(!u.some(x=>x.inUse)&&(__wm?.memory?.buffer?.byteLength||0)>16777216){for(let x of u){try{x.rewriter.free()}catch{}}u.length=0;(0,i.QR)({reset:!0})}}catch{}}}]'
  );
  out = out.replace(
    '(0,n.QR)({module:new WebAssembly.Module(i)});let A=c.findIndex(e=>!e.inUse),h=c.length;return -1===A?((0,o.U5)("rewriterLogs",e,t.base)&&a.log(`creating new rewriter, ${h} rewriters made already`),r={rewriter:new n.LW,inUse:!1},c.push(r)):r=c[A],r.inUse=!0,[r.rewriter,()=>r.inUse=!1]',
    'let __wm=(0,n.QR)({module:__sjMod||(__sjMod=new WebAssembly.Module(i))});if(!c.some(x=>x.inUse)&&(__wm?.memory?.buffer?.byteLength||0)>16777216){for(let x of c){try{x.rewriter.free()}catch{}}c.length=0;(0,n.QR)({reset:!0});__wm=(0,n.QR)({module:__sjMod})}let A=c.findIndex(e=>!e.inUse),h=c.length;if(-1===A){(0,o.U5)("rewriterLogs",e,t.base)&&a.log(`creating new rewriter, ${h} rewriters made already`);try{r={rewriter:new n.LW,inUse:!1}}catch{for(let x of c){try{x.rewriter.free()}catch{}}c.length=0;(0,n.QR)({reset:!0});__wm=(0,n.QR)({module:__sjMod});r={rewriter:new n.LW,inUse:!1}}c.push(r)}else r=c[A];return r.inUse=!0,[r.rewriter,(e,f)=>{if(e){let i=c.indexOf(r);-1!==i&&c.splice(i,1);if(f){for(let x of c){try{x.rewriter.free()}catch{}}c.length=0;try{r.rewriter.free()}catch{}(0,n.QR)({reset:!0})}else{try{r.rewriter.free()}catch{}}}else{let i=c.indexOf(r);if(i>0){c.splice(i,1);try{r.rewriter.free()}catch{}}else r.inUse=!1;try{if(!c.some(x=>x.inUse)&&(__wm?.memory?.buffer?.byteLength||0)>16777216){for(let x of c){try{x.rewriter.free()}catch{}}c.length=0;(0,n.QR)({reset:!0})}}catch{}}}]'
  );
  out = out.replace(
    '(0,n.QR)({module:new WebAssembly.Module(i)});let A=c.findIndex(e=>!e.inUse),h=c.length;return -1===A?((0,s.U5)("rewriterLogs",e,t.base)&&a.log(`creating new rewriter, ${h} rewriters made already`),r={rewriter:new n.LW,inUse:!1},c.push(r)):r=c[A],r.inUse=!0,[r.rewriter,()=>r.inUse=!1]',
    'let __wm=(0,n.QR)({module:__sjMod||(__sjMod=new WebAssembly.Module(i))});if(!c.some(x=>x.inUse)&&(__wm?.memory?.buffer?.byteLength||0)>16777216){for(let x of c){try{x.rewriter.free()}catch{}}c.length=0;(0,n.QR)({reset:!0});__wm=(0,n.QR)({module:__sjMod})}let A=c.findIndex(e=>!e.inUse),h=c.length;if(-1===A){(0,s.U5)("rewriterLogs",e,t.base)&&a.log(`creating new rewriter, ${h} rewriters made already`);try{r={rewriter:new n.LW,inUse:!1}}catch{for(let x of c){try{x.rewriter.free()}catch{}}c.length=0;(0,n.QR)({reset:!0});__wm=(0,n.QR)({module:__sjMod});r={rewriter:new n.LW,inUse:!1}}c.push(r)}else r=c[A];return r.inUse=!0,[r.rewriter,(e,f)=>{if(e){let i=c.indexOf(r);-1!==i&&c.splice(i,1);if(f){for(let x of c){try{x.rewriter.free()}catch{}}c.length=0;try{r.rewriter.free()}catch{}(0,n.QR)({reset:!0})}else{try{r.rewriter.free()}catch{}}}else{let i=c.indexOf(r);if(i>0){c.splice(i,1);try{r.rewriter.free()}catch{}}else r.inUse=!1;try{if(!c.some(x=>x.inUse)&&(__wm?.memory?.buffer?.byteLength||0)>16777216){for(let x of c){try{x.rewriter.free()}catch{}}c.length=0;(0,n.QR)({reset:!0})}}catch{}}}]'
  );

  // 8. Guard rewrite_js/rewrite_js_bytes inside try/catch (including getRewriter allocation & huge payload stack-overflow bypass),
  //    reset poisoned WASM cleanly, and always return valid {js,tag,map:[],errors:[]} fallback.
  out = out.replace(
    'let[A,g]=(0,i.n)(r,a),p={};for(let e of(0,s.BR)(r.config.flags))p[e]=(0,n.U5)(e,r);p.incumbency=(0,o.lm)(r),p.inlineSourcemap=d,p.scriptId=function(){let e=(0,s.kS)(new s.Vr(16)),t="";for(let r=0;r<16;r++)t+=c[e[r]>>4]+c[15&e[r]];return t}(),p.initiatorOrigin=a.initiatorOrigin??a.origin.origin,p.handlerPrelude=f;try{let i,o=(0,s.wU)(),c={...r.config.globals,prefix:r.prefix.pathname};i="string"==typeof e?A.rewrite_js(c,p,r.interface.codecEncode,e,a.base.href,t||"(unknown)",h):A.rewrite_js_bytes(c,p,r.interface.codecEncode,e,a.base.href,t||"(unknown)",h),(0,n.U5)("rewriterLogs",r)&&l.time(a,o,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:d,scramtag:f,errors:g}=i;return{js:"string"==typeof e?(0,s.hS)(u):u,tag:f,map:d,errors:g}}finally{g()}',
    'let __len="string"==typeof e?e.length:e?.byteLength||0;if(__len>2097152)return{js:e,tag:"",map:[],errors:[]};let A,g,__d=!1,__f=!1;try{[A,g]=(0,i.n)(r,a);let p={};for(let e of(0,s.BR)(r.config.flags))p[e]=(0,n.U5)(e,r);p.incumbency=(0,o.lm)(r),p.inlineSourcemap=d,p.scriptId=function(){let e=(0,s.kS)(new s.Vr(16)),t="";for(let r=0;r<16;r++)t+=c[e[r]>>4]+c[15&e[r]];return t}(),p.initiatorOrigin=a.initiatorOrigin??a.origin.origin,p.handlerPrelude=f;let k,T=(0,s.wU)(),C={...r.config.globals,prefix:r.prefix.pathname};k="string"==typeof e?A.rewrite_js(C,p,r.interface.codecEncode,e,a.base.href,t||"(unknown)",h):A.rewrite_js_bytes(C,p,r.interface.codecEncode,e,a.base.href,t||"(unknown)",h),(0,n.U5)("rewriterLogs",r)&&l.time(a,T,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:S,scramtag:I,errors:E}=k;return{js:"string"==typeof e?(0,s.hS)(u):u,tag:I,map:Array.isArray(S)?S:[],errors:E}}catch(err){__d=!0;__f=(typeof WebAssembly!=="undefined"&&err instanceof WebAssembly.RuntimeError)||/unreachable|out of bounds|recursive use|null function|table index|allocation|oom|stale rewriter/i.test(String(err));return{js:e,tag:"",map:[],errors:[]}}finally{g?.(__d,__f)}'
  );
  out = out.replace(
    'let[l,c]=(0,n.n)(r,a),h={};for(let e of(0,o.BR)(r.config.flags))h[e]=(0,i.U5)(e,r,a.base);try{let n,c=(0,o.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:d,errors:p}=n;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:d,map:g,errors:p}}finally{c()}',
    'let __len="string"==typeof e?e.length:e?.byteLength||0;if(__len>2097152)return{js:e,tag:"",map:[],errors:[]};let l,c,d=!1,f=!1;try{[l,c]=(0,n.n)(r,a);let h={};for(let e of(0,o.BR)(r.config.flags))h[e]=(0,i.U5)(e,r,a.base);let k,T=(0,o.wU)();k="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,T,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:p,errors:m}=k;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:p,map:Array.isArray(g)?g:[],errors:m}}catch(err){d=!0;f=(typeof WebAssembly!=="undefined"&&err instanceof WebAssembly.RuntimeError)||/unreachable|out of bounds|recursive use|null function|table index|allocation|oom|stale rewriter/i.test(String(err));return{js:e,tag:"",map:[],errors:[]}}finally{c?.(d,f)}'
  );
  out = out.replace(
    'let[l,c]=(0,n.n)(r,a),h={};for(let e of(0,s.BR)(r.config.flags))h[e]=(0,i.U5)(e,r,a.base);try{let n,c=(0,s.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&o.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:d,errors:p}=n;return{js:"string"==typeof e?(0,s.hS)(u):u,tag:d,map:g,errors:p}}finally{c()}',
    'let __len="string"==typeof e?e.length:e?.byteLength||0;if(__len>2097152)return{js:e,tag:"",map:[],errors:[]};let l,c,d=!1,f=!1;try{[l,c]=(0,n.n)(r,a);let h={};for(let e of(0,s.BR)(r.config.flags))h[e]=(0,i.U5)(e,r,a.base);let k,T=(0,s.wU)();k="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&o.time(a,T,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:p,errors:m}=k;return{js:"string"==typeof e?(0,s.hS)(u):u,tag:p,map:Array.isArray(g)?g:[],errors:m}}catch(err){d=!0;f=(typeof WebAssembly!=="undefined"&&err instanceof WebAssembly.RuntimeError)||/unreachable|out of bounds|recursive use|null function|table index|allocation|oom|stale rewriter/i.test(String(err));return{js:e,tag:"",map:[],errors:[]}}finally{c?.(d,f)}'
  );

  // 9. Never let logger warnings or missing base/origin inside rewriteJs catch block crash allowInvalidJs fallback (scramjet.js & scramjet.mjs)
  out = out.replace(
    'catch(i){if(l.warn("failed rewriting js for",t||"(unknown)",i.message,"string"!=typeof e?(0,s.hS)(e):e),(0,n.U5)("allowInvalidJs",r))return e;throw i}',
    'catch(a){try{t!=="(direct eval proxy)"&&t!=="(indirect eval proxy)"&&t!=="(setTimeout string eval)"&&l.warn("failed rewriting js for",t||"(unknown)",a?.message||a,("string"!=typeof e?(0,s.hS)(e):e).slice(0,256))}catch{}if((0,n.U5)("allowInvalidJs",r))return e;throw a}'
  );
  out = out.replace(
    'catch(a){if(s.warn("failed rewriting js for",t||"(unknown)",a.message,"string"!=typeof e?(0,o.hS)(e):e),(0,i.U5)("allowInvalidJs",r,n.base))return e;throw a}',
    'catch(a){try{t!=="(direct eval proxy)"&&t!=="(indirect eval proxy)"&&t!=="(setTimeout string eval)"&&s.warn("failed rewriting js for",t||"(unknown)",a?.message||a,("string"!=typeof e?(0,o.hS)(e):e).slice(0,256))}catch{}if((0,i.U5)("allowInvalidJs",r,n?.base||n?.origin))return e;throw a}'
  );
  out = out.replace(
    'catch(a){if(o.warn("failed rewriting js for",t||"(unknown)",a.message,"string"!=typeof e?(0,s.hS)(e):e),(0,i.U5)("allowInvalidJs",r,n.base))return e;throw a}',
    'catch(a){try{t!=="(direct eval proxy)"&&t!=="(indirect eval proxy)"&&t!=="(setTimeout string eval)"&&o.warn("failed rewriting js for",t||"(unknown)",a?.message||a,("string"!=typeof e?(0,s.hS)(e):e).slice(0,256))}catch{}if((0,i.U5)("allowInvalidJs",r,n?.base||n?.origin))return e;throw a}'
  );

  // 10. Trim heavy V8 stack capture limit from 50 to 10
  out = out.replace('Error.stackTraceLimit=50', 'Error.stackTraceLimit=10');

  // 11. Guard 1762 MessageEvent (`null` data throws TypeError on `"in"`) and StorageEvent (`null` key on clear() throws TypeError on `.startsWith`)
  out = out.replace(
    'origin(){return i.iswindow?"object"==typeof this.data&&"$scramjet$origin"in this.data?this.data.$scramjet$origin:e.url.origin:""},data(){return"object"==typeof this.data&&"$scramjet$data"in this.data?this.data.$scramjet$data:this.data}},hashchange:{oldURL(){return e.unrewriteUrl(this.oldURL)},newURL(){return e.unrewriteUrl(this.newURL)}},storage:{_init(){return this.key.startsWith(e.url.host+"@")},key(){return this.key.substring(this.key.indexOf("@")+1)},url(){return e.unrewriteUrl(this.url)}}',
    'origin(){return i.iswindow?"object"==typeof this.data&&null!==this.data&&"$scramjet$origin"in this.data?this.data.$scramjet$origin:e.url.origin:""},data(){return"object"==typeof this.data&&null!==this.data&&"$scramjet$data"in this.data?this.data.$scramjet$data:this.data}},hashchange:{oldURL(){return e.unrewriteUrl(this.oldURL)},newURL(){return e.unrewriteUrl(this.newURL)}},storage:{_init(){return"string"==typeof this.key&&this.key.startsWith(e.url.host+"@")},key(){return"string"==typeof this.key?this.key.substring(this.key.indexOf("@")+1):this.key},url(){return e.unrewriteUrl(this.url)}}'
  );
  out = out.replace('if(a.isTrusted){let e=a.type;', 'if(a?.isTrusted){let e=a.type;');

  // 12. Optimize & guard 6771 window.postMessage WITHOUT compiling `new Function(...)` on every single call
  out = out.replace(
    'e.Proxy("window.postMessage",{apply(e){let{constructor:{constructor:t}}="object"==typeof e.args[0]&&null!==e.args[0]?e.args[0]:"object"==typeof e.args[2]&&null!==e.args[2]?e.args[2]:e.this&&s.POLLUTANT in e.this&&"object"==typeof e.this[s.POLLUTANT]&&null!==e.this[s.POLLUTANT]?e.this[s.POLLUTANT]:{},r=t("return globalThis")()[n.p],i=t("...args","this(...args)"),o="about:srcdoc"===r.url.href||"about:blank"===r.url.href;e.args[0]={$scramjet$messagetype:"window",$scramjet$origin:o?r.global.parent[n.p].url.origin:r.url.origin,$scramjet$data:e.args[0]},"string"==typeof e.args[1]&&(e.args[1]="*"),"object"==typeof e.args[1]&&(e.args[1].targetOrigin="*"),e.return(i.call(e.fn,...e.args))}})',
    'e.Proxy("window.postMessage",{apply(e){try{let r=globalThis[n.p];if(!r||!r.url)return;let o=r.url.origin;if("about:srcdoc"===r.url.href||"about:blank"===r.url.href){try{o=r.global.parent[n.p].url.origin||o}catch{}}e.args[0]={$scramjet$messagetype:"window",$scramjet$origin:o,$scramjet$data:e.args[0]},"string"==typeof e.args[1]&&(e.args[1]="*"),"object"==typeof e.args[1]&&null!==e.args[1]&&(e.args[1].targetOrigin="*"),e.return(e.call())}catch{try{e.return(e.call())}catch{}}}})'
  );
  out = out.replace(
    'e.Proxy("window.postMessage",{apply(e){let{constructor:{constructor:t}}="object"==typeof e.args[0]&&null!==e.args[0]?e.args[0]:"object"==typeof e.args[2]&&null!==e.args[2]?e.args[2]:e.this&&o.POLLUTANT in e.this&&"object"==typeof e.this[o.POLLUTANT]&&null!==e.this[o.POLLUTANT]?e.this[o.POLLUTANT]:{},r=t("return globalThis")()[n.p],i=t("...args","this(...args)"),s="about:srcdoc"===r.url.href||"about:blank"===r.url.href;e.args[0]={$scramjet$messagetype:"window",$scramjet$origin:s?r.global.parent[n.p].url.origin:r.url.origin,$scramjet$data:e.args[0]},"string"==typeof e.args[1]&&(e.args[1]="*"),"object"==typeof e.args[1]&&(e.args[1].targetOrigin="*"),e.return(i.call(e.fn,...e.args))}})',
    'e.Proxy("window.postMessage",{apply(e){try{let r=globalThis[n.p];if(!r||!r.url)return;let s=r.url.origin;if("about:srcdoc"===r.url.href||"about:blank"===r.url.href){try{s=r.global.parent[n.p].url.origin||s}catch{}}e.args[0]={$scramjet$messagetype:"window",$scramjet$origin:s,$scramjet$data:e.args[0]},"string"==typeof e.args[1]&&(e.args[1]="*"),"object"==typeof e.args[1]&&null!==e.args[1]&&(e.args[1].targetOrigin="*"),e.return(e.call())}catch{try{e.return(e.call())}catch{}}}})'
  );

  // 13. Guard 4355 setTimeout/setInterval string eval with null-check, sensitive regex fast-path, and try/catch
  out = out.replace(
    'e.Proxy(["setTimeout","setInterval"],{apply(t){if("function"!=typeof t.args[0]){let r=(0,n.Qf)(t.args[0]);t.args[0]=(0,i.o)(r,"(setTimeout string eval)",e.context,e.meta)}}})',
    `e.Proxy(["setTimeout","setInterval"],{apply(t){if("function"!=typeof t.args[0]&&null!=t.args[0]){let r=(0,n.Qf)(t.args[0]);if("string"==typeof r&&${EVAL_PROXY_SENSITIVE_RE}.test(r)){try{t.args[0]=(0,i.o)(r,"(setTimeout string eval)",e.context,e.meta)}catch{}}}}})`
  );

  // 14. Wrap uncaught DOM HTML/script/style/URL/History/Attribute traps in try/catch fallbacks
  out = out.replace(
    'if(e.box.instanceof(t.this,"HTMLScriptElement")&&(0,h.Kx)(c))i=(0,A.o)(l,"(anonymous script element)",e.context,e.meta,(0,h.g)(c)),e.natives.call("Element.prototype.setAttribute",t.this,"scramjet-attr-script-source-src",(0,o.i)((0,n.vh)(i)));else if(e.box.instanceof(t.this,"HTMLStyleElement"))i=(0,s.s)(l,e.context,e.meta);',
    'if(e.box.instanceof(t.this,"HTMLScriptElement")&&(0,h.Kx)(c)){try{i=(0,A.o)(l,"(anonymous script element)",e.context,e.meta,(0,h.g)(c)),e.natives.call("Element.prototype.setAttribute",t.this,"scramjet-attr-script-source-src",(0,o.i)((0,n.vh)(i)))}catch{i=l}}else if(e.box.instanceof(t.this,"HTMLStyleElement")){try{i=(0,s.s)(l,e.context,e.meta)}catch{i=l}}'
  );
  out = out.replace(
    'if(e.box.instanceof(t.this,"HTMLScriptElement")&&(0,h.Kx)(c))i=(0,A.o)(l,"(anonymous script element)",e.context,e.meta,(0,h.g)(c)),e.natives.call("Element.prototype.setAttribute",t.this,"scramjet-attr-script-source-src",(0,s.i)((0,n.vh)(i)));else if(e.box.instanceof(t.this,"HTMLStyleElement"))i=(0,o.s)(l,e.context,e.meta);',
    'if(e.box.instanceof(t.this,"HTMLScriptElement")&&(0,h.Kx)(c)){try{i=(0,A.o)(l,"(anonymous script element)",e.context,e.meta,(0,h.g)(c)),e.natives.call("Element.prototype.setAttribute",t.this,"scramjet-attr-script-source-src",(0,s.i)((0,n.vh)(i)))}catch{i=l}}else if(e.box.instanceof(t.this,"HTMLStyleElement")){try{i=(0,o.s)(l,e.context,e.meta)}catch{i=l}}'
  );

  out = out.replace(
    'let w=(t,r)=>{let i=e.box.instanceof(t,"HTMLScriptElement")?d(e,t):null;if(e.box.instanceof(t,"HTMLScriptElement")&&(0,h.Kx)(i)){let s=(0,A.o)(r,"(anonymous script element)",e.context,e.meta,(0,h.g)(i));return e.natives.call("Element.prototype.setAttribute",t,"scramjet-attr-script-source-src",(0,o.i)((0,n.vh)(r))),s}return e.box.instanceof(t,"HTMLStyleElement")?(0,s.s)(r,e.context,e.meta):r}',
    'let w=(t,r)=>{let i=e.box.instanceof(t,"HTMLScriptElement")?d(e,t):null;if(e.box.instanceof(t,"HTMLScriptElement")&&(0,h.Kx)(i)){try{let s=(0,A.o)(r,"(anonymous script element)",e.context,e.meta,(0,h.g)(i));return e.natives.call("Element.prototype.setAttribute",t,"scramjet-attr-script-source-src",(0,o.i)((0,n.vh)(r))),s}catch{return r}}if(e.box.instanceof(t,"HTMLStyleElement")){try{return(0,s.s)(r,e.context,e.meta)}catch{return r}}return r}'
  );
  out = out.replace(
    'let w=(t,r)=>{let i=e.box.instanceof(t,"HTMLScriptElement")?d(e,t):null;if(e.box.instanceof(t,"HTMLScriptElement")&&(0,h.Kx)(i)){let o=(0,A.o)(r,"(anonymous script element)",e.context,e.meta,(0,h.g)(i));return e.natives.call("Element.prototype.setAttribute",t,"scramjet-attr-script-source-src",(0,s.i)((0,n.vh)(r))),o}return e.box.instanceof(t,"HTMLStyleElement")?(0,o.s)(r,e.context,e.meta):r}',
    'let w=(t,r)=>{let i=e.box.instanceof(t,"HTMLScriptElement")?d(e,t):null;if(e.box.instanceof(t,"HTMLScriptElement")&&(0,h.Kx)(i)){try{let o=(0,A.o)(r,"(anonymous script element)",e.context,e.meta,(0,h.g)(i));return e.natives.call("Element.prototype.setAttribute",t,"scramjet-attr-script-source-src",(0,s.i)((0,n.vh)(r))),o}catch{return r}}if(e.box.instanceof(t,"HTMLStyleElement")){try{return(0,o.s)(r,e.context,e.meta)}catch{return r}}return r}'
  );

  out = out.replace(
    'e.Trap("Element.prototype.outerHTML",{set(t,r){let i=(0,n.Qf)(r);t.set((0,a.Qs)(i,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"set Element.prototype.outerHTML",foreignContext:g(e,t.this)}))},get:t=>(0,a.nK)(t.get(),g(e,t.this))}),e.Proxy("Element.prototype.setHTMLUnsafe",{apply(t){let r=(0,n.Qf)(t.args[0]);t.args[0]=(0,a.Qs)(r,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"set Element.prototype.setHTMLUnsafe",foreignContext:u(e,t.this)})}}),e.Proxy("Element.prototype.getHTML",{apply(e){e.return((0,a.nK)(e.call()))}}),e.Proxy("Element.prototype.insertAdjacentHTML",{apply(t){let r=(0,n.Qf)(t.args[1]);t.args[1]=(0,a.Qs)(r,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"set Element.prototype.insertAdjacentHTML",foreignContext:u(e,t.this)})}})',
    'e.Trap("Element.prototype.outerHTML",{set(t,r){let i=(0,n.Qf)(r),l=i;try{l=(0,a.Qs)(i,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"set Element.prototype.outerHTML",foreignContext:g(e,t.this)})}catch{l=i}t.set(l)},get(t){try{return(0,a.nK)(t.get(),g(e,t.this))}catch{return t.get()}}}),e.Proxy("Element.prototype.setHTMLUnsafe",{apply(t){let r=(0,n.Qf)(t.args[0]);try{t.args[0]=(0,a.Qs)(r,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"set Element.prototype.setHTMLUnsafe",foreignContext:u(e,t.this)})}catch{}}}),e.Proxy("Element.prototype.getHTML",{apply(e){try{e.return((0,a.nK)(e.call()))}catch{}}}),e.Proxy("Element.prototype.insertAdjacentHTML",{apply(t){let r=(0,n.Qf)(t.args[1]);try{t.args[1]=(0,a.Qs)(r,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"set Element.prototype.insertAdjacentHTML",foreignContext:u(e,t.this)})}catch{}}})'
  );

  out = out.replace(
    'e.Proxy("DOMParser.prototype.parseFromString",{apply(t){let r=(0,n.Qf)(t.args[0]),i=(0,n.Qf)(t.args[1]);(0,h.UV)(i)&&(t.args[0]=(0,a.Qs)(r,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"DOMParser.prototype.parseFromString"}))}})',
    'e.Proxy("DOMParser.prototype.parseFromString",{apply(t){let r=(0,n.Qf)(t.args[0]),i=(0,n.Qf)(t.args[1]);if((0,h.UV)(i)){try{t.args[0]=(0,a.Qs)(r,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"DOMParser.prototype.parseFromString"})}catch{}}}})'
  );

  out = out.replace(
    'e.Proxy("Range.prototype.createContextualFragment",{apply(t){let r,o,s=(0,n.Qf)(t.args[0]);t.args[0]=(0,i.Qs)(s,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"Range.prototype.createContextualFragment",foreignContext:(o=1===(r=t.this.startContainer).nodeType?r:r.parentElement)?e.box.instanceof(o,"SVGElement")?"svg":e.box.instanceof(o,"MathMLElement")?"math":"html":"html"})}})',
    'e.Proxy("Range.prototype.createContextualFragment",{apply(t){let r,o,s=(0,n.Qf)(t.args[0]);try{t.args[0]=(0,i.Qs)(s,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"Range.prototype.createContextualFragment",foreignContext:(o=1===(r=t.this.startContainer).nodeType?r:r.parentElement)?e.box.instanceof(o,"SVGElement")?"svg":e.box.instanceof(o,"MathMLElement")?"math":"html":"html"})}catch{}}})'
  );
  out = out.replace(
    'e.Proxy("Range.prototype.createContextualFragment",{apply(t){let r,s,o=(0,n.Qf)(t.args[0]);t.args[0]=(0,i.Qs)(o,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"Range.prototype.createContextualFragment",foreignContext:(s=1===(r=t.this.startContainer).nodeType?r:r.parentElement)?e.box.instanceof(s,"SVGElement")?"svg":e.box.instanceof(s,"MathMLElement")?"math":"html":"html"})}})',
    'e.Proxy("Range.prototype.createContextualFragment",{apply(t){let r,s,o=(0,n.Qf)(t.args[0]);try{t.args[0]=(0,i.Qs)(o,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"Range.prototype.createContextualFragment",foreignContext:(s=1===(r=t.this.startContainer).nodeType?r:r.parentElement)?e.box.instanceof(s,"SVGElement")?"svg":e.box.instanceof(s,"MathMLElement")?"math":"html":"html"})}catch{}}})'
  );

  // 15. Guard 6495 URL.createObjectURL / URL.revokeObjectURL (MSE blob cleanup throws uncaught TypeError in setTimeout on non-blob/null)
  out = out.replace(
    'e.Proxy("URL.createObjectURL",{apply(t){let r=t.call();r.startsWith("blob:")?t.return((0,i.IP)(r,e.context,e.meta)):t.return(r)}}),e.Proxy("URL.revokeObjectURL",{apply(t){setTimeout(()=>{let r=(0,n.Qf)(t.args[0]);t.args[0]=(0,i.$n)(r,e.context,e.meta),t.call()},1e3),t.return(void 0)}})',
    'e.Proxy("URL.createObjectURL",{apply(t){let r=t.call();"string"==typeof r&&r.startsWith("blob:")?t.return((0,i.IP)(r,e.context,e.meta)):t.return(r)}}),e.Proxy("URL.revokeObjectURL",{apply(t){setTimeout(()=>{try{if("string"!=typeof t.args[0])return;let r=(0,n.Qf)(t.args[0]);if(!r.startsWith("blob:")&&!r.startsWith(e.context.prefix.href+"blob:"))return;t.args[0]=(0,i.$n)(r,e.context,e.meta);t.call()}catch{}},1e3),t.return(void 0)}})'
  );

  // 16. Guard 1496 video/audio/source src rule when attribute value is null/empty
  out = out.replace(
    'fn:(e,t,r)=>e.startsWith("blob:")?(0,o.$n)(e,t,r):(0,o.Oy)(e,t,r),src:["video","audio","source"]',
    'fn:(e,t,r)=>"string"==typeof e&&e.startsWith("blob:")?(0,o.$n)(e,t,r):(0,o.Oy)(e,t,r),src:["video","audio","source"]'
  );
  out = out.replace(
    'fn:(e,t,r)=>e.startsWith("blob:")?(0,s.$n)(e,t,r):(0,s.Oy)(e,t,r),src:["video","audio","source"]',
    'fn:(e,t,r)=>"string"==typeof e&&e.startsWith("blob:")?(0,s.$n)(e,t,r):(0,s.Oy)(e,t,r),src:["video","audio","source"]'
  );

  // 17. Guard 1733 HTMLAnchorElement URL property getters, Node.prototype.baseURI, and Element.prototype.getAttribute(null)
  out = out.replace(
    'e.RawTrap(i,t,{get(r){let i=n.get.call(r.this);return i?new URL((0,l.v2)(i,e.context))[t]:i}})',
    'e.RawTrap(i,t,{get(r){let i=n.get.call(r.this);if(!i)return i;try{return new URL((0,l.v2)(i,e.context))[t]}catch{return""}}})'
  );
  out = out.replace(
    'if(t)return new URL(t,e.url.href).href',
    'if(t){try{return new URL(t,e.url.href).href}catch{return e.url.href}}'
  );
  out = out.replace(
    'e.Proxy("Element.prototype.getAttribute",{apply(t){let[r]=t.args;if(r.startsWith("scramjet-attr"))return t.return(null);',
    'e.Proxy("Element.prototype.getAttribute",{apply(t){let r=(0,n.Qf)(t.args[0]);if(r.startsWith("scramjet-attr"))return t.return(null);'
  );

  // 18. Guard 6820 Document.prototype.write / writeln / parseHTMLUnsafe / referrer
  out = out.replace(
    'e.Proxy("Document.prototype.write",{apply(t){let r=s(t.this);t.return(e.natives.call("Document.prototype.write",t.this,r.write(t.args.join(""))))}}),e.Proxy("Document.prototype.writeln",{apply(t){let r=s(t.this);t.return(e.natives.call("Document.prototype.write",t.this,r.write(t.args.join("")+"\\n")))}})',
    'e.Proxy("Document.prototype.write",{apply(t){let r=s(t.this),i=t.args.join(""),n=i;try{n=r.write(i)}catch{n=i}t.return(e.natives.call("Document.prototype.write",t.this,n))}}),e.Proxy("Document.prototype.writeln",{apply(t){let r=s(t.this),i=t.args.join("")+"\\n",n=i;try{n=r.write(i)}catch{n=i}t.return(e.natives.call("Document.prototype.write",t.this,n))}})'
  );
  out = out.replace(
    'e.Proxy("Document.prototype.write",{apply(t){let r=o(t.this);t.return(e.natives.call("Document.prototype.write",t.this,r.write(t.args.join(""))))}}),e.Proxy("Document.prototype.writeln",{apply(t){let r=o(t.this);t.return(e.natives.call("Document.prototype.write",t.this,r.write(t.args.join("")+"\\n")))}})',
    'e.Proxy("Document.prototype.write",{apply(t){let r=o(t.this),i=t.args.join(""),n=i;try{n=r.write(i)}catch{n=i}t.return(e.natives.call("Document.prototype.write",t.this,n))}}),e.Proxy("Document.prototype.writeln",{apply(t){let r=o(t.this),i=t.args.join("")+"\\n",n=i;try{n=r.write(i)}catch{n=i}t.return(e.natives.call("Document.prototype.write",t.this,n))}})'
  );
  out = out.replace(
    'e.Proxy("Document.prototype.parseHTMLUnsafe",{apply(t){let r=(0,n.Qf)(t.args[0]);t.args[0]=(0,i.Qs)(r,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"Document.prototype.parseHTMLUnsafe"})}})',
    'e.Proxy("Document.prototype.parseHTMLUnsafe",{apply(t){let r=(0,n.Qf)(t.args[0]);try{t.args[0]=(0,i.Qs)(r,e.context,e.meta,{loadScripts:!1,inline:!0,source:e.url.href,apisource:"Document.prototype.parseHTMLUnsafe"})}catch{}}})'
  );
  out = out.replace(
    'let t=e.history[e.history.length-2],r=new n.xP(t.url);return(0,o.tV)(r,e.url,t.refererPolicy)',
    'try{let t=e.history[e.history.length-2],r=new n.xP(t.url);return(0,o.tV)(r,e.url,t.refererPolicy)}catch{return""}'
  );
  out = out.replace(
    'let t=e.history[e.history.length-2],r=new n.xP(t.url);return(0,s.tV)(r,e.url,t.refererPolicy)',
    'try{let t=e.history[e.history.length-2],r=new n.xP(t.url);return(0,s.tV)(r,e.url,t.refererPolicy)}catch{return""}'
  );

  // 19. Guard 4397 History.prototype.pushState/replaceState in detached frames where histories.get(t.this) is undefined
  out = out.replace(
    'e.Proxy(["History.prototype.pushState","History.prototype.replaceState"],{apply(t){let r=e.box.histories.get(t.this),o=t.args[2]?(0,n.Qf)(t.args[2]):void 0;if(n.xP.canParse(o)&&new n.xP(o).origin!==r.url.origin)return t.return(void 0);(o||""===o)&&(t.args[2]=r.rewriteUrl(o)),t.call(),i.C.dispatch(r.hooks.lifecycle.navigate,{type:"history"},{url:r.url.href})}})',
    'e.Proxy(["History.prototype.pushState","History.prototype.replaceState"],{apply(t){let r=e.box.histories.get(t.this);if(!r)return;let o=t.args[2]?(0,n.Qf)(t.args[2]):void 0;try{if(n.xP.canParse(o)&&new n.xP(o).origin!==r.url.origin)return t.return(void 0);(o||""===o)&&(t.args[2]=r.rewriteUrl(o))}catch{}t.call();try{i.C.dispatch(r.hooks.lifecycle.navigate,{type:"history"},{url:r.url.href})}catch{}}})'
  );
  out = out.replace(
    'e.Proxy(["History.prototype.pushState","History.prototype.replaceState"],{apply(t){let r=e.box.histories.get(t.this),s=t.args[2]?(0,n.Qf)(t.args[2]):void 0;if(n.xP.canParse(s)&&new n.xP(s).origin!==r.url.origin)return t.return(void 0);(s||""===s)&&(t.args[2]=r.rewriteUrl(s)),t.call(),i.C.dispatch(r.hooks.lifecycle.navigate,{type:"history"},{url:r.url.href})}})',
    'e.Proxy(["History.prototype.pushState","History.prototype.replaceState"],{apply(t){let r=e.box.histories.get(t.this);if(!r)return;let s=t.args[2]?(0,n.Qf)(t.args[2]):void 0;try{if(n.xP.canParse(s)&&new n.xP(s).origin!==r.url.origin)return t.return(void 0);(s||""===s)&&(t.args[2]=r.rewriteUrl(s))}catch{}t.call();try{i.C.dispatch(r.hooks.lifecycle.navigate,{type:"history"},{url:r.url.href})}catch{}}})'
  );

  // 20. Guard 5657 `javascript:` URL rewriting when snippet triggers oxc error
  out = out.replace(
    'if(e=(0,o.Qf)(e),(0,o.Yl)(e,"javascript:"))return"javascript:"+(0,i.o)(e.slice(11),"(javascript: url)",t,r);',
    'if(e=(0,o.Qf)(e),(0,o.Yl)(e,"javascript:")){try{return"javascript:"+(0,i.o)(e.slice(11),"(javascript: url)",t,r)}catch{return e}}'
  );
  out = out.replace(
    'if(e=(0,s.Qf)(e),(0,s.Yl)(e,"javascript:"))return"javascript:"+(0,i.o)(e.slice(11),"(javascript: url)",t,r);',
    'if(e=(0,s.Qf)(e),(0,s.Yl)(e,"javascript:")){try{return"javascript:"+(0,i.o)(e.slice(11),"(javascript: url)",t,r)}catch{return e}}'
  );

  // 21. Guard Worker contexts where controller.api.js passes `transport: null` (prevents unhandled promise rejection in WebSocket/BareClient)
  out = out.replace(
    '(async()=>{r.ready||await r.init();let[i,l]=r.connect(new URL(e),t,n,o,s,a,A);this._data=i,this._close=l})()',
    '(async()=>{if(!r){A();return}r.ready||await r.init();let[i,l]=r.connect(new URL(e),t,n,o,s,a,A);this._data=i,this._close=l})()'
  );
  out = out.replace(
    'async fetch(e,t){this.transport.ready||await this.transport.init();',
    'async fetch(e,t){if(!this.transport)throw new TypeError("Failed to fetch");this.transport.ready||await this.transport.init();'
  );

  return out;
}

export function patchScramjetControllerApiJs(code: string): string {
  if (!code || typeof code !== 'string') return code;
  let out = code;
  // Ensure controller default flags disable sourcemaps and enable allowInvalidJs + allowFailedIntercepts
  out = out.replace(
    'flags:{...i.sb.flags,allowFailedIntercepts:!0}',
    'flags:{...i.sb.flags,sourcemaps:!1,allowInvalidJs:!0,cleanErrors:!1,allowFailedIntercepts:!0}'
  );
  out = out.replace(
    'l={flags:{...i.sb.flags},maskedfiles:',
    'l={flags:{...i.sb.flags,sourcemaps:!1,allowInvalidJs:!0,cleanErrors:!1,allowFailedIntercepts:!0},maskedfiles:'
  );
  // Preserve controller defaults instead of letting base defaultConfig overwrite them
  out = out.replace('this.scramjetConfig=$(l,i.sb)', 'this.scramjetConfig=$(i.sb,l)');
  // Fast chunked base64 encoding for WASM payload (~583KB) instead of allocating 583,000 1-char strings
  out = out.replace(
    'r=btoa(new Uint8Array(t).reduce((e,t)=>(e.push(String.fromCharCode(t)),e),[]).join(""))',
    'r=(()=>{let u=new Uint8Array(t),b="";for(let i=0;i<u.length;i+=16384)b+=String.fromCharCode(...u.subarray(i,i+16384));return btoa(b)})()'
  );
  // Fix non-transferable [s.body] crash on HTTP 204/304/HEAD inside initRemoteTransport
  out = out.replace(
    'let s=await this.transport.request(new URL(e),t,r,o,void 0);return[s,[s.body]]',
    'let s=await this.transport.request(new URL(e),t,r,o,void 0);return[s,s?.body instanceof ReadableStream||s?.body instanceof ArrayBuffer?[s.body]:[]]'
  );
  // Filter transferable lists passed to MessagePort.postMessage so null/primitive values never throw DataCloneError
  out = out.replace(
    '"transport",(e,r)=>t.postMessage(e,r)',
    '"transport",(e,r)=>t.postMessage(e,Array.isArray(r)?r.filter(x=>x instanceof ArrayBuffer||x instanceof ReadableStream||x instanceof MessagePort):r)'
  );
  out = out.replace(
    'this.port.postMessage(e,t)',
    'this.port.postMessage(e,Array.isArray(t)?t.filter(x=>x instanceof ArrayBuffer||x instanceof ReadableStream||x instanceof MessagePort):t)'
  );
  return out;
}

export function patchScramjetControllerSwJs(code: string): string {
  if (!code || typeof code !== 'string') return code;
  let out = code;
  // Reduce Set-Cookie client ACK wait from 1000ms to 120ms and avoid console.error timeout spam
  out = out.replace(
    'let r,s=!1,a=new Promise(n=>{r=setTimeout(()=>{if(!s){let r=i.filter(e=>void 0!==t[e]);console.error(`timed out waiting for set cookie response (deadlock?): cookies=${e.length} clients=${o.length} pending=${r.length}/${i.length} clientUrls=${o.map(e=>e.url).join(",")}`)}n()},1e3)});',
    'let r,s=!1,a=new Promise(n=>{r=setTimeout(()=>{n()},120)});'
  );
  out = out.replace(
    'let r,n=!1,a=new Promise(i=>{r=setTimeout(()=>{if(!n){let r=s.filter(e=>void 0!==t[e]);console.error(`timed out waiting for set cookie response (deadlock?): cookies=${e.length} clients=${o.length} pending=${r.length}/${s.length} clientUrls=${o.map(e=>e.url).join(",")}`)}i()},1e3)});',
    'let r,n=!1,a=new Promise(i=>{r=setTimeout(()=>{i()},120)});'
  );
  // Guard missing controller port during SW revive race + clamp Response status/null-body (101/204/205/304)
  out = out.replace(
    'let t=new URL(e.request.url),r=await w(t.pathname);if(!r&&!m(t.pathname))return fetch(e.request);if(!r)return new Response("Proxy controller for this page is gone; reload the proxy page.",{status:503,headers:{"content-type":"text/plain"}});let o=await clients.get(e.clientId),i=[...e.request.headers],n=e.request.body?await e.request.arrayBuffer():null,s=await r.rpc.call("request",{rawUrl:e.request.url,rawReferrer:e.request.referrer,rawReferrerPolicy:e.request.referrerPolicy,destination:e.request.destination,mode:e.request.mode,referrer:e.request.referrer,method:e.request.method,body:n,cache:e.request.cache,forceCrossOriginIsolated:!1,initialHeaders:i,rawClientUrl:o?o.url:void 0,clientId:e.clientId||e.resultingClientId},n instanceof ReadableStream||n instanceof ArrayBuffer?[n]:void 0);return new Response(s.body,{status:s.status,statusText:s.statusText,headers:s.headers})',
    'let t=new URL(e.request.url),r=await w(t.pathname);if(!r&&m(t.pathname)){for(let __w=0;!r&&__w<25;__w++){await new Promise(k=>setTimeout(k,50));r=u.find(e=>t.pathname.startsWith(e.prefix))||await w(t.pathname)}}if(!r&&!m(t.pathname))return fetch(e.request);if(!r)return new Response("Proxy controller for this page is gone; reload the proxy page.",{status:503,headers:{"content-type":"text/plain"}});let o=await clients.get(e.clientId),i=[...e.request.headers],n=e.request.body?await e.request.arrayBuffer():null,s=await r.rpc.call("request",{rawUrl:e.request.url,rawReferrer:e.request.referrer,rawReferrerPolicy:e.request.referrerPolicy,destination:e.request.destination,mode:e.request.mode,referrer:e.request.referrer,method:e.request.method,body:n,cache:e.request.cache,forceCrossOriginIsolated:!1,initialHeaders:i,rawClientUrl:o?o.url:void 0,clientId:e.clientId||e.resultingClientId},n instanceof ReadableStream||n instanceof ArrayBuffer?[n]:void 0);let __st=s&&"number"==typeof s.status&&s.status>=200&&s.status<=599?s.status:502,__nb=204===__st||205===__st||304===__st;return new Response(__nb?null:s?.body??null,{status:__st,statusText:s?.statusText||"",headers:s?.headers||[]})'
  );
  return out;
}
