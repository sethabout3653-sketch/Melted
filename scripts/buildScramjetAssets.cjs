const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'public', 'scramjet');
fs.mkdirSync(outDir, { recursive: true });

function patchRegexes(code) {
  const p1 = "/(?i:url)\\((?:\\s*\"((?:\\\\.|[^\"])+)\"\\s*|\\s*'((?:\\\\.|[^'])+)'\\s*|((?!\\s*['\"])(?!\\s*\\))(?:\\\\.|[^)])+?))\\)/gm";
  const r1 = "/url\\((?:\\s*\"((?:\\\\.|[^\"])+)\"\\s*|\\s*'((?:\\\\.|[^'])+)'\\s*|((?!\\s*['\"])(?!\\s*\\))(?:\\\\.|[^)])+?))\\)/gim";
  const p2 = "/@import\\s+((?i:url)\\s*?\\(.{0,9999}?\\)|['\"].{0,9999}?['\"]|.{0,9999}?)($|\\s|;)/gm";
  const r2 = "/@import\\s+(url\\s*?\\(.{0,9999}?\\)|['\"].{0,9999}?['\"]|.{0,9999}?)($|\\s|;)/gim";
  return code.split(p1).join(r1).split(p2).join(r2);
}

// 1. scramjet.wasm & scramjet.wasm.js
const wasmSrc = path.join(rootDir, 'node_modules', '@mercuryworkshop', 'scramjet', 'dist', 'scramjet.wasm');
if (fs.existsSync(wasmSrc)) {
  const wasmBuf = fs.readFileSync(wasmSrc);
  fs.copyFileSync(wasmSrc, path.join(outDir, 'scramjet.wasm'));
  fs.writeFileSync(path.join(outDir, 'scramjet.wasm.js'), `self.WASM = '${wasmBuf.toString('base64')}';\n`, 'utf8');
  console.log('[buildScramjetAssets] Copied scramjet.wasm and wrote scramjet.wasm.js');
}

// 2. scramjet.js
const sjSrc = path.join(rootDir, 'node_modules', '@mercuryworkshop', 'scramjet', 'dist', 'scramjet.js');
if (fs.existsSync(sjSrc)) {
  const code = patchRegexes(fs.readFileSync(sjSrc, 'utf8'));
  fs.writeFileSync(path.join(outDir, 'scramjet.js'), code, 'utf8');
  console.log('[buildScramjetAssets] Patched and wrote scramjet.js');
}

// 3. scramjet_bundled.js
const bundledSrc = path.join(rootDir, 'node_modules', '@mercuryworkshop', 'scramjet', 'dist', 'scramjet_bundled.js');
if (fs.existsSync(bundledSrc)) {
  const code = patchRegexes(fs.readFileSync(bundledSrc, 'utf8'));
  fs.writeFileSync(path.join(outDir, 'scramjet_bundled.js'), code, 'utf8');
  console.log('[buildScramjetAssets] Patched and wrote scramjet_bundled.js');
}

// 4. scramjet-controller files
const ctrlDir = path.join(rootDir, 'node_modules', '@mercuryworkshop', 'scramjet-controller', 'dist');
if (fs.existsSync(ctrlDir)) {
  for (const file of ['controller.sw.js', 'controller.inject.js', 'controller.api.js']) {
    const fSrc = path.join(ctrlDir, file);
    if (fs.existsSync(fSrc)) {
      fs.copyFileSync(fSrc, path.join(outDir, file));
      console.log(`[buildScramjetAssets] Copied ${file}`);
    }
  }
}

// 5. libcurl.bundle.js
const libcurlSrc = path.join(rootDir, 'node_modules', '@mercuryworkshop', 'libcurl-transport', 'dist', 'index.js');
if (fs.existsSync(libcurlSrc)) {
  fs.copyFileSync(libcurlSrc, path.join(outDir, 'libcurl.bundle.js'));
  console.log('[buildScramjetAssets] Copied libcurl.bundle.js');
}

console.log('[buildScramjetAssets] Done!');
