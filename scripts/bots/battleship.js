import {coordinate,fleetSizes} from '../games/battleship.js';

const row = i=>Math.floor(i/10);
const adjacent = (a,b)=>Math.abs(a%10-b%10)+Math.abs(row(a)-row(b))===1;

export function chooseBattleship({state,legal,viewer='model'},random=Math.random) {
  const shots = state.shots.filter(shot=>shot.actor===viewer);
  const wrecks = new Set(shots.flatMap(shot=>shot.sunk ?? []).map(coordinate));
  const hits = shots.filter(shot=>shot.result==='hit').map(shot=>coordinate(shot.cell))
    .filter(cell=>!wrecks.has(cell));
  const candidates = legal.map(action=>({action,cell:coordinate(action.cell)}));
  const remaining = fleetSizes.filter(size=>size>1).length-shots.filter(shot=>shot.result==='sunk' && shot.size>1).length;
  function score(cell) {
    const nearby = hits.filter(hit=>adjacent(hit,cell));
    if (nearby.length) {
      const aligned = nearby.some(hit=>hits.some(next=>adjacent(hit,next) &&
        (row(hit)===row(cell) ? row(next)===row(cell) : next%10===cell%10)));
      return 10+2*nearby.length+(aligned?8:0);
    }
    return remaining>0 && (row(cell)+cell%10)%2===0 ? 1 : 0;
  }
  const ranked = candidates.map(({action,cell})=>({action,score:score(cell)}));
  const best = Math.max(...ranked.map(option=>option.score));
  const choices = ranked.filter(option=>option.score===best);
  return choices[Math.floor(random()*choices.length)].action;
}
