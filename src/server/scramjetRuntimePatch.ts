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

  // 7. Allow resetting poisoned oxc WASM instance after Rust panics/RuntimeError, cache WebAssembly.Module compilation,
  //    and keep at most 1 retained Rewriter in pool `c` (immediately calling `.free()` on excess/evicted rewriters)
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
    'r={rewriter:new n.LW,inUse:!1},c.push(r)):r=c[A],r.inUse=!0,[r.rewriter,(e,f)=>{if(e){let i=c.indexOf(r);-1!==i&&c.splice(i,1);if(f){for(let x of c){try{x.rewriter.free()}catch{}}c.length=0;try{r.rewriter.free()}catch{}(0,n.QR)({reset:!0})}else{try{r.rewriter.free()}catch{}}}else{let i=c.indexOf(r);if(i>0){c.splice(i,1);try{r.rewriter.free()}catch{}}else r.inUse=!1}}]'
  );

  // 8. Evict poisoned Rewriter / reset WASM on RuntimeError in rewrite_js/rewrite_js_bytes and return original JS safely (scramjet.js & scramjet.mjs)
  out = out.replace(
    'try{let n,c=(0,o.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:d,errors:p}=n;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:d,map:g,errors:p}}finally{c()}',
    'let d=!1,f=!1;try{let n,c=(0,o.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:p,errors:m}=n;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:p,map:g,errors:m}}catch(err){d=!0;f=(typeof WebAssembly!=="undefined"&&err instanceof WebAssembly.RuntimeError)||/unreachable|out of bounds|recursive use|null function|table index/i.test(String(err));return{js:e,tag:"",map:null,errors:[]}}finally{c(d,f)}'
  );

  out = out.replace(
    'try{let n,c=(0,s.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&o.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:d,errors:p}=n;return{js:"string"==typeof e?(0,s.hS)(u):u,tag:d,map:g,errors:p}}finally{c()}',
    'let d=!1,f=!1;try{let n,c=(0,s.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&o.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:p,errors:m}=n;return{js:"string"==typeof e?(0,s.hS)(u):u,tag:p,map:g,errors:m}}catch(err){d=!0;f=(typeof WebAssembly!=="undefined"&&err instanceof WebAssembly.RuntimeError)||/unreachable|out of bounds|recursive use|null function|table index/i.test(String(err));return{js:e,tag:"",map:null,errors:[]}}finally{c(d,f)}'
  );

  // 9. Never let logger warnings or missing base/origin inside rewriteJs catch block crash allowInvalidJs fallback (scramjet.js & scramjet.mjs)
  out = out.replace(
    'catch(a){if(s.warn("failed rewriting js for",t||"(unknown)",a.message,"string"!=typeof e?(0,o.hS)(e):e),(0,i.U5)("allowInvalidJs",r,n.base))return e;throw a}',
    'catch(a){try{t!=="(direct eval proxy)"&&t!=="(indirect eval proxy)"&&t!=="(setTimeout string eval)"&&s.warn("failed rewriting js for",t||"(unknown)",a?.message||a,"string"!=typeof e?(0,o.hS)(e):e)}catch{}if((0,i.U5)("allowInvalidJs",r,n?.base||n?.origin))return e;throw a}'
  );
  out = out.replace(
    'catch(a){if(o.warn("failed rewriting js for",t||"(unknown)",a.message,"string"!=typeof e?(0,s.hS)(e):e),(0,i.U5)("allowInvalidJs",r,n.base))return e;throw a}',
    'catch(a){try{t!=="(direct eval proxy)"&&t!=="(indirect eval proxy)"&&t!=="(setTimeout string eval)"&&o.warn("failed rewriting js for",t||"(unknown)",a?.message||a,"string"!=typeof e?(0,s.hS)(e):e)}catch{}if((0,i.U5)("allowInvalidJs",r,n?.base||n?.origin))return e;throw a}'
  );

  // 10. Trim heavy V8 stack capture limit from 50 to 10
  out = out.replace('Error.stackTraceLimit=50', 'Error.stackTraceLimit=10');

  // 11. Guard 1762 MessageEvent (`null` data throws TypeError on `"in"`) and StorageEvent (`null` key on clear() throws TypeError on `.startsWith`)
  out = out.replace(
    'origin(){return i.iswindow?"object"==typeof this.data&&"$scramjet$origin"in this.data?this.data.$scramjet$origin:e.url.origin:""},data(){return"object"==typeof this.data&&"$scramjet$data"in this.data?this.data.$scramjet$data:this.data}},hashchange:{oldURL(){return e.unrewriteUrl(this.oldURL)},newURL(){return e.unrewriteUrl(this.newURL)}},storage:{_init(){return this.key.startsWith(e.url.host+"@")},key(){return this.key.substring(this.key.indexOf("@")+1)},url(){return e.unrewriteUrl(this.url)}}',
    'origin(){return i.iswindow?"object"==typeof this.data&&null!==this.data&&"$scramjet$origin"in this.data?this.data.$scramjet$origin:e.url.origin:""},data(){return"object"==typeof this.data&&null!==this.data&&"$scramjet$data"in this.data?this.data.$scramjet$data:this.data}},hashchange:{oldURL(){return e.unrewriteUrl(this.oldURL)},newURL(){return e.unrewriteUrl(this.newURL)}},storage:{_init(){return"string"==typeof this.key&&this.key.startsWith(e.url.host+"@")},key(){return"string"==typeof this.key?this.key.substring(this.key.indexOf("@")+1):this.key},url(){return e.unrewriteUrl(this.url)}}'
  );
  out = out.replace('if(a.isTrusted){let e=a.type;', 'if(a?.isTrusted){let e=a.type;');

  // 12. Guard 6771 window.postMessage against null/primitive payloads, Object.create(null), null options, cross-origin frames, or parent without Scramjet context (scramjet.js & scramjet.mjs)
  out = out.replace(
    'e.Proxy("window.postMessage",{apply(e){let{constructor:{constructor:t}}="object"==typeof e.args[0]&&null!==e.args[0]?e.args[0]:"object"==typeof e.args[2]&&null!==e.args[2]?e.args[2]:e.this&&s.POLLUTANT in e.this&&"object"==typeof e.this[s.POLLUTANT]&&null!==e.this[s.POLLUTANT]?e.this[s.POLLUTANT]:{},r=t("return globalThis")()[n.p],i=t("...args","this(...args)"),o="about:srcdoc"===r.url.href||"about:blank"===r.url.href;e.args[0]={$scramjet$messagetype:"window",$scramjet$origin:o?r.global.parent[n.p].url.origin:r.url.origin,$scramjet$data:e.args[0]},"string"==typeof e.args[1]&&(e.args[1]="*"),"object"==typeof e.args[1]&&(e.args[1].targetOrigin="*"),e.return(i.call(e.fn,...e.args))}})',
    'e.Proxy("window.postMessage",{apply(e){try{let l=null;try{if(e.this&&("object"==typeof e.this||"function"==typeof e.this)){l=e.this[s.POLLUTANT]||null}}catch{}let c="object"==typeof e.args[0]&&null!==e.args[0]&&e.args[0].constructor?.constructor?e.args[0]:"object"==typeof e.args[2]&&null!==e.args[2]&&e.args[2].constructor?.constructor?e.args[2]:l&&"object"==typeof l&&l.constructor?.constructor?l:{},t=c.constructor&&c.constructor.constructor||Function,r=t("return globalThis")()[n.p]||globalThis[n.p];if(!r||!r.url)return;let i=t("...args","this(...args)"),o=r.url.origin;if("about:srcdoc"===r.url.href||"about:blank"===r.url.href){try{o=r.global.parent[n.p].url.origin||o}catch{}}e.args[0]={$scramjet$messagetype:"window",$scramjet$origin:o,$scramjet$data:e.args[0]},"string"==typeof e.args[1]&&(e.args[1]="*"),"object"==typeof e.args[1]&&null!==e.args[1]&&(e.args[1].targetOrigin="*"),e.return(i.call(e.fn,...e.args))}catch{try{e.return(e.call())}catch{}}}})'
  );
  out = out.replace(
    'e.Proxy("window.postMessage",{apply(e){let{constructor:{constructor:t}}="object"==typeof e.args[0]&&null!==e.args[0]?e.args[0]:"object"==typeof e.args[2]&&null!==e.args[2]?e.args[2]:e.this&&o.POLLUTANT in e.this&&"object"==typeof e.this[o.POLLUTANT]&&null!==e.this[o.POLLUTANT]?e.this[o.POLLUTANT]:{},r=t("return globalThis")()[n.p],i=t("...args","this(...args)"),s="about:srcdoc"===r.url.href||"about:blank"===r.url.href;e.args[0]={$scramjet$messagetype:"window",$scramjet$origin:s?r.global.parent[n.p].url.origin:r.url.origin,$scramjet$data:e.args[0]},"string"==typeof e.args[1]&&(e.args[1]="*"),"object"==typeof e.args[1]&&(e.args[1].targetOrigin="*"),e.return(i.call(e.fn,...e.args))}})',
    'e.Proxy("window.postMessage",{apply(e){try{let l=null;try{if(e.this&&("object"==typeof e.this||"function"==typeof e.this)){l=e.this[o.POLLUTANT]||null}}catch{}let c="object"==typeof e.args[0]&&null!==e.args[0]&&e.args[0].constructor?.constructor?e.args[0]:"object"==typeof e.args[2]&&null!==e.args[2]&&e.args[2].constructor?.constructor?e.args[2]:l&&"object"==typeof l&&l.constructor?.constructor?l:{},t=c.constructor&&c.constructor.constructor||Function,r=t("return globalThis")()[n.p]||globalThis[n.p];if(!r||!r.url)return;let i=t("...args","this(...args)"),s=r.url.origin;if("about:srcdoc"===r.url.href||"about:blank"===r.url.href){try{s=r.global.parent[n.p].url.origin||s}catch{}}e.args[0]={$scramjet$messagetype:"window",$scramjet$origin:s,$scramjet$data:e.args[0]},"string"==typeof e.args[1]&&(e.args[1]="*"),"object"==typeof e.args[1]&&null!==e.args[1]&&(e.args[1].targetOrigin="*"),e.return(i.call(e.fn,...e.args))}catch{try{e.return(e.call())}catch{}}}})'
  );

  // 13. Guard 4355 setTimeout/setInterval string eval with null-check, sensitive regex fast-path, and try/catch
  out = out.replace(
    'e.Proxy(["setTimeout","setInterval"],{apply(t){if("function"!=typeof t.args[0]){let r=(0,n.Qf)(t.args[0]);t.args[0]=(0,i.o)(r,"(setTimeout string eval)",e.context,e.meta)}}})',
    `e.Proxy(["setTimeout","setInterval"],{apply(t){if("function"!=typeof t.args[0]&&null!=t.args[0]){let r=(0,n.Qf)(t.args[0]);if("string"==typeof r&&${EVAL_PROXY_SENSITIVE_RE}.test(r)){try{t.args[0]=(0,i.o)(r,"(setTimeout string eval)",e.context,e.meta)}catch{}}}}})`
  );

  // 14. Wrap uncaught DOM HTML/script/style rewriter traps in try/catch fallbacks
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
  // Clamp SW Response status and enforce null body for 101/204/205/304 statuses
  out = out.replace(
    'return new Response(n.body,{status:n.status,statusText:n.statusText,headers:n.headers})',
    'let __st=n&&"number"==typeof n.status&&n.status>=200&&n.status<=599?n.status:502,__nb=204===__st||205===__st||304===__st;return new Response(__nb?null:n?.body??null,{status:__st,statusText:n?.statusText||"",headers:n?.headers||[]})'
  );
  return out;
}
