import fs from 'node:fs';

const pairs = [
  ['node_modules/@mercuryworkshop/scramjet/dist', 'public/scram'],
  ['node_modules/@mercuryworkshop/scramjet-controller/dist', 'public/controller'],
  ['node_modules/@mercuryworkshop/scramjet-utils/dist', 'public/utils'],
  ['node_modules/@mercuryworkshop/proxy-transports/dist', 'public/proxy-transports'],
  ['node_modules/@mercuryworkshop/libcurl-transport/dist', 'public/libcurl'],
];

for (const [src, dest] of pairs) {
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
  console.log(`copied ${src} -> ${dest}`);
}
