import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomBytes,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {accessFor,token} from '../scripts/core/access.js';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync,readdirSync} from 'node:fs';
import {WebSocket} from 'ws';
import {openStorage} from '../scripts/core/storage.js';
import {GameMaster} from '../scripts/core/game-master.js';
import {attachLive} from '../scripts/transport/websocket.js';
import {httpHandler} from '../scripts/transport/http.js';

test('Play Alone screens, media and live human view after move and rematch', {timeout:8000}, async t=>{
  const db=openStorage(':memory:');
  const server=createServer();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  const dir=mkdtempSync(join(tmpdir(),'play-alone-'));
  const model=randomBytes(32);
  const modelPath=join(dir,'model.key');
  writeFileSync(modelPath,model);
  t.after(()=>{unlinkSync(modelPath);rmdirSync(dir)});
  const opts={config:{url},getGame:()=>game,access:accessFor(dir)};
  const live=attachLive(server,opts);
  const game=new GameMaster(db,url,live.publish);
  server.on('request',httpHandler({...opts,key:randomBytes(32)}));
  t.after(()=>{live.close();server.close();db.close()});
  const {sessionId:id,matchId}=game.change('create',undefined,{
    game:'durak',settings:{transfer:false},chat:true,requestId:randomUUID()
  },'model').data;
  for (const path of ['/','/settings/durak?transfer=false','/s/'+id,'/style.css','/client.js',
    ...readdirSync('dist/assets').map(file=>'/assets/'+file)]) {
    const response=await fetch(url+path);
    assert.equal(response.status,200,path);
    if (path.endsWith('.wav')) assert.equal(response.headers.get('content-type'),'audio/wav');
    await response.arrayBuffer();
  }
  const base='/api/v1/sessions/'+id;
  const view=await fetch(url+base);
  assert.equal(view.headers.has('set-cookie'),false);
  assert.equal((await view.json()).data.viewer,'human');
  assert.equal((await fetch(url+base+'/access',{method:'POST'})).status,404);
  const ai=await fetch(url+base,{headers:{'X-GM-Model':token(model,id)}});
  assert.equal((await ai.json()).data.viewer,'model');
  assert.equal((await fetch(url+base,{headers:{'X-GM-Model':'invalid'}})).status,403);
  const ws=new WebSocket(url.replace('http:','ws:')+base+'/live',{origin:url});
  t.after(()=>ws.terminate());
  const read=async()=>JSON.parse((await once(ws,'message'))[0]).data;
  const first=await read();
  assert.equal(first.state.transfer,false);
  assert.deepEqual(first.stats,{number:1,human:0,model:0});
  assert.equal(first.viewer,'human');
  assert.equal(first.state.hand.length,6);
  assert.equal(game.state(id,'model').stats,undefined);
  const kind=first.state.turn==='human'?'relay':'action';
  const next=read();
  game.change(kind,id,{requestId:randomUUID(),matchId,expectedVersion:0,
    action:game.legal(id,first.state.turn)[0]},'model');
  assert.equal((await next).state.table.length,1);
  const replay=read();
  game.change('rematch',id,{requestId:randomUUID(),matchId,expectedVersion:1},'model');
  assert.deepEqual((await replay).stats,{number:2,human:0,model:0});
});
