export const columns = 'АБВГДЕЖЗИК';
export const fleetSizes = Object.freeze([4,3,3,2,2,2,1,1,1,1]);
export const cells = Object.freeze(Array.from({length:100}, (_,i)=>i));

export function label(i) {
  return columns[i%10] + (Math.floor(i/10)+1);
}

// Use Russian А–К (without Й) or the English A–J grid.
export function coordinate(value) {
  if (Number.isInteger(value) && value>=0 && value<100) return value;
  const match = typeof value==='string' && /^([А-ИКA-J])\s*(10|[1-9])$/u.exec(value.trim().toUpperCase());
  if (!match) throw new Error('Укажи клетку от А1 до К10.');
  const x = Math.max(columns.indexOf(match[1]),'ABCDEFGHIJ'.indexOf(match[1]));
  return (Number(match[2])-1)*10+x;
}

export function line(start, size, vertical) {
  if (!cells.includes(start) || !fleetSizes.includes(size)) return [];
  const offset = vertical ? Math.floor(start/10) : start%10;
  if (offset+size>10) return [];
  return Array.from({length:size}, (_,i)=>start+i*(vertical?10:1));
}

function near(a,b) {
  return Math.abs(a%10-b%10)<=1 && Math.abs(Math.floor(a/10)-Math.floor(b/10))<=1;
}

export function canPlace(ships, ship) {
  if (!Array.isArray(ship) || !fleetSizes.includes(ship.length)) return false;
  const sorted = [...ship].sort((a,b)=>a-b);
  const expected = line(sorted[0],sorted.length,sorted[1]-sorted[0]===10);
  return expected.length===sorted.length && expected.every((cell,i)=>
    cell===sorted[i] && !ships.some(other=>other.some(t=>near(cell,t))));
}

export function validateFleet(ships) {
  if (!Array.isArray(ships) || ships.length!==fleetSizes.length) throw new Error('Нужно десять кораблей.');
  const remaining = [...fleetSizes], valid = [];
  for (const ship of ships) {
    const index = remaining.indexOf(ship?.length);
    if (index<0 || !canPlace(valid,ship)) throw new Error('Проверь состав флота и расстояние между кораблями.');
    remaining.splice(index,1);
    valid.push([...ship]);
  }
  return valid;
}

const candidates = new Map([...new Set(fleetSizes)].map(size=>[
  size, cells.flatMap(start=>(size===1?[false]:[true,false]).map(v=>line(start,size,v))).filter(s=>s.length)
]));

export function randomFleet(random=Math.random) {
  const ships = [];
  function place() {
    if (ships.length===fleetSizes.length) return true;
    const pool = candidates.get(fleetSizes[ships.length]).filter(ship=>canPlace(ships,ship));
    while (pool.length) {
      const i = Math.floor(random()*pool.length);
      ships.push([...pool.splice(i,1)[0]]);
      if (place()) return true;
      ships.pop();
    }
    return false;
  }
  if (!place()) throw new Error('Не удалось разместить флот.');
  return ships;
}

export function settingsFor({first='human', repeat=true}={}) {
  if (!['human','model','random'].includes(first) || typeof repeat!=='boolean') throw new Error('Проверь настройки партии.');
  return {first,repeat};
}

export function createBattle(settings={},random=Math.random) {
  const rules = settingsFor(settings);
  const first = rules.first==='random' ? (random()<0.5?'human':'model') : rules.first;
  return {settings:rules,first,turn:null,winner:null,phase:'placement',version:0,
    fleets:{human:null,model:randomFleet(random)},shots:[]};
}

export function confirmFleet(state,ships) {
  if (state.phase!=='placement') throw new Error('Расстановка уже подтверждена.');
  return {...state, fleets:{...state.fleets,human:validateFleet(ships)},phase:'playing',
    version:state.version+1,turn:state.first};
}

function shotCoverage(shots,actor) {
  const fired = new Set(), sunk = [];
  for (const shot of shots) {
    if (shot.actor !== actor) continue;
    fired.add(shot.cell);
    if (shot.sunk) sunk.push(...shot.sunk);
  }
  // The perimeter is guaranteed empty and can be rebuilt from saved shots.
  const checked = new Set(cells.filter(cell=>!fired.has(cell) && sunk.some(part=>near(cell,part))));
  return {fired,checked};
}

export function shoot(state,actor,target) {
  if (state.phase!=='playing' || actor!==state.turn) throw new Error('Сейчас нельзя сделать этот ход.');
  const cell = coordinate(target);
  const {fired:previous,checked} = shotCoverage(state.shots,actor);
  if (previous.has(cell) || checked.has(cell)) throw new Error('Эта клетка уже проверена.');
  previous.add(cell);
  const other = actor==='human'?'model':'human';
  const fleet = state.fleets[other];
  const ship = fleet.find(s=>s.includes(cell));
  const result = !ship?'miss':ship.every(i=>previous.has(i))?'sunk':'hit';
  const won = result==='sunk' && fleet.every(s=>s.every(i=>previous.has(i)));
  const shot = {actor,cell,result};
  if (result==='sunk') {
    shot.size = ship.length;
    shot.sunk = [...ship].sort((a,b)=>a-b);
  }
  return {...state,shots:[...state.shots,shot],version:state.version+1,
    phase:won?'finished':'playing',winner:won?actor:null,
    turn:won?null:ship && state.settings.repeat?actor:other};
}

// Only these fields may cross the player boundary. Never serialize the raw game.
export function publicView(state) {
  const {phase,turn,winner,version,settings,shots} = state;
  const checked = Object.fromEntries(['human','model'].map(actor=>[actor,[...shotCoverage(shots,actor).checked]]));
  return {phase,turn,winner,version,settings:{...settings},shots:shots.map(s=>({...s})),checked};
}

export function modelView(state) {
  const {phase,turn,winner,version,settings,shots,checked} = publicView(state);
  return {phase,turn,winner,version,settings,
    checked:checked.model.map(label),
    shots:shots.map(({cell,actor,result,size,sunk})=>({actor,result,cell:label(cell),
      ...(size && {size}),...(actor==='model' && sunk && {sunk:sunk.map(label)})}))};
}

export function playerView(state) {
  return {...publicView(state),placementId:state.placementId};
}
export const chatOnly = true;
export const setupAction = 'place';
export const publicActions = ['fire'];
export function validSettings(settings) {
  try {
    settingsFor(settings);
    return Object.keys(settings).every(k=>['first','repeat'].includes(k));
  } catch { return false; }
}
export const init = (settings,players,rng)=>createBattle(settings,()=>rng(2**32)/2**32);
export const getResult = s=>s.winner ? {status:'finished',winner:s.winner} : {status:'active'};
export const getView = (s,viewer)=>viewer==='model'?modelView(s):playerView(s);

export function getLegalActions(s,actor) {
  if (s.phase==='placement' && actor==='human') return [{type:setupAction}];
  if (s.phase!=='playing' || s.turn!==actor) return [];
  const {fired,checked} = shotCoverage(s.shots,actor);
  return cells.filter(i=>!fired.has(i) && !checked.has(i)).map(i=>({type:'fire',cell:label(i)}));
}
export function validateAction(s,actor,a) {
  if (Object.keys(a).length!==2) return false;
  try {
    if (a.type===setupAction && actor==='human' && s.phase==='placement') {
      validateFleet(a.ships);
      return true;
    }
    if (a.type!=='fire' || typeof a.cell!=='string' || s.phase!=='playing' || s.turn!==actor) return false;
    const cell = coordinate(a.cell);
    const {fired,checked} = shotCoverage(s.shots,actor);
    return !fired.has(cell) && !checked.has(cell);
  } catch { return false; }
}
export function applyAction(s,actor,a,requestId) {
  if (a.type===setupAction)
    return {state:{...confirmFleet(s,a.ships),placementId:requestId},events:[{type:'ready'}]};
  const state = shoot(s,actor,a.cell);
  const {cell,result,size} = state.shots.at(-1);
  return {state,events:[{type:'fire',cell:label(cell),result,size}]};
}
export function assertState(s) {
  validateFleet(s.fleets.model);
  if (s.phase!=='placement') validateFleet(s.fleets.human);
  if ((s.phase==='playing')!==Boolean(s.turn) || (s.phase==='finished')!==Boolean(s.winner) ||
      s.version!==s.shots.length+Number(s.phase!=='placement')) throw Error('Invalid battle');
}
