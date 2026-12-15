import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, rmdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const cli = fileURLToPath(new URL('../scripts/cli.js', import.meta.url));
export const event = (socket, name) => once(socket, name, {signal: AbortSignal.timeout(5000)});

export async function fixture(t, foreign, entry = cli) {
  const dir = await mkdtemp(join(tmpdir(), 'Game Master test '));
  const listener = foreign ?? createServer();
  listener.listen(0, '127.0.0.1');
  await event(listener, 'listening');
  const port = listener.address().port;
  if (!foreign) await new Promise(resolve => listener.close(resolve));
  const env = {...process.env, GM_PORT:String(port), GM_DATA_DIR:dir, GM_TIMEOUT_MS:'5000'};
  async function run(args, exit = 0, overrides = {}) {
    const {code, stdout} = await new Promise(resolve => {
      execFile(process.execPath, [entry, ...args.split(' ')],
        {cwd:tmpdir(), env:{...env,...overrides}, timeout:10000, windowsHide:true},
        (err, stdout) => resolve({code:err?.code ?? 0, stdout}));
    });
    assert.equal(code, exit, args + ' ' + stdout);
    assert.match(stdout, /^[^\r\n]+\n$/);
    const result = JSON.parse(stdout);
    assert.equal(result.ok, exit === 0);
    return result;
  }
  t.after(async () => {
    if (foreign) foreign.close();
    else {
      try { await run('stop'); }
      catch (err) {
        await rmdir(dir).catch(() => {});
        throw err;
      }
    }
    await rm(dir, {recursive:true, force:true, maxRetries:10});
  });
  const url = 'http://127.0.0.1:' + port;
  const live = id => url.replace('http:', 'ws:') + '/api/v1/sessions/' + id + '/live';
  async function subscribe(id,headers) {
    const socket = new WebSocket(live(id), {origin:url,headers});
    t.after(() => socket.terminate());
    const messages = [];
    socket.on('message', raw => messages.push(JSON.parse(raw)));
    await event(socket, 'message');
    async function snapshots() {
      const pong = event(socket, 'pong');
      socket.ping();
      await pong;
      return messages.map(message => message.data);
    }
    return {socket, messages, snapshots};
  }
  return {run, url, live, subscribe, dir, env, dbPath:join(dir,'game.sqlite')};
}
