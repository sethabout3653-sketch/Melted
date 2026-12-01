const fs = require('fs');
const path = require('path');

const srcWasm = path.join(__dirname, '../node_modules/@mercuryworkshop/scramjet/dist/scramjet.wasm');
const destWasm = path.join(__dirname, '../public/sethjet/scramjet.wasm');
if (fs.existsSync(srcWasm)) {
  fs.copyFileSync(srcWasm, destWasm);
  console.log('Copied scramjet.wasm to public/sethjet/scramjet.wasm');
}

const srcBundle = path.join(__dirname, '../node_modules/@mercuryworkshop/scramjet/dist/scramjet_bundled.js');
const destBundle = path.join(__dirname, '../public/sethjet/scramjet_bundled.js');
if (fs.existsSync(srcBundle)) {
  let sj = fs.readFileSync(srcBundle, 'utf8');
  const p1 = "/(?i:url)\\((?:\\s*\"((?:\\\\.|[^\"])+)\"\\s*|\\s*'((?:\\\\.|[^'])+)'\\s*|((?!\\s*['\"])(?!\\s*\\))(?:\\\\.|[^)])+?))\\)/gm";
  const r1 = "/url\\((?:\\s*\"((?:\\\\.|[^\"])+)\"\\s*|\\s*'((?:\\\\.|[^'])+)'\\s*|((?!\\s*['\"])(?!\\s*\\))(?:\\\\.|[^)])+?))\\)/gim";
  const p2 = "/@import\\s+((?i:url)\\s*?\\(.{0,9999}?\\)|['\"].{0,9999}?['\"]|.{0,9999}?)($|\\s|;)/gm";
  const r2 = "/@import\\s+(url\\s*?\\(.{0,9999}?\\)|['\"].{0,9999}?['\"]|.{0,9999}?)($|\\s|;)/gim";

  sj = sj.split(p1).join(r1).split(p2).join(r2);
  fs.writeFileSync(destBundle, sj, 'utf8');
  console.log('Patched scramjet_bundled.js successfully, size:', sj.length);
}
