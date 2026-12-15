import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fixture,event} from './fixture.js';
import {token} from '../scripts/core/access.js';
import {randomFleet,label} from '../scripts/games/battleship.js';

test('private placement, chat-only fire, HTTP and WS redaction, restart, victory and rematch',async t=>{
  const {run,url,dir,subscribe}=await fixture(t);
  await run('start');
  const {sessionId:id,matchId}= (await run('create battleship --settings {"first":"model"}')).data;
  const base=url+'/api/v1/sessions/'+id;
  const headers={'X-GM-Model':token(await readFile(join(dir,'model.key')),id)};
  const live=await subscribe(id,headers);
  const ships=randomFleet();
  const post=(action,expectedVersion=0,auth={})=>fetch(base+'/actions',{
    method:'POST',headers:{Origin:url,'Content-Type':'application/json',...auth},
    body:JSON.stringify({matchId,expectedVersion,requestId:randomUUID(),action})
  });
  const action={type:'place',ships};
  assert.equal((await post(action,0,headers)).status,422);
  assert.equal((await post({type:'place',ships:[]})).status,422);
  await run('relay '+id+' place --params '+JSON.stringify({ships})+' --match '+matchId+' --version 0',4);
  const ready=event(live.socket,'message');
  const placed=await (await post(action)).json();
  assert.ok(placed.ok);
  await ready;
  const state=(await run('state '+id)).data;
  assert.equal(state.state.turn,'model');
  assert.equal(state.legal.length,100);
  const outputs=[state,placed,live.messages,(await run('history '+id)),await (await fetch(base)).json()];
  assert.doesNotMatch(JSON.stringify(outputs),/"(ships|fleets|humanFleet)"/);
  assert.ok(!JSON.stringify(outputs).includes(JSON.stringify(ships)));
  assert.equal((await post({type:'fire',cell:'A1'},1)).status,403);
  live.socket.terminate();
  await run('stop');
  await run('start');
  assert.deepEqual((await run('state '+id)).data,state);
  let version=1, data;
  for (const cell of ships.flat()) {
    const res=await post({type:'fire',cell:label(cell)},version++,headers);
    data=(await res.json()).data;
    assert.equal(data.version,version);
    if (cell===ships[0].at(-1)) {
      const [checked] = data.state.checked;
      assert.ok(checked);
      assert.ok(data.legal.every(move=>move.cell!==checked));
      const blocked = await post({type:'fire',cell:checked},version,headers);
      assert.equal(blocked.status,422);
      assert.equal((await blocked.json()).error.code,'INVALID_ACTION');
      const history = (await run('history '+id)).data;
      assert.equal(history.length,version);
      assert.deepEqual(history[0].events,[{type:'ready'}]);
      assert.deepEqual(history.at(-1).events,[{type:'fire',cell:label(cell),result:'sunk',size:ships[0].length}]);
      await run('stop');
      await run('start');
      assert.deepEqual((await run('state '+id)).data,data);
    }
  }
  assert.equal(data.result.winner,'model');
  const rematch=(await run('rematch '+id+' --match '+matchId+' --version '+version)).data;
  assert.notEqual(rematch.matchId,matchId);
  assert.equal(rematch.state.phase,'placement');
  assert.deepEqual(rematch.state.shots,[]);
});

test('black player, chat moves, saved chess game and checkmate',async t=>{
  const {run}=await fixture(t);
  await run('start');
  const {sessionId:id,matchId}= (await run('create chess --settings {"color":"black"}')).data;
  let v=0;
  for (const uci of ['f2f3','e7e5','g2g4','d8h4']) {
    await run((v%2?'relay ':'action ')+id+' move --params '+JSON.stringify({uci})+' --match '+matchId+' --version '+v++);
    if (v===2) { await run('stop'); await run('start'); }
  }
  assert.deepEqual((await run('state '+id)).data.result,{status:'finished',winner:'human',reason:'mate'});
});
