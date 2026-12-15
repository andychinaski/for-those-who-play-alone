import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID,randomBytes } from 'node:crypto';
import { copyFileSync,mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { WebSocket } from 'ws';
import { GameMaster } from '../scripts/core/game-master.js';
import { openStorage } from '../scripts/core/storage.js';
import { accessFor,token } from '../scripts/core/access.js';
import { httpHandler } from '../scripts/transport/http.js';
import { attachLive } from '../scripts/transport/websocket.js';
import * as counter from './counter.js';
import * as duel from './duel.js';

function directory() {
  const dir = mkdtempSync(join(tmpdir(),'gm-protocol-'));

  return dir;
}

test('G2-01 migrate a copy of a G1 database with a recorded move', t => {
  const dir = directory();
  const old = join(dir,'old.sqlite'), copy = join(dir,'copy.sqlite');
  const db = new DatabaseSync(old);
  db.exec(readFileSync(new URL('../scripts/migrations/001.sql',import.meta.url),'utf8'));
  db.exec(`PRAGMA user_version=1;
    INSERT INTO sessions VALUES ('s','counter','now');
    INSERT INTO matches VALUES ('m','s',1,1,'{"value":1}','now',NULL);
    INSERT INTO requests VALUES ('r','hash',200,'{}','now');
    INSERT INTO actions VALUES ('m',1,'r','{"type":"increment"}','now')`);
  db.close();
  copyFileSync(old,copy);
  const migrated = openStorage(copy);
  try {
    const production = new GameMaster(migrated,'http://localhost');
    assert.deepEqual(production.sessions(),[]);
    assert.throws(()=>production.state('s','model'),{code:'SESSION_NOT_FOUND'});
    const gm = new GameMaster(migrated,'http://localhost',undefined,{counter});
    assert.equal(gm.state('s','model').state.value,1);
    assert.equal(gm.state('s','model').version,1);
    assert.equal(gm.history('s','model',10)[0].events[0].type,'increment');
    assert.equal(gm.change('rematch','s',{requestId:randomUUID(),matchId:'m',expectedVersion:1},'model').data.version,0);
    assert.equal(migrated.prepare("SELECT json_extract(result_json,'$.status') status FROM matches WHERE id='m'").get().status,'interrupted');
  } finally { migrated.close(); rmSync(dir,{recursive:true}); }
});

test('G2-02/03 separate views, replay, permissions, history, reconnect and CLI', async t => {
  const dir = directory();
  const key = randomBytes(32), model = randomBytes(32);
  for (const [name,value] of Object.entries({control:key,model}))
    writeFileSync(join(dir,name+'.key'),value);
  const db = openStorage(join(dir,'game.sqlite'));
  const server = createServer();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const port = server.address().port, url = 'http://127.0.0.1:'+port;
  const bootId = randomUUID();
  const context = {config:{url},key,access:accessFor(dir),getGame:()=>gm,bootId,getStatus:()=>({running:true,bootId})};
  const live = attachLive(server,context);
  const gm = new GameMaster(db,url,live.publish,{duel});
  server.on('request',httpHandler(context));
  t.after(() => {live.close();server.close();db.close();rmSync(dir,{recursive:true,maxRetries:5});});
  const cli = async (...args) => {
    const {stdout,stderr} = await promisify(execFile)(process.execPath,['scripts/cli.js',...args],{
      env:{...process.env,GM_PORT:String(port),GM_DATA_DIR:dir},windowsHide:true});
    assert.doesNotMatch(stdout+stderr,/human-canary/);
    return JSON.parse(stdout).data;
  };
  const created = await cli('create','duel','--settings','{}');
  const {sessionId:id,matchId} = created;
  const other = await cli('create','duel');
  const path = '/api/v1/sessions/'+id;
  const control = {'X-GM-Control':key.toString('hex')};
  const ai = {'X-GM-Model':token(model,id)};
  async function call(suffix,headers,body,status=200) {
    const res = await fetch(url+path+suffix,{method:body?'POST':'GET',headers:{
      Origin:url,'Content-Type':'application/json',...headers},body:body ? JSON.stringify(body) : undefined,signal:AbortSignal.timeout(3000)});
    const result = await res.json();
    assert.equal(res.status,status,JSON.stringify(result.error));
    assert.doesNotMatch(JSON.stringify(result),status >= 400 ? /canary/ : !headers['X-GM-Model'] ? /model-canary/ : /human-canary/);
    assert.equal(res.headers.has('set-cookie'),false);
    return {data:result.data};
  }
  const human = {};
  assert.equal((await call('',human)).data.state.mine,'human-canary-93');
  assert.equal((await call('',ai)).data.state.mine,'model-canary-72');
  assert.doesNotMatch(await (await fetch(created.viewUrl)).text(),/canary/);
  await call('',control,null,403);
  await call('',{'X-GM-Model':token(model,other.sessionId)},null,403);
  const listen = async headers => {
    const ws = new WebSocket(url.replace('http','ws')+path+'/live',{origin:url,headers});
    const messages = [];
    ws.on('message',raw=>messages.push(JSON.parse(raw).data));
    await once(ws,'message',{signal:AbortSignal.timeout(3000)});
    return {ws,messages};
  };
  const h = await listen(human), m = await listen(ai);
  const body = {requestId:randomUUID(),matchId,expectedVersion:0,action:{type:'pass'}};
  await call('/actions',ai,{...body,actor:'human'},400);
  await call('/actions',ai,body,422);
  await call('/relay',ai,body,403);
  await call('/actions',control,body,403);
  assert.equal(gm.state(id,'human').version,0);
  const first = await call('/actions',human,body);
  await call('/actions',ai,body,409);
  assert.equal((await cli('legal',id)).length,2);
  const final = await cli('action',id,'pass','--match',matchId,'--version','1');
  assert.equal(final.result.status,'finished');
  assert.deepEqual((await call('/actions',human,body)).data,first.data);
  assert.equal((await cli('history',id,'--limit','1')).length,1);
  assert.equal((await call('/history',human)).data.length,2);
  await call('/history?limit=101',ai,null,400);
  for (const socket of [h,m]) {
    const pong = once(socket.ws,'pong',{signal:AbortSignal.timeout(3000)});
    socket.ws.ping();
    await pong;
    assert.deepEqual(socket.messages.map(d=>d.version),[0,1,2]);
    assert.doesNotMatch(JSON.stringify(socket.messages),socket===h?/model-canary/:/human-canary/);
    socket.ws.close();
  }
  assert.equal((await listen(human)).messages[0].version,2);
  const chat = await cli('create','duel','--chat','true');
  const relay = {matchId:chat.matchId,requestId:randomUUID(),expectedVersion:0,action:{type:'hide'}};
  assert.throws(()=>gm.change('relay',chat.sessionId,relay,'model'),{code:'FORBIDDEN'});
  const receipt = await cli('relay',chat.sessionId,'pass','--match',chat.matchId,'--version','0');
  assert.deepEqual(receipt,{sessionId:chat.sessionId,matchId:chat.matchId,version:1});
});
