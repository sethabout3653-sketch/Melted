import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function patchScramjetRuntimeJs(code) {
  let out = code;
  out = out.replace(
    't[0].getFileName()&&!t[0].getFileName().startsWith',
    't[0]?.getFileName()&&!t[0]?.getFileName().startsWith'
  );
  out = out.replace(
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts"))return(r.apply(a),s)?o:n(a.fn,a.this,a.args);',
    'if(!this.flagEnabled("debugTrampolines")&&this.flagEnabled("allowFailedIntercepts")){try{r.apply(a)}catch(e){if(s)throw e}return s?o:n(a.fn,a.this,a.args)}'
  );
  out = out.replace(
    'function n(e,t){let r=e.call().toString(),n=(0,i.o)(`return ${r}`,"(function proxy)",t.context,t.meta);e.return(e.fn(n)())}',
    'function n(e,t){let o=e.call(),r=o.toString();try{let n=(0,i.o)(`return ${r}`,"(function proxy)",t.context,t.meta);e.return(e.fn(n)())}catch{e.return(o)}}'
  );
  out = out.replace(
    't[e].getFunctionName()&&(r+=`${t[e].getFunctionName()} -> `+r);return r+(t[0].getFunctionName()||"Anonymous")',
    't[e]?.getFunctionName()&&(r+=`${t[e].getFunctionName()} -> `+r);return r+(t[0]?.getFunctionName()||"Anonymous")'
  );
  out = out.replace(
    'value:function(t){return(e.box.instanceof(t,"TrustedScript")&&(t=(0,n.Qf)(t)),"string"!=typeof t)?t:(0,i.o)(t,"(direct eval proxy)",e.context,e.meta)}',
    'value:function(t){if(e.box.instanceof(t,"TrustedScript")&&(t=(0,n.Qf)(t)),"string"!=typeof t)return t;try{return(0,i.o)(t,"(direct eval proxy)",e.context,e.meta)}catch{return t}}'
  );
  out = out.replace(
    'return(e.box.instanceof(a,"TrustedScript")&&(a=(0,n.Qf)(a)),"string"!=typeof a)?a:t((0,i.o)(a,"(indirect eval proxy)",e.context,e.meta))',
    'if(e.box.instanceof(a,"TrustedScript")&&(a=(0,n.Qf)(a)),"string"!=typeof a)return a;let u=a;try{u=(0,i.o)(a,"(indirect eval proxy)",e.context,e.meta)}catch{u=a}return t(u)'
  );
  out = out.replace(
    'r={rewriter:new n.LW,inUse:!1},c.push(r)):r=c[A],r.inUse=!0,[r.rewriter,()=>r.inUse=!1]',
    'r={rewriter:new n.LW,inUse:!1},c.push(r)):r=c[A],r.inUse=!0,[r.rewriter,e=>{if(e){let e=c.indexOf(r);-1!==e&&c.splice(e,1)}else r.inUse=!1}]'
  );
  out = out.replace(
    'try{let n,c=(0,o.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:d,errors:p}=n;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:d,map:g,errors:p}}finally{c()}',
    'let d=!1;try{let n,c=(0,o.wU)();n="string"==typeof e?l.rewrite_js({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A):l.rewrite_js_bytes({...r.config.globals,prefix:r.prefix.pathname},h,r.interface.codecEncode,e,a.base.href,t||"(unknown)",A),(0,i.U5)("rewriterLogs",r,a.base)&&s.time(a,c,`oxc rewrite for "${t||"(unknown)"}"`);let{js:u,map:g,scramtag:p,errors:m}=n;return{js:"string"==typeof e?(0,o.hS)(u):u,tag:p,map:g,errors:m}}catch(e){throw d=!0,e}finally{c(d)}'
  );
  out = out.replace(
    'catch(a){if(s.warn("failed rewriting js for",t||"(unknown)",a.message,"string"!=typeof e?(0,o.hS)(e):e),(0,i.U5)("allowInvalidJs",r,n.base))return e;throw a}',
    'catch(a){try{t!=="(direct eval proxy)"&&t!=="(indirect eval proxy)"&&s.warn("failed rewriting js for",t||"(unknown)",a?.message||a,"string"!=typeof e?(0,o.hS)(e):e)}catch{}if((0,i.U5)("allowInvalidJs",r,n?.base||n?.origin))return e;throw a}'
  );
  return out;
}

function patchControllerApiJs(code) {
  return code.replace('this.scramjetConfig=$(l,i.sb)', 'this.scramjetConfig=$(i.sb,l)');
}

const scramjetJsPath = path.join(rootDir, 'public', 'scram', 'scramjet.js');
if (fs.existsSync(scramjetJsPath)) {
  const original = fs.readFileSync(scramjetJsPath, 'utf8');
  const patched = patchScramjetRuntimeJs(original);
  if (patched !== original) {
    fs.writeFileSync(scramjetJsPath, patched, 'utf8');
  }
}

const controllerApiPath = path.join(rootDir, 'public', 'controller', 'controller.api.js');
if (fs.existsSync(controllerApiPath)) {
  const original = fs.readFileSync(controllerApiPath, 'utf8');
  const patched = patchControllerApiJs(original);
  if (patched !== original) {
    fs.writeFileSync(controllerApiPath, patched, 'utf8');
  }
}
