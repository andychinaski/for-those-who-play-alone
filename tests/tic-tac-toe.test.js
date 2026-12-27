import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import * as tic from '../scripts/games/tic-tac-toe.js';
import {chooseTicTacToe} from '../scripts/bots/tic-tac-toe.js';
import {openStorage} from '../scripts/core/storage.js';
import {GameMaster} from '../scripts/core/game-master.js';

const mark=cell=>({type:'mark',cell});
function game(sign,moves){
  let s=tic.init({sign},[],()=>0);
  for(const cell of moves){
    assert.ok(tic.validateAction(s,s.turn,mark(cell)));
    s=tic.applyAction(s,s.turn,mark(cell)).state;
    tic.assertState(s);
  }
  return s;
}

test('tic-tac-toe accepts game coordinates in both alphabets and rejects invalid moves',()=>{
  let s=tic.init({sign:'X'},[],()=>0);
  for(const [name,index] of [['a1',0],['B2',4],['C3',8],['\u04301',0],['\u04112',4],['\u04123',8]])assert.equal(tic.index(name),index);
  for(const name of ['D1','A0','B4','AB1',''])assert.equal(tic.index(name),-1);
  assert.equal(tic.getLegalActions(s,'human').length,9);
  assert.equal(tic.getLegalActions(s,'model').length,0);
  assert.ok(!tic.validateAction(s,'model',mark('A1')));
  s=tic.applyAction(s,'human',mark('A1')).state;
  assert.ok(!tic.validateAction(s,'model',mark('A1')));
  assert.equal(tic.getLegalActions(s,'model').length,8);
  assert.equal(tic.init({sign:'random'},[],()=>1).human,'O');
  assert.equal(tic.init({sign:'O'},[],()=>0).turn,'model');
});

test('tic-tac-toe detects wins including both diagonals and refuses post-game moves',()=>{
  const s=game('X',['A1','B1','C1','A2','A3','C2','C3','B3','B2']);
  assert.deepEqual(tic.getResult(s),{status:'finished',winner:'human',reason:'line'});
  assert.deepEqual(s.lines,[[0,4,8],[2,4,6]]);
  assert.equal(s.turn,null);
  assert.deepEqual(tic.getLegalActions(s,'human'),[]);
  assert.ok(!tic.validateAction(s,'human',mark('A1')));
});

test('tic-tac-toe draws on a full board with no winning line',()=>{
  const s=game('O',['A1','B1','C1','B2','A2','C2','B3','A3','C3']);
  assert.deepEqual(tic.getResult(s),{status:'finished',winner:null,reason:'draw'});
  assert.deepEqual(s.lines,[]);
  assert.equal(s.turn,null);
});

test('normal tic-tac-toe bot wins before blocking and blocks an immediate human win',()=>{
  const winning=game('X',['A1','A2','B1','B2','C3']);
  assert.equal(chooseTicTacToe({state:winning,legal:tic.getLegalActions(winning,'model'),settings:{difficulty:'normal'}}).cell,'C2');
  const defending=game('X',['A1','A2','B1']);
  assert.equal(chooseTicTacToe({state:defending,legal:tic.getLegalActions(defending,'model'),settings:{difficulty:'normal'}}).cell,'C1');
});

test('tic-tac-toe rematch retains settings, resets board/history and lets X start',()=>{
  const db=openStorage(':memory:'),gm=new GameMaster(db,'http://localhost');
  try {
    let d=gm.change('create',null,{game:'ticTacToe',opponent:'bot',settings:{sign:'O',difficulty:'normal'},requestId:randomUUID()},'human').data;
    const sessionId=d.sessionId,matchId=d.matchId;
    for(const [actor,coord] of [['bot','A1'],['human','B1'],['bot','A2'],['human','B2'],['bot','A3']]){
      gm.change('action',sessionId,{matchId,expectedVersion:d.version,requestId:randomUUID(),action:mark(coord)},actor);
      d=gm.state(sessionId,'human');
    }
    assert.equal(d.result.winner,'model');
    assert.equal(gm.history(sessionId,'human',100).length,5);
    d=gm.change('rematch',sessionId,{matchId,expectedVersion:d.version,requestId:randomUUID()},'human').data;
    assert.notEqual(d.matchId,matchId);
    assert.deepEqual(d.settings,{sign:'O',difficulty:'normal'});
    assert.deepEqual(d.state.board,Array(9).fill(null));
    assert.equal(d.state.turn,'model');
    assert.equal(d.version,0);
    assert.equal(gm.history(sessionId,'human',100).length,0);
  } finally {db.close();}
});
