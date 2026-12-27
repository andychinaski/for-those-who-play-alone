import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomInt} from 'node:crypto';
import * as tic from '../scripts/games/tic-tac-toe.js';
import * as mine from '../scripts/games/minesweeper.js';
import * as sol from '../scripts/games/solitaire.js';
import {chooseTicTacToe} from '../scripts/bots/tic-tac-toe.js';
import {openStorage} from '../scripts/core/storage.js';
import {fixture} from './fixture.js';
import {GameMaster} from '../scripts/core/game-master.js';
test('perfect bot never loses as either mark',()=>{
  function visit(s){
    if(!s.turn){assert.notEqual(s.winner,'human');return;}
    const legal=tic.getLegalActions(s,s.turn);
    for(const a of s.turn==='model'?[chooseTicTacToe({state:s,legal,settings:{difficulty:'perfect'}})]:legal)visit(tic.applyAction(s,s.turn,a).state);
  }
  for(const sign of ['X','O'])visit(tic.init({sign},[],randomInt));
});
test('mine first reveal safe on every difficulty and view hides mines',()=>{
  for(const level of Object.keys(mine.levels))for(const cell of [0,4,40]){
    let s=mine.init({level});
    s=mine.applyAction(s,'human',{type:'open',cell}).state;
    assert.equal(mine.getView(s).cells[cell],0);
    assert.equal('mines' in mine.getView(s),false);
    mine.assertState(s);
  }
});
test('solitaire draw-three, passes, undo, transfers and conservation',()=>{
  let s=sol.init({draw:3,passes:3},[],randomInt);
  const initial=structuredClone(s.position);
  for(let i=0;i<8;i++)s=sol.applyAction(s,'human',{type:'draw'}).state;
  assert.equal(s.position.stock.length,0);
  s=sol.applyAction(s,'human',{type:'draw'}).state;
  assert.equal(s.position.pass,2);
  s=sol.applyAction(s,'human',{type:'undo'}).state;
  assert.equal(s.position.pass,1);
  while(s.undo.length)s=sol.applyAction(s,'human',{type:'undo'}).state;
  assert.deepEqual(s.position,initial);
  for(let i=0;i<100&&s.turn;i++){
    const actions=sol.getLegalActions(s,'human').filter(a=>!['undo','restart'].includes(a.type));
    if(!actions.length)break;
    s=sol.applyAction(s,'human',actions[randomInt(actions.length)]).state;
    sol.assertState(s);
    assert.equal('initial' in sol.getView(s),false);
  }
});
test('solo commands persist and replay without duplicate moves',()=>{
  const db=openStorage(':memory:'),gm=new GameMaster(db,'http://localhost');
  for(const game of ['minesweeper','solitaire']){
    const d=gm.change('create',null,{game,opponent:'solo',requestId:randomUUID()},'human').data;
    assert.throws(()=>gm.state(d.sessionId,'model'),{code:'FORBIDDEN'});
    const action=d.legal.find(a=>['open','draw'].includes(a.type));
    const body={matchId:d.matchId,expectedVersion:d.version,requestId:randomUUID(),action};
    const n=gm.change('action',d.sessionId,body,'human').data;
    assert.equal(n.version,1);
    assert.deepEqual(gm.change('action',d.sessionId,body,'human').data,n);
    assert.deepEqual(new GameMaster(db,'http://localhost').state(d.sessionId,'human'),n);
  }
  db.close();
});
test('new games start through browser HTTP and publish legal snapshots',async t=>{
  const {run,url,subscribe}=await fixture(t);
  await run('start');
  for(const [game,opponent] of [['ticTacToe','bot'],['minesweeper','solo'],['solitaire','solo']]){
    assert.equal((await fetch(url+'/settings/'+game)).status,200);
    const response=await fetch(url+'/api/v1/sessions',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({game,opponent,requestId:randomUUID()})});
    assert.equal(response.status,201);
    const {data}=await response.json();
    const live=await subscribe(data.sessionId);
    const action=data.legal.find(a=>['mark','open','draw'].includes(a.type));
    const moved=await fetch(url+'/api/v1/sessions/'+data.sessionId+'/actions',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({matchId:data.matchId,expectedVersion:data.version,requestId:randomUUID(),action})});
    assert.equal(moved.status,200);
    assert.ok((await live.snapshots()).some(s=>s.version>=1));
  }
});
