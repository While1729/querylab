/**
 * Copies the sql.js WebAssembly binary into public/ so QueryLab never depends
 * on a CDN at runtime. Runs on postinstall, predev, and prebuild.
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'node_modules/sql.js/dist/sql-wasm.wasm');
const targetDir = resolve(root, 'public');
const target = resolve(targetDir, 'sql-wasm.wasm');

if (!existsSync(source)) {
  console.error('[copy-wasm] sql.js is not installed yet. Run `npm install` first.');
  process.exit(1);
}

mkdirSync(targetDir, { recursive: true });
copyFileSync(source, target);

const sizeKb = (statSync(target).size / 1024).toFixed(0);
console.log(`[copy-wasm] public/sql-wasm.wasm ready (${sizeKb} KB)`);