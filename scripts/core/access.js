import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const token = (key,scope) => createHmac('sha256',key).update(scope).digest('hex');
export function matches(value, expected) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) &&
    timingSafeEqual(Buffer.from(value),Buffer.from(expected));
}
export function accessFor(dir) {
  const model = readFileSync(join(dir,'model.key'));
  if (model.length !== 32) throw new Error('Invalid model key');
  return {
    viewer(req,id) {
      const signature = req.headers['x-gm-model'];
      if (signature !== undefined)
        return matches(signature,token(model,id)) ? 'model' : undefined;
      if (id !== 'create' && req.headers['x-gm-control'] === undefined) return 'human';
    }
  };
}
