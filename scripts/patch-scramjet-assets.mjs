import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  patchScramjetRuntimeJs,
  patchScramjetControllerApiJs,
  patchScramjetControllerSwJs,
} from '../src/server/scramjetRuntimePatch.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

for (const rel of [
  'public/scram/scramjet.js',
  'public/scram/scramjet.mjs',
  'public/scram/scramjet_bundled.js',
  'public/scram/scramjet_bundled.mjs',
]) {
  const fullPath = path.join(rootDir, rel);
  if (fs.existsSync(fullPath)) {
    const original = fs.readFileSync(fullPath, 'utf8');
    const patched = patchScramjetRuntimeJs(original);
    if (patched !== original) {
      fs.writeFileSync(fullPath, patched, 'utf8');
    }
  }
}

const controllerApiPath = path.join(rootDir, 'public', 'controller', 'controller.api.js');
if (fs.existsSync(controllerApiPath)) {
  const original = fs.readFileSync(controllerApiPath, 'utf8');
  const patched = patchScramjetControllerApiJs(original);
  if (patched !== original) {
    fs.writeFileSync(controllerApiPath, patched, 'utf8');
  }
}

const controllerSwPath = path.join(rootDir, 'public', 'controller', 'controller.sw.js');
if (fs.existsSync(controllerSwPath)) {
  const original = fs.readFileSync(controllerSwPath, 'utf8');
  const patched = patchScramjetControllerSwJs(original);
  if (patched !== original) {
    fs.writeFileSync(controllerSwPath, patched, 'utf8');
  }
}
