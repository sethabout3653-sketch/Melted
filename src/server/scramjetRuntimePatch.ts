export function patchScramjetRuntimeJs(code: string): string {
  if (!code || typeof code !== 'string') return code;
  let out = code;

  // 1. Guard Proxy prepareStackTrace against empty CallSite arrays
  out = out.replace(
    't[0].getFileName()&&!t[0].getFileName().startsWith',
    't[0]?.getFileName()&&!t[0]?.getFileName().startsWith'
  );

  // 2. Ensure allowFailedIntercepts catches internal Scramjet hook errors while rethrowing native target errors
  out = out.replace(
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts"))return(r.apply(a),s)?o:n(a.fn,a.this,a.args);',
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts")){try{r.apply(a)}catch(e){if(s)throw e}return s?o:n(a.fn,a.this,a.args)}'
  );

  // 3. Guard Function constructor proxy so failed rewrites return the native function while preserving SyntaxErrors
  out = out.replace(
    'function n(e,t){let r=e.call().toString(),n=(0,i.o)(`return ${r}`,"(function proxy)",t.context,t.meta);e.return(e.fn(n)())}',
    'function n(e,t){let o=e.call(),r=o.toString();try{let n=(0,i.o)(`return ${r}`,"(function proxy)",t.context,t.meta);e.return(e.fn(n)())}catch{e.return(o)}}'
  );

  // 4. Guard logger fmt() when Error.stackTraceLimit <= 3 or stack has <= 3 frames
  out = out.replace(
    't[e].getFunctionName()&&(r+=`${t[e].getFunctionName()} -> `+r);return r+(t[0].getFunctionName()||"Anonymous")',
    't[e]?.getFunctionName()&&(r+=`${t[e].getFunctionName()} -> `+r);return r+(t[0]?.getFunctionName()||"Anonymous")'
  );

  // 5. Guard direct eval proxy so unparseable/panicking strings (e.g. YouTube syntax probes like x=') fall back to raw string
  out = out.replace(
    'value:function(t){return(e.box.instanceof(t,"TrustedScript")&&(t=(0,n.Qf)(t)),"string"!=typeof t)?t:(0,i.o)(t,"(direct eval proxy)",e.context,e.meta)}',
    'value:function(t){if(e.box.instanceof(t,"TrustedScript")&&(t=(0,n.Qf)(t)),"string"!=typeof t)return t;try{return(0,i.o)(t,"(direct eval proxy)",e.context,e.meta)}catch{return t}}'
  );

  // 6. Guard indirect eval proxy identically
  out = out.replace(
    'return(e.box.instanceof(a,"TrustedScript")&&(a=(0,n.Qf)(a)),"string"!=typeof a)?a:t((0,i.o)(a,"(indirect eval proxy)",e.context,e.meta))',
    'if(e.box.instanceof(a,"TrustedScript")&&(a=(0,n.Qf)(a)),"string"!=typeof a)return a;let u=a;try{u=(0,i.o)(a,"(indirect eval proxy)",e.context,e.meta)}catch{u=a}return t(u)'
  );

  // 7. Discard any WASM Rewriter slot from pool if Rust oxc panics inside rewrite_js
  out = out.replace(
    'r={rewriter:new n.LW,inUse:!1},c.push(r)):r=c[A],r.inUse=!0,[r.rewriter,()=>r.inUse=!1]',
    'r={rewriter:new n.LW,inUse:!1},c.push(r)):r=c[A],r.inUse=!0,[r.rewriter,e=>{if(e){let e=c.indexOf(r);-1!==e&&c.splice(e,1)}else r.inUse=!1}]'
  );

  out = out.replace(
    'try{let n,c=(0,o.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:d,errors:p}=n;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:d,map:g,errors:p}}finally{c()}',
    'let d=!1;try{let n,c=(0,o.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:p,errors:m}=n;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:p,map:g,errors:m}}catch(err){d=!0;return{js:"string"==typeof e?e:(typeof e.buffer!=="undefined"?e:String(e)),tag:"",map:null,errors:[]}}finally{c(d)}'
  );

  // 8. Never let logger warnings or missing base/origin inside rewriteJs catch block crash allowInvalidJs fallback
  out = out.replace(
    'catch(a){if(s.warn("failed rewriting js for",t||"(unknown)",a.message,"string"!=typeof e?(0,o.hS)(e):e),(0,i.U5)("allowInvalidJs",r,n.base))return e;throw a}',
    'catch(a){try{t!=="(direct eval proxy)"&&t!=="(indirect eval proxy)"&&s.warn("failed rewriting js for",t||"(unknown)",a?.message||a,"string"!=typeof e?(0,o.hS)(e):e)}catch{}if((0,i.U5)("allowInvalidJs",r,n?.base||n?.origin))return e;throw a}'
  );

  return out;
}

export function patchScramjetControllerApiJs(code: string): string {
  if (!code || typeof code !== 'string') return code;
  // Preserve controller default allowFailedIntercepts: true instead of letting base defaultConfig overwrite it
  return code.replace('this.scramjetConfig=$(l,i.sb)', 'this.scramjetConfig=$(i.sb,l)');
}
