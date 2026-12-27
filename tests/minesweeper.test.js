import test from 'node:test';
import assert from 'node:assert/strict';
import * as mine from '../scripts/games/minesweeper.js';

test('first opening starts timer and keeps the selected cell safe, flags before opening do not',()=>{
  for(const level of Object.keys(mine.levels)){
    let s=mine.init({level,safe:false});
    s=mine.applyAction(s,'human',{type:'flag',cell:1}).state;
    assert.equal(s.started,null);
    assert.equal(mine.validateAction(s,'human',{type:'open',cell:1}),false);
    s=mine.applyAction(s,'human',{type:'open',cell:0}).state;
    assert.ok(s.started>0);
    assert.ok(s.opened.includes(0));
    assert.ok(!s.mines.includes(0));
    assert.ok(s.flags.includes(1));
    mine.assertState(s);
  }
});
test('winning automatically marks every remaining mine and freezes the timer',()=>{
  let s=mine.init({level:'beginner'});
  Object.assign(s,{mines:Array.from({length:10},(_,i)=>i),opened:Array.from({length:70},(_,i)=>i+10),flags:[0],started:Date.now()-4000});
  s=mine.applyAction(s,'human',{type:'open',cell:80}).state;
  assert.equal(mine.getResult(s).winner,'human');
  assert.equal(s.flags.length,10);
  assert.deepEqual(new Set(s.flags),new Set(s.mines));
  assert.ok(s.ended>=s.started);
  assert.deepEqual(mine.getLegalActions(s,'human'),[]);
  assert.equal(mine.getView(s).cells.filter(v=>v==='mine').length,10);
});
test('losing reveals mines and wrong flags without changing the existing flag count',()=>{
  let s=mine.init({level:'beginner'});
  Object.assign(s,{mines:Array.from({length:10},(_,i)=>i),flags:[0,20],started:Date.now()-4000});
  s=mine.applyAction(s,'human',{type:'open',cell:1}).state;
  assert.equal(mine.getResult(s).reason,'exploded');
  assert.equal(s.exploded,1);
  assert.deepEqual(s.flags,[0,20]);
  assert.equal(mine.getView(s).cells[20],'wrong');
  assert.equal(mine.getView(s).cells[1],'mine');
  assert.ok(s.ended>=s.started);
});
