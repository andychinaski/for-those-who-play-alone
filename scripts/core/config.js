import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../../', import.meta.url));
function integer(name, fallback, min, max) {
  const value = process.env[name] ?? String(fallback);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < min || Number(value) > max) throw new Error(`Invalid ${name}`);
  return Number(value);
}
export function loadConfig() {
  const port = integer('GM_PORT', 47864, 1, 65535);
  const timeout = integer('GM_TIMEOUT_MS', 5000, 1, 2147483647);
  const dataDir = process.env.GM_DATA_DIR ?? path.join(root, 'runtime');
  if (!path.isAbsolute(dataDir)) throw new Error('GM_DATA_DIR must be absolute');
  return { port, timeout, dataDir, url: `http://127.0.0.1:${port}` };
}
