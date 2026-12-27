import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStorage } from '../scripts/core/storage.js';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { fixture, event } from './fixture.js';
import { token } from '../scripts/core/access.js';

async function opening(dir,url,game) {
  const {sessionId:id,matchId,state} = game;
  const model = {'X-GM-Model':token(await readFile(join(dir,'model.key')),id)};
  const human = state.turn === 'human';
  const headers = human ? {Origin:url} : model;
  const view = human ? (await (await fetch(url+'/api/v1/sessions/'+id,{headers})).json()).data : game;
  const card = view.state.hand[0];
  const command = (human?'relay':'action')+' '+id+' attack --params '+JSON.stringify({card})+' --match '+matchId+' --version 0';
  return {model,headers,command,card};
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
  const timeout = await run('create durak',3,{GM_TIMEOUT_MS:'150'});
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
  for (const command of ['start','status','stop','create durak'])
    assert.equal((await run(command,4)).error.code,'PORT_IN_USE');
  assert.equal(await (await fetch(url)).text(),'foreign');
  assert.ok(keys.every(key => key === undefined));
});

test('G1-04/05/06/08/12 isolated broadcasts, validation, rollback and concurrent writes', async t => {
  const {run,dir,dbPath,url,live,subscribe} = await fixture(t);
  const {data:server} = await run('start');
  assert.deepEqual((await run('games')).data,['durak','battleship','chess','ticTacToe','minesweeper','solitaire']);
  for (const removed of ['counter','duel']) assert.equal((await run('create '+removed,4)).error.code,'UNKNOWN_GAME');
  const {data:a} = await run('create durak');
  const {data:b} = await run('create durak');
  const id = a.sessionId;
  const {model,headers:player,card} = await opening(dir,url,a);
  const otherModel = (await opening(dir,url,b)).model;
  const [first,second,other] = await Promise.all([subscribe(id,model),subscribe(id,model),subscribe(b.sessionId,otherModel)]);
  assert.equal(first.messages[0].bootId,server.bootId);
  assert.notEqual(first.messages[0].connectionId,second.messages[0].connectionId);
  assert.equal((await run('status')).data.connections,3);
  assert.equal((await run('unknown',2)).error.code,'UNKNOWN_COMMAND');
  assert.equal((await run('create missing',4)).error.code,'UNKNOWN_GAME');
  const body = {matchId:a.matchId, expectedVersion:0, requestId:randomUUID(), action:{type:'attack',card}};
  async function post(data, headers = player) {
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
    [{...body,action:{...body.action,value:42}},422,'INVALID_ACTION'],
    [body,415,'CONTENT_TYPE',{...player,'Content-Type':'text/plain'}],
    [body,403,'FORBIDDEN',{}],
    [body,403,'FORBIDDEN',{...player,Origin:'https://example.org'}]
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
    const updated = (await run('state '+id)).data;
    assert.equal(updated.version,1);
    assert.equal(updated.state.table[0].attack,card);
    assert.deepEqual(await first.snapshots(),[a,updated]);
    assert.deepEqual(await second.snapshots(),[a,updated]);
    assert.deepEqual(await other.snapshots(),[b]);
    assert.deepEqual((await run('state '+b.sessionId)).data,b);
  } finally { db.close(); }
});

test('G1-07/09/10 restart, replay, resubscribe and rematch', async t => {
  const {run,subscribe,dbPath,dir,url} = await fixture(t);
  const {data:initial} = await run('start');
  const create = 'create durak --chat true --request-id '+randomUUID();
  const created = await run(create);
  assert.deepEqual(await run(create),created);
  const {sessionId:id,matchId} = created.data;
  const {model,command:action} = await opening(dir,url,created.data);
  const first = await subscribe(id,model);
  const command = action+' --request-id '+randomUUID();
  const saved = await run(command);
  const snapshot = (await run('state '+id)).data;
  assert.deepEqual(await first.snapshots(),[created.data,snapshot]);
  const closed = event(first.socket,'close');
  await run('stop');
  assert.equal((await closed)[0],1001);
  const {data:next} = await run('start');
  assert.notEqual(next.bootId,initial.bootId);
  const second = await subscribe(id,model);
  assert.equal(second.messages[0].bootId,next.bootId);
  assert.notEqual(first.messages[0].connectionId,second.messages[0].connectionId);
  assert.deepEqual(await run(command),saved);
  assert.equal((await run(command.replace('attack','transfer'),4)).error.code,'REQUEST_ID_REUSED');
  assert.deepEqual(await second.snapshots(),[snapshot]);
  const rematch = 'rematch '+id+' --match '+matchId+' --version 1 --request-id '+randomUUID();
  const result = await run(rematch);
  assert.deepEqual(await run(rematch),result);
  assert.notEqual(result.data.matchId,matchId);
  assert.equal(result.data.sessionId,id);
  assert.equal(result.data.version,0);
  assert.equal(result.data.state.hand.length,6);
  assert.equal((await run(action,4)).error.code,'MATCH_CONFLICT');
  assert.deepEqual((await run('state '+id)).data,result.data);
  assert.deepEqual(await second.snapshots(),[snapshot,result.data]);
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
  db.exec('PRAGMA user_version=999');
  db.close();
  const original = await readFile(dbPath);
  assert.equal((await run('start',1)).error.code,'START_FAILED');
  assert.equal((await run('status')).data.running,false);
  assert.equal((await run('start',1,{GM_DATA_DIR:dbPath})).error.code,'LOCAL_ERROR');
  assert.deepEqual(await readFile(dbPath),original);
});

test('G1-13 confirmed action survives forced termination of the test server', async t => {
  const {run,subscribe,dir,url} = await fixture(t);
  const {data:server} = await run('start');
  assert.equal(server.reused,false);
  const {data:game} = await run('create durak --chat true');
  const {sessionId} = game;
  const {model,command,card} = await opening(dir,url,game);
  const {socket} = await subscribe(sessionId,model);
  await run(command);
  const saved = await run('state '+sessionId);
  assert.equal(saved.data.state.table[0].attack,card);
  assert.equal((await run('status')).data.bootId,server.bootId);
  const closed = event(socket,'close');
  process.kill(server.pid,'SIGKILL');
  await closed;
  assert.notEqual((await run('start')).data.bootId,server.bootId);
  assert.deepEqual((await run('state '+sessionId)).data,saved.data);
});
