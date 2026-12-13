import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { homedir } from 'node:os';
import { readFileSync } from 'node:fs';
const root = fileURLToPath(new URL('../../', import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(root,'package.json'),'utf8'));
export const appVersion = manifest.version;
function integer(name, fallback, min, max) {
  const value = process.env[name] ?? String(fallback);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < min || Number(value) > max) throw new Error(`Invalid ${name}`);
  return Number(value);
}
export function loadConfig() {
  const port = integer('GM_PORT', manifest.skill ? 47865 : 47864, 1, 65535);
  const timeout = integer('GM_TIMEOUT_MS', 5000, 1, 2147483647);
  const dataDir = process.env.GM_DATA_DIR ?? (manifest.skill ?
    path.join(homedir(),'.play-alone') : path.join(root,'runtime'));
  if (!path.isAbsolute(dataDir)) throw new Error('GM_DATA_DIR must be absolute');
  return { port, timeout, dataDir, url: `http://127.0.0.1:${port}` };
}
