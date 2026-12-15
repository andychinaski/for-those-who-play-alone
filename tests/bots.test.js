import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {GameMaster} from '../scripts/core/game-master.js';
import {openStorage} from '../scripts/core/storage.js';
import {strategies} from '../scripts/bots/index.js';
import {randomFleet} from '../scripts/games/battleship.js';
import {createChess,getLegalActions,getView,playChess} from '../scripts/games/chess.js';
import {fixture} from './fixture.js';

function seeded(seed) {
  return ()=>((seed=seed*16807%2147483647)/2147483647);
}

test('complete local games use player views and the normal validation path',()=>{
  const random = seeded(91);
  const variants = [
    ['durak',{transfer:false}],['durak',{transfer:true}],
    ['battleship',{first:'model',repeat:true}],['battleship',{first:'human',repeat:false}],
    ['chess',{color:'black'}]
  ];
  const db = openStorage(':memory:');
  const gm = new GameMaster(db,'http://localhost',undefined,undefined,n=>Math.floor(random()*n));
  try {
    for (const [game,settings] of variants) {
      const {sessionId,matchId} = gm.change('create',null,{
        game,settings,opponent:'bot',requestId:randomUUID()
      },'human').data;
      const send = (viewer,version,action)=>gm.change('action',sessionId,{
        requestId:randomUUID(),matchId,expectedVersion:version,action
      },viewer);
      if (game==='battleship') send('human',0,{type:'place',ships:randomFleet(random)});
      let view=gm.state(sessionId,'human');
      let usedBot=0;
      while (view.result.status==='active') {
        assert.ok(view.version<420,game+' did not finish');
        const viewer = view.state.turn==='model'?'bot':'human';
        const perspective = gm.state(sessionId,viewer);
        assert.equal('fleets' in perspective.state || 'hands' in perspective.state || 'deck' in perspective.state,false);
        assert.ok(perspective.legal.length);
        const action = strategies[game](perspective,random);
        assert.ok(action);
        send(viewer,view.version,action);
        view=gm.state(sessionId,'human');
        if (viewer==='bot') usedBot++;
      }
      assert.ok(usedBot>0);
      assert.ok(game==='chess'?[null,'human','model'].includes(view.result.winner):
        ['human','model'].includes(view.result.winner));
      assert.equal(view.state.turn,null);
      assert.throws(()=>gm.state(sessionId,'model'),{code:'FORBIDDEN'});
    }
  } finally { db.close(); }
});

test('chess bot takes a forced mate on the public board',()=>{
  let state=createChess('white');
  for (const uci of ['f2f3','e7e5','g2g4']) state=playChess(state,state.turn,uci);
  const action=strategies.chess({state:getView(state),legal:getLegalActions(state,'model')});
  assert.equal(action.uci,'d8h4');
});

test('local HTTP creates both modes, queues bot turns and keeps chat and bot writes separate',async t=>{
  const {run,url}=await fixture(t);
  await run('start');
  const sessions=url+'/api/v1/sessions';
  const create=(body,origin=url)=>fetch(sessions,{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({requestId:randomUUID(),...body})
  });
  assert.equal((await create({game:'durak',opponent:'bot'},'http://other.test')).status,403);
  assert.equal((await create({game:'durak',opponent:'agent'})).status,403);
  for (const [game,settings] of [['durak',{transfer:false}],['battleship',{first:'human',repeat:false}],['chess',{color:'black'}]]) {
    const agent=(await run('create '+game)).data;
    assert.equal(agent.opponent,'agent');
    const created=await create({game,opponent:'bot',settings});
    assert.equal(created.status,201);
    const {data:start}=await created.json();
    assert.equal(start.opponent,'bot');
    assert.equal(start.chat,false);
    assert.deepEqual(start.settings,settings);
    await run('state '+start.sessionId,4);
    const path=sessions+'/'+start.sessionId;
    const get=async()=>(await (await fetch(path)).json()).data;
    async function waitFor(predicate) {
      for (let i=0;i<60;i++) {
        const payload=await get();
        if (predicate(payload)) return payload;
        await delay(50);
      }
      assert.fail('Bot did not move in '+game);
    }
    const post=async(pathSuffix,data,action)=>fetch(path+'/'+pathSuffix,{
      method:'POST',headers:{Origin:url,'Content-Type':'application/json'},
      body:JSON.stringify({requestId:randomUUID(),matchId:data.matchId,expectedVersion:data.version,action})
    });
    let view;
    if (game==='battleship') {
      assert.equal((await post('actions',start,{type:'place',ships:randomFleet()})).status,200);
      view=await waitFor(data=>data.state.phase==='playing'&&data.state.turn==='human');
    } else {
      view=await waitFor(data=>data.state.turn==='human');
    }
    const action=view.legal[0];
    assert.equal((await post('relay',view,action)).status,403);
    const response=await post('actions',view,action);
    assert.equal(response.status,200);
    const {data:moved}=await response.json();
    assert.equal(moved.version,view.version+1);
    if (moved.state.turn==='model') await waitFor(data=>data.version>moved.version);
    else assert.ok(view.version>start.version);
  }
});
