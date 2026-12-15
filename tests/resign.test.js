import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {GameMaster} from '../scripts/core/game-master.js';
import {openStorage} from '../scripts/core/storage.js';
import {event,fixture} from './fixture.js';

test('leaving an active game ends it once, preserves the board and records a loss',()=>{
  const db=openStorage(':memory:');
  const snapshots=[];
  try {
    const gm=new GameMaster(db,'http://localhost',id=>snapshots.push(gm.state(id,'human')));
    for (const game of ['durak','battleship','chess']) for (const opponent of ['agent','bot']) {
      const mode=opponent==='bot'?'human':'model';
      const {sessionId,matchId}=gm.change('create',null,{
        game,opponent,requestId:randomUUID()
      },mode).data;
      const before=gm.state(sessionId,'human');
      const body={matchId,requestId:randomUUID()};
      assert.throws(()=>gm.change('resign',sessionId,body,opponent==='bot'?'bot':'model'),{code:'FORBIDDEN'});
      assert.throws(()=>gm.change('resign',sessionId,{...body,matchId:randomUUID()},'human'),{code:'MATCH_CONFLICT'});
      const {data:ended}=gm.change('resign',sessionId,body,'human');
      assert.deepEqual(ended.result,{status:'finished',winner:'model',reason:'resigned'});
      assert.deepEqual(ended.stats,{...before.stats,model:before.stats.model+1});
      assert.equal(ended.state.turn,null);
      assert.equal(ended.state.phase,'finished');
      assert.equal(ended.version,before.version+1);
      assert.equal(ended.state.board,before.state.board);
      assert.deepEqual(ended.state.hand,before.state.hand);
      assert.deepEqual(ended.state.shots,before.state.shots);
      assert.deepEqual(gm.legal(sessionId,'human'),[]);
      assert.deepEqual(gm.history(sessionId,'human',10),[{version:ended.version,actor:'human',events:[{type:'resign'}]}]);
      assert.deepEqual(snapshots.at(-1),ended);
      assert.equal(gm.change('resign',sessionId,body,'human').replay,true);
      assert.deepEqual(gm.change('resign',sessionId,{...body,requestId:randomUUID()},'human').data,ended);
      assert.deepEqual(gm.state(sessionId,'human').stats,ended.stats);
    }
    assert.equal(snapshots.length,12);
  } finally {db.close();}
});

test('HTTP resignation requires the player origin and publishes the completed match',async t=>{
  const {run,url,subscribe}=await fixture(t);
  await run('start');
  const {sessionId,matchId}=(await run('create chess --chat true')).data;
  const live=await subscribe(sessionId);
  const post=origin=>fetch(url+'/api/v1/sessions/'+sessionId+'/resign',{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({matchId,requestId:randomUUID()})
  });
  assert.equal((await post('http://other.test')).status,403);
  const updated=event(live.socket,'message');
  const response=await post(url);
  assert.equal(response.status,200);
  assert.equal((await response.json()).data.result.winner,'model');
  assert.equal(JSON.parse((await updated)[0]).data.result.reason,'resigned');
});
