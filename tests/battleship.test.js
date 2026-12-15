import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBattle, confirmFleet, shoot, modelView, playerView, cells, coordinate,
  label, randomFleet, validateFleet, canPlace, line
} from '../scripts/games/battleship.js';

test('100 cells, Russian and English notation',()=>{
  for (const i of cells) assert.equal(coordinate(label(i)),i);
  assert.equal(coordinate(' j 10 '),99);
  assert.equal(coordinate('к10'),99);
  for (const bad of ['Й1','А11','А0','Z1',-1,100,1.2,null,'',{},'Б2!']) {
    assert.throws(()=>coordinate(bad));
  }
});

test('reject touching, gaps, wrapping and invalid fleet composition',()=>{
  assert.equal(canPlace([[0]],[11]),false);
  assert.equal(canPlace([[1,2]],[3]),false);
  for (const ship of [[3,5],[9,10],[0,1,11],[1,1],[101],[-1],[]]) {
    assert.equal(canPlace([],ship),false);
  }
  assert.deepEqual(line(99,2,true),[]);
  assert.deepEqual(line(98,2,false),[98,99]);
  assert.throws(()=>validateFleet([]));
  assert.throws(()=>validateFleet(Array(10).fill([0])));
  for (let i=0;i<100;i++) {
    const ships=randomFleet();
    assert.deepEqual(validateFleet(ships),ships);
    assert.equal(new Set(ships.flat()).size,20);
  }
});

test('same agent view for different unobserved fleets, before and after confirmation',()=>{
  const base=createBattle({first:'model'});
  const a=confirmFleet(base,randomFleet(()=>0));
  const b=confirmFleet(base,randomFleet(()=>0.99));
  assert.throws(()=>shoot(base,'model',1));
  assert.throws(()=>confirmFleet(a,randomFleet()));
  assert.notDeepEqual(a.fleets.human,b.fleets.human);
  assert.deepEqual(modelView(a),modelView(b));
  assert.deepEqual(Object.keys(modelView(a)).sort(),['phase','settings','shots','turn','version','winner']);
  assert.deepEqual(playerView(a),playerView(b));
  assert.equal('fleets' in playerView(a),false);
  const empty=cells.find(i=>!a.fleets.human.flat().includes(i) && !b.fleets.human.flat().includes(i));
  assert.deepEqual(modelView(shoot(a,'model',empty)),modelView(shoot(b,'model',empty)));
});

test('first shot, turn, repeat, duplicate, sinking and victory',()=>{
  let game=confirmFleet(createBattle(),randomFleet());
  const fleet=game.fleets.model;
  assert.throws(()=>shoot(game,'model',0));
  const miss=cells.find(i=>!fleet.flat().includes(i));
  game=shoot(game,'human',miss);
  assert.equal(game.turn,'model');
  game=shoot(game,'model',cells.find(i=>!game.fleets.human.flat().includes(i)));
  assert.throws(()=>shoot(game,'human',miss));
  for (const ship of fleet) {
    for (const cell of ship) {
      game=shoot(game,'human',cell);
      assert.equal(game.shots.at(-1).result,cell===ship.at(-1)?'sunk':'hit');
    }
  }
  assert.equal(game.winner,'human');
  assert.equal(game.turn,null);
  assert.throws(()=>shoot(game,'human',0));
});

test('alternate turns even on hit, model can win',()=>{
  let game=confirmFleet(createBattle({repeat:false,first:'model'}),randomFleet());
  const misses=cells.filter(i=>!game.fleets.model.flat().includes(i));
  for (const cell of game.fleets.human.flat()) {
    game=shoot(game,'model',cell);
    if (!game.winner) game=shoot(game,'human',misses.pop());
  }
  assert.equal(game.winner,'model');
  assert.equal(game.version,40);
});
