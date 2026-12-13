import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const token = (key,scope) => createHmac('sha256',key).update(scope).digest('hex');
export function matches(value, expected) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) &&
    timingSafeEqual(Buffer.from(value),Buffer.from(expected));
}
export function accessFor(dir) {
  const model = readFileSync(join(dir,'model.key'));
  const human = readFileSync(join(dir,'human.key'));
  if (model.length !== 32 || human.length !== 32) throw new Error('Invalid player key');
  return {
    issue(id) {
      try { writeFileSync(join(dir,id+'.key'),token(human,id),{flag:'wx',mode:0o600}); }
      catch (err) { if (err.code !== 'EEXIST') throw err; }
    },
    verify(id,code) { return matches(code,token(human,id)); },
    viewer(req,id) {
      if (matches(req.headers['x-gm-model'],token(model,id))) return 'model';
      const cookie = req.headers.cookie?.split(/;\s*/).find(item => item.startsWith('gm='));
      if (id !== 'create' && this.verify(id,cookie?.slice(3))) return 'human';
    }
  };
}
