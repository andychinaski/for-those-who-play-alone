import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {GameMaster} from '../scripts/core/game-master.js';
import {openStorage} from '../scripts/core/storage.js';
import * as game from '../scripts/games/durak.js';

function position(human,model,deck=[],round=2) {
  const discard = game.cards.filter(c=>![...human,...model,...deck].includes(c));
  const state = {hands:{human,model},deck,discard,trump:'S',attacker:'human',turn:'human',
    table:[],taking:false,phase:'attack',round,nextId:1,transfer:true,limit:Math.min(discard.length ? 6 : 5,model.length)};
  game.assertState(state);
  return state;
}
function move(state,type,card,target) {
  const action = {type,...card && {card},...target && {target}};
  const before = structuredClone(state);
  assert.ok(game.validateAction(state,state.turn,action),JSON.stringify(action));
  const next = game.applyAction(state,state.turn,action).state;
  assert.deepEqual(state,before);
  game.assertState(next);
  return next;
}
function reject(state,action) {
  const before = structuredClone(state);
  assert.equal(game.validateAction(state,state.turn,action),false);
  assert.deepEqual(state,before);
}
test('G4-01 redeal, lowest trump, winner starts rematch, draw order and end conditions',()=>{
  let calls = 0;
  // Identity shuffle has no spades in either hand. Swap 6S into the second hand on retry.
  const rng = max => (++calls === 44 ? 6 : max-1);
  const players = ['human','model'];
  const initial = game.init({},players,rng);
  assert.equal(calls,70);
  assert.equal(initial.turn,'model');
  assert.equal(initial.hands.model[0],'6S');
  calls=0;
  assert.equal(game.init({},players,rng,{winner:'human'}).turn,'human');
  calls=0;
  assert.equal(game.init({},players,rng,{winner:null}).turn,'model');
  let s = position(['6D','7D','8D','9D','10D','6S'],['QD','KD','AD','6C','7C','8C'],['9C','AS']);
  s = move(move(move(s,'attack','6D'),'defend','QD',1),'finish');
  assert.equal(s.hands.human.at(-1),'9C');
  assert.equal(s.hands.model.at(-1),'AS');
  assert.equal(s.turn,'model');
  assert.equal(game.getView(s,'model').bottom,null);
  assert.equal(game.getView(s,'model').trump,'S');
  s = move(position(['6C'],['7C']),'attack','6C');
  assert.equal(game.getResult(s).status,'active');
  assert.deepEqual(game.getResult(move(move(s,'defend','7C',1),'finish')),{status:'finished',winner:null});
  assert.equal(game.getResult(move(move(s,'take'),'finish')).winner,'human');
  s = move(position(['6C','8D'],['7C']),'attack','6C');
  assert.equal(game.getResult(move(move(s,'defend','7C',1),'finish')).winner,'model');
});

test('G4-02 two takes unlock transfer independently of the first discard',()=>{
  const human = ['6C','7C','8C','9C','10C','JC'];
  const model = ['6D','7D','8D','9D','10D','6S'];
  const deck = game.cards.filter(c=>![...human,...model].includes(c));
  let s = position(human,model,deck,1);
  s = move(s,'attack','6C');
  reject(s,{type:'transfer',card:'6D'});
  s = move(move(s,'take'),'finish');
  s = move(s,'attack','7C');
  assert.ok(game.validateAction(s,'model',{type:'transfer',card:'7D'}));
  s = move(move(s,'take'),'finish');
  assert.equal(s.limit,5);
  s = move(move(move(s,'attack','8C'),'defend','6S',3),'finish');
  assert.equal(s.limit,6);
});

test('G4-02 fifth and sixth attacks before and after the first discard',()=>{
  const hand = ['6C','6H','6D','6S','7D','7H'];
  const other = ['7C','8C','9C','10C','JC','QC'];
  const rest = game.cards.filter(c=>![...hand,...other].includes(c));
  for (const discarded of [0,2]) {
    let s = position(hand,other,rest.slice(discarded));
    s = move(move(s,'attack','6C'),'defend','7C',1);
    s = move(move(s,'throw_in','6D'),'take');
    for (const card of ['6H','6S','7D']) s=move(s,'throw_in',card);
    if (!discarded) reject(s,{type:'throw_in',card:'7H'});
    else assert.equal(move(s,'throw_in','7H').table.length,6);
  }
});

test('G4-03 transfer back, capacity, disabled transfer and covered cards',()=>{
  const s = move(position(['6C','6D','9S'],['6H','6S','8D','JC']),'attack','6C');
  reject({...s,transfer:false},{type:'transfer',card:'6H'});
  const short = move(position(['6C','6D'],['6H','6S']),'attack','6C');
  reject(short,{type:'transfer',card:'6H'});
  const reversed = move(s,'transfer','6H');
  assert.equal(reversed.limit,2);
  assert.equal(reversed.attacker,'model');
  const again = move(reversed,'transfer','6D');
  assert.equal(again.attacker,'human');
  assert.equal(again.limit,3);
  const covered = move(reversed,'defend','9S',1);
  reject(covered,{type:'transfer',card:'6D'});
  reject(covered,{type:'defend',card:'6D',target:1});
  const taken = move(reversed,'take');
  reject(taken,{type:'throw_in',card:'6S'});
  const next = move(taken,'finish');
  assert.equal(next.attacker,'model');
  assert.ok(next.hands.human.includes('6H'));
});

test('G4-04 trump, ranks of defenses, invalid cards and irreversible take',()=>{
  const s = position(['6C','7D','8H'],['7S','8S','AH']);
  reject(s,{type:'attack',card:'AH'});
  const defend = move(s,'attack','6C');
  reject(defend,{type:'defend',card:'AH',target:1});
  reject(defend,{type:'finish'});
  const covered = move(defend,'defend','7S',1);
  reject(covered,{type:'defend',card:'8S',target:1});
  reject(covered,{type:'throw_in',card:'8H'});
  const take = move(move(covered,'throw_in','7D'),'take');
  reject(take,{type:'defend',card:'8S',target:2});
  const trump = move(position(['7S'],['AS','6S','AC']),'attack','7S');
  for (const card of ['6S','AC']) reject(trump,{type:'defend',card,target:1});
  move(trump,'defend','AS',1);
});

test('grouped Durak moves commit all cards in one version and reject invalid batches',()=>{
  const initial = position(['6C','6D','7D','8D','9D','AH'],['7C','8C','7S','8S','6H','7H']);
  const db = openStorage(':memory:');
  const published = [];
  try {
    const gm = new GameMaster(db,'http://localhost',id=>published.push(gm.state(id,'human')),
      {durak:{...game,init:()=>initial}});
    const {sessionId,matchId} = gm.change('create',null,{game:'durak',chat:true,requestId:randomUUID()},'model').data;
    const change = (kind,version,action)=>gm.change(kind,sessionId,{
      requestId:randomUUID(),matchId,expectedVersion:version,action
    },'model').data;
    const rejectBatch = (kind,version,action)=>{
      const before = gm.state(sessionId,'human');
      const history = gm.history(sessionId,'human',100);
      const count = published.length;
      assert.throws(()=>change(kind,version,action),{code:'INVALID_ACTION'});
      assert.deepEqual(gm.state(sessionId,'human'),before);
      assert.deepEqual(gm.history(sessionId,'human',100),history);
      assert.equal(published.length,count);
    };

    rejectBatch('relay',0,{type:'attack',cards:['6C','7D']});
    rejectBatch('relay',0,{type:'attack',cards:['6C','6C']});
    rejectBatch('relay',0,{type:'attack',cards:['6C','6H']});
    rejectBatch('relay',0,{type:'attack',cards:[]});
    assert.deepEqual(change('relay',0,{type:'attack',cards:['6C','6D']}),{sessionId,matchId,version:1});
    assert.equal(published.length,2);
    assert.equal(published[1].state.turn,'model');
    assert.deepEqual(published[1].state.table,[{id:1,attack:'6C'},{id:2,attack:'6D'}]);

    rejectBatch('action',1,{type:'defend',defenses:[{card:'7C',target:1},{card:'8C',target:2}]});
    rejectBatch('action',1,{type:'defend',defenses:[{card:'7C',target:1},{card:'8S',target:1}]});
    rejectBatch('action',1,{type:'defend',defenses:[{card:'8S',target:1},{card:'8S',target:2}]});
    const covered = change('action',1,{type:'defend',defenses:[{card:'8S',target:2},{card:'7C',target:1}]});
    assert.equal(covered.version,2);
    assert.equal(covered.state.turn,'human');
    assert.deepEqual(covered.state.table.map(pair=>pair.defense),['7C','8S']);

    rejectBatch('relay',2,{type:'throw_in',cards:['7D','9D']});
    const added = change('relay',2,{type:'throw_in',cards:['7D','8D']});
    assert.equal(added.version,3);
    assert.equal(published.length,4);
    assert.equal(published[3].state.turn,'model');
    assert.deepEqual(published[3].state.table.slice(2),[{id:3,attack:'7D'},{id:4,attack:'8D'}]);
    assert.deepEqual(gm.history(sessionId,'human',100).map(row=>[row.version,row.actor,row.events.length]),[
      [1,'human',2],[2,'model',2],[3,'human',2]
    ]);
  } finally { db.close(); }
});

test('group limits and transfer apply to the entire open attack',()=>{
  const start = position(['6C','6D','7D','8D'],['6H','7C','8S','9S']);
  const attack = {type:'attack',cards:['6C','6D']};
  reject({...start,limit:1},attack);
  const underAttack = game.applyAction(start,'human',attack).state;
  assert.equal(underAttack.turn,'model');
  reject(underAttack,{type:'transfer',card:'6H'}); // The next defender only has two cards.
  const larger = position(['6C','6D','7D','8D','AH'],['6H','7C','8S','9S']);
  const transferred = move(game.applyAction(larger,'human',attack).state,'transfer','6H');
  assert.equal(transferred.attacker,'model');
  assert.equal(transferred.turn,'human');
  assert.equal(transferred.limit,3);
  assert.deepEqual(transferred.table.map(pair=>pair.attack),['6C','6D','6H']);
  const covered = move(move(underAttack,'defend','7C',1),'defend','8S',2);
  reject({...covered,limit:3},{type:'throw_in',cards:['7D','8D']});

  const fourOfAKind = position(['6C','6D','6H','6S'],['7C','8C','9C','10C']);
  const taking = move(game.applyAction(fourOfAKind,'human',attack).state,'take');
  const extra = {type:'throw_in',cards:['6H','6S']};
  assert.ok(game.validateAction(taking,'human',extra));
  const added = game.applyAction(taking,'human',extra).state;
  game.assertState(added);
  assert.equal(added.turn,'human');
  assert.equal(added.taking,true);
  assert.deepEqual(added.table.map(pair=>pair.attack),['6C','6D','6H','6S']);
});

test('G4-05/G5-10 seeded games preserve all cards, visible views and legal transitions',t=>{
  for (let seed=1;seed<=24;seed++) {
    let x = seed;
    const rng = n => (x=x*16807%2147483647)%n;
    let s = game.init({transfer:!!(seed%2)},['human','model'],rng);
    game.assertState(s);
    const initial = s, trace = [];
    try {
      while (s.phase !== 'finished') {
        assert.ok(trace.length<1500,'Test player stalled');
        const moves = game.getLegalActions(s,s.turn);
        assert.ok(moves.length);
        const action = moves[rng(moves.length)];
        trace.push(action);
        const view = game.getView(s,s.turn);
        assert.ok(!('hands' in view || 'deck' in view));
        s = move(s,action.type,action.card,action.target);
      }
    } catch (error) {
      t.diagnostic(JSON.stringify({seed,initial,trace}));
      throw error;
    }
    assert.equal(game.getResult(s).status,'finished');
  }
});
