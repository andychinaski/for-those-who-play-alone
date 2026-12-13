import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { openStorage } from '../scripts/core/storage.js';

const cli = fileURLToPath(new URL('../scripts/cli.js', import.meta.url));
const event = (socket, name) => once(socket, name, {signal: AbortSignal.timeout(5000)});

async function fixture(t, foreign) {
  const dir = await mkdtemp(join(tmpdir(), 'G1 test '));
  const listener = foreign ?? createServer();
  listener.listen(0, '127.0.0.1');
  await event(listener, 'listening');
  const port = listener.address().port;
  if (!foreign) await new Promise(resolve => listener.close(resolve));
  const env = {...process.env, GM_PORT:String(port), GM_DATA_DIR:dir, GM_TIMEOUT_MS:'5000'};
  async function run(args, exit = 0, overrides = {}) {
    const {code, stdout} = await new Promise(resolve => {
      execFile(process.execPath, [cli, ...args.split(' ')],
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
  async function subscribe(id) {
    const socket = new WebSocket(live(id), {origin:url});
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
  return {run, url, live, subscribe, dir, dbPath:join(dir,'game.sqlite')};
}

test('G1-01/03 parallel and sequential starts, different cwd and spaced data path', async t => {
  const {run} = await fixture(t);
  const [a,b] = await Promise.all([run('start'),run('start')]);
  assert.equal(a.data.bootId,b.data.bootId);
  assert.notEqual(a.data.reused,b.data.reused);
  for (let i=0; i<2; i++) {
    const {data} = await run('start');
    assert.equal(data.reused,true);
    assert.equal(data.bootId,a.data.bootId);
  }
  assert.equal((await run('status')).data.pid,a.data.pid);
  assert.equal((await run('start',4,{GM_PORT:'1'})).error.code,'PORT_MISMATCH');
  assert.equal((await run('start',2,{GM_PORT:'0'})).error.code,'INVALID_ARGUMENT');
  assert.equal((await run('start',2,{GM_DATA_DIR:'relative'})).error.code,'INVALID_ARGUMENT');
});

test('timeout while reading a partial response retains the request ID', async t => {
  const {run} = await fixture(t,createServer((req,res) => res.write('{')));
  const timeout = await run('create counter',3,{GM_TIMEOUT_MS:'150'});
  assert.equal(timeout.error.code,'TIMEOUT');
  assert.ok(timeout.requestId);
});

test('G1-02 foreign HTTP service receives no control key and stays alive', async t => {
  const keys = [];
  const server = createServer((req,res) => {
    keys.push(req.headers['x-gm-control']);
    res.end('foreign');
  });
  const {run,url} = await fixture(t,server);
  for (const command of ['start','status','stop','create counter'])
    assert.equal((await run(command,4)).error.code,'PORT_IN_USE');
  assert.equal(await (await fetch(url)).text(),'foreign');
  assert.ok(keys.every(key => key === undefined));
});

test('G1-04/05/06/08/12 isolated broadcasts, validation, rollback and concurrent writes', async t => {
  const {run,dir,dbPath,url,live,subscribe} = await fixture(t);
  const {data:server} = await run('start');
  const {data:a} = await run('create counter');
  const {data:b} = await run('create counter');
  const id = a.sessionId;
  const [first,second,other] = await Promise.all([subscribe(id),subscribe(id),subscribe(b.sessionId)]);
  assert.equal(first.messages[0].bootId,server.bootId);
  assert.notEqual(first.messages[0].connectionId,second.messages[0].connectionId);
  assert.equal((await run('status')).data.connections,3);
  assert.equal((await run('unknown',2)).error.code,'UNKNOWN_COMMAND');
  assert.equal((await run('create missing',4)).error.code,'UNKNOWN_GAME');
  const key = (await readFile(join(dir,'control.key'))).toString('hex');
  const body = {matchId:a.matchId, expectedVersion:0, requestId:randomUUID(), action:{type:'increment'}};
  async function post(data, headers = {'X-GM-Control':key}) {
    const response = await fetch(url+'/api/v1/sessions/'+id+'/actions', {
      method:'POST', headers:{'Content-Type':'application/json',...headers},
      body:typeof data === 'string' ? data : JSON.stringify(data), signal:AbortSignal.timeout(5000)
    });
    return [response.status,await response.json()];
  }
  for (const [data,status,code,headers] of [
    ['{',400,'INVALID_JSON'], ['x'.repeat(16385),413,'BODY_TOO_LARGE'],
    [{...body,action:{type:'invalid'}},422,'INVALID_ACTION'],
    [{...body,expectedVersion:-1},400,'INVALID_ARGUMENT'],
    [{...body,action:{type:'increment',value:42}},400,'INVALID_ARGUMENT'],
    [body,415,'CONTENT_TYPE',{'X-GM-Control':key,'Content-Type':'text/plain'}],
    [body,403,'FORBIDDEN',{}],
    [body,403,'FORBIDDEN',{'X-GM-Control':key,Origin:'https://example.org'}]
  ]) {
    const [actual,result] = await post(data,headers);
    assert.equal(actual,status);
    assert.equal(result.error.code,code);
  }
  for (const path of ['/runtime/game.sqlite','/control.key','/scripts/server.js','/s/'+randomUUID()])
    assert.equal((await fetch(url+path)).status,404);
  const rejected = new WebSocket(live(id), {origin:'https://example.org'});
  const [err] = await event(rejected,'error');
  assert.match(err.message,/403/);
  const db = openStorage(dbPath);
  try {
    db.exec("CREATE TRIGGER reject_action BEFORE INSERT ON actions BEGIN SELECT RAISE(ABORT,'test'); END");
    const [status,result] = await post(body);
    assert.equal(status,500);
    assert.equal(result.error.code,'STORAGE_ERROR');
    assert.deepEqual((await run('state '+id)).data,a);
    assert.equal(db.prepare('SELECT count(*) n FROM actions').get().n,0);
    assert.equal(db.prepare('SELECT count(*) n FROM requests').get().n,2);
    db.exec('DROP TRIGGER reject_action');
    const results = await Promise.all([post(body),post({...body,requestId:randomUUID()})]);
    assert.deepEqual(results.map(r=>r[0]).sort(),[200,409]);
    assert.equal(results.find(r=>r[0]===409)[1].error.code,'VERSION_CONFLICT');
    assert.equal(db.prepare('SELECT count(*) n FROM actions').get().n,1);
    const updated = {...a,version:1,state:{value:1}};
    assert.deepEqual(await first.snapshots(),[a,updated]);
    assert.deepEqual(await second.snapshots(),[a,updated]);
    assert.deepEqual(await other.snapshots(),[b]);
    assert.deepEqual((await run('state '+b.sessionId)).data,b);
  } finally { db.close(); }
});

test('G1-07/09/10 restart, replay, resubscribe and rematch', async t => {
  const {run,subscribe,dbPath} = await fixture(t);
  const {data:initial} = await run('start');
  const create = 'create counter --request-id '+randomUUID();
  const created = await run(create);
  assert.deepEqual(await run(create),created);
  const {sessionId:id,matchId} = created.data;
  const first = await subscribe(id);
  const action = 'action '+id+' increment --match '+matchId+' --version 0';
  const command = action+' --request-id '+randomUUID();
  const saved = await run(command);
  assert.deepEqual(await first.snapshots(),[created.data,saved.data]);
  const closed = event(first.socket,'close');
  await run('stop');
  assert.equal((await closed)[0],1001);
  const {data:next} = await run('start');
  assert.notEqual(next.bootId,initial.bootId);
  const second = await subscribe(id);
  assert.equal(second.messages[0].bootId,next.bootId);
  assert.notEqual(first.messages[0].connectionId,second.messages[0].connectionId);
  assert.deepEqual(await run(command),saved);
  assert.equal((await run(command.replace('increment','other'),4)).error.code,'REQUEST_ID_REUSED');
  assert.deepEqual(await second.snapshots(),[saved.data]);
  const rematch = 'rematch '+id+' --match '+matchId+' --version 1 --request-id '+randomUUID();
  const result = await run(rematch);
  assert.deepEqual(await run(rematch),result);
  assert.notEqual(result.data.matchId,matchId);
  assert.deepEqual(result.data,{...created.data,matchId:result.data.matchId});
  assert.equal((await run(action,4)).error.code,'MATCH_CONFLICT');
  assert.deepEqual((await run('state '+id)).data,result.data);
  assert.deepEqual(await second.snapshots(),[saved.data,result.data]);
  const db = openStorage(dbPath);
  try {
    assert.ok(db.prepare('SELECT closed_at FROM matches WHERE id=?').get(matchId).closed_at);
    assert.equal(db.prepare('SELECT count(*) n FROM actions').get().n,1);
  } finally { db.close(); }
});

test('G1-11 repeated stop and failed startup preserve data', async t => {
  const {run,dbPath} = await fixture(t);
  await run('start');
  await run('stop');
  assert.equal((await run('stop')).data.alreadyStopped,true);
  const db = openStorage(dbPath);
  db.exec('PRAGMA user_version=2');
  db.close();
  const original = await readFile(dbPath);
  assert.equal((await run('start',1)).error.code,'START_FAILED');
  assert.equal((await run('status')).data.running,false);
  assert.equal((await run('start',1,{GM_DATA_DIR:dbPath})).error.code,'LOCAL_ERROR');
  assert.deepEqual(await readFile(dbPath),original);
});

test('G1-13 confirmed action survives forced termination of the test server', async t => {
  const {run,subscribe} = await fixture(t);
  const {data:server} = await run('start');
  assert.equal(server.reused,false);
  const {data:{sessionId,matchId}} = await run('create counter');
  const {socket} = await subscribe(sessionId);
  const saved = await run('action '+sessionId+' increment --match '+matchId+' --version 0');
  assert.equal(saved.data.state.value,1);
  assert.equal((await run('status')).data.bootId,server.bootId);
  const closed = event(socket,'close');
  process.kill(server.pid,'SIGKILL');
  await closed;
  assert.notEqual((await run('start')).data.bootId,server.bootId);
  assert.deepEqual((await run('state '+sessionId)).data,saved.data);
});
