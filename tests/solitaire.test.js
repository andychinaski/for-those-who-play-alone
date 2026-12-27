import test from 'node:test';
import assert from 'node:assert/strict';
import * as sol from '../scripts/games/solitaire.js';

const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const state=({settings={},counts=[13,13,13,13],columns=[],stock=[],waste=[],hidden=[]}={})=>{
  const s=sol.init(settings,[],()=>0);
  s.position={stock,waste,columns:Array.from({length:7},(_,i)=>columns[i]??[]),hidden:Array.from({length:7},(_,i)=>hidden[i]??0),bases:[...'CDHS'].map((suit,i)=>ranks.slice(0,counts[i]).map(rank=>rank+suit)),moves:0,pass:1};
  s.initial=structuredClone(s.position);
  sol.assertState(s);
  return s;
};
const action={type:'autoFinish'};
const available=s=>sol.getLegalActions(s,'human').some(a=>a.type===action.type);
const complete=s=>{
  assert.ok(available(s));
  assert.ok(sol.validateAction(s,'human',action));
  assert.ok(!sol.validateAction(s,'human',{...action,unexpected:true}));
  const next=sol.applyAction(s,'human',action).state;
  sol.assertState(next);
  assert.deepEqual(sol.getResult(next),{status:'finished',winner:'human',reason:'complete'});
  assert.equal(sol.getView(next).completed,52);
  assert.equal(next.position.stock.length+next.position.waste.length+next.position.columns.flat().length,0);
  assert.deepEqual(next.undo.at(-1),s.position);
  assert.equal(s.phase,'playing');
  return next;
};

test('classic empty columns accept only kings; relaxed rules accept any valid movable stack',()=>{
  const position={counts:[10,11,11,11],columns:[['KC','QH','JC'],['KD'],['KS']],stock:['QD','QS','KH'],waste:['QC']};
  const classic=state(position),relaxed=state({...position,settings:{emptyColumns:true}});
  const king={type:'transfer',from:'c0',index:0,to:'c3'};
  const queenStack={type:'transfer',from:'c0',index:1,to:'c3'};
  const waste={type:'transfer',from:'waste',index:0,to:'c3'};
  assert.ok(sol.validateAction(classic,'human',king));
  assert.ok(!sol.validateAction(classic,'human',queenStack));
  assert.ok(!sol.validateAction(classic,'human',waste));
  delete classic.settings.emptyColumns;
  assert.ok(!sol.validateAction(classic,'human',queenStack));
  assert.ok(sol.validateAction(relaxed,'human',queenStack));
  assert.ok(sol.validateAction(relaxed,'human',waste));
  assert.ok(!sol.validateAction(relaxed,'human',{...queenStack,to:'c1'}));
  const next=sol.applyAction(relaxed,'human',queenStack).state;
  sol.assertState(next);
  assert.deepEqual(next.position.columns[3],['QH','JC']);
  assert.ok(sol.validSettings({emptyColumns:true}));
  assert.ok(!sol.validSettings({emptyColumns:'true'}));
});

test('auto-finish clears all face-up tableau cards in legal order',()=>{
  const s=state({counts:[11,12,12,12],columns:[['KD','QC'],['KC'],['KH'],['KS']]});
  const next=complete(s);
  assert.equal(next.position.moves,5);
});

test('auto-finish honors draw-three and completes with stock left',()=>{
  const next=complete(state({settings:{draw:3,passes:1},counts:[12,12,12,12],stock:['KC','KD','KH','KS']}));
  assert.equal(next.position.moves,6);
  assert.equal(next.position.pass,1);
});

test('auto-finish honors exhausted passes and cannot loop forever',()=>{
  const blocked={counts:[11,13,13,13],waste:['QC','KC']};
  const lastPass=state({...blocked,settings:{draw:1,passes:1}});
  assert.equal(available(lastPass),false);
  assert.equal(sol.validateAction(lastPass,'human',action),false);
  const next=complete(state({...blocked,settings:{draw:1,passes:3}}));
  assert.equal(next.position.pass,2);
  assert.equal(available(state({...blocked,settings:{draw:3,passes:0}})),false);
});

test('auto-finish never exposes or skips concealed tableau cards',()=>{
  const s=state({counts:[11,13,13,13],columns:[['QC','KC']],hidden:[1]});
  assert.equal(available(s),false);
  assert.equal(sol.getView(s).columns[0][0],null);
});
