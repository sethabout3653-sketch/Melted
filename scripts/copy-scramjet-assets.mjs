import fs from 'node:fs';
import path from 'node:path';

const pairs = [
  ['node_modules/@mercuryworkshop/scramjet/dist', 'public/scram'],
  ['node_modules/@mercuryworkshop/scramjet-controller/dist', 'public/controller'],
  ['node_modules/@mercuryworkshop/scramjet-utils/dist', 'public/utils'],
  ['node_modules/@mercuryworkshop/proxy-transports/dist', 'public/proxy-transports'],
  ['node_modules/@mercuryworkshop/libcurl-transport/dist', 'public/libcurl'],
];

const shouldCopy = (srcPath) => {
  const base = path.basename(srcPath);
  if (base === 'types') return false;
  if (base.endsWith('.map') || base.endsWith('.d.ts')) return false;
  return true;
};

for (const [src, dest] of pairs) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true, filter: shouldCopy });
  console.log(`copied ${src} -> ${dest} (production assets only)`);
}
