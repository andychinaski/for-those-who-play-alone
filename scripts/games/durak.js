export const id = 'durak';
export const publicActions = ['attack','defend','transfer','throw_in','take','finish'];
const ranks = ['6','7','8','9','10','J','Q','K','A'];
export const cards = [...'CDHS'].flatMap(suit => ranks.map(rank => rank+suit));
const suit = card => card.at(-1);
const rank = card => ranks.indexOf(card.slice(0,-1));
const other = actor => actor === 'human' ? 'model' : 'human';
const tableCards = state => state.table.flatMap(pair => pair.defense ? [pair.attack,pair.defense] : [pair.attack]);
const limit = (state,defender) => Math.min(state.discard.length ? 6 : 5,state.hands[defender].length);
export const validSettings = settings => Object.keys(settings).every(k => k === 'transfer' && typeof settings[k] === 'boolean');

export function init(settings,players,rng,prior) {
  if (!validSettings(settings)) throw new Error('Invalid settings');
  for (;;) {
    const deck = [...cards];
    for (let i=deck.length-1;i>0;i--) {
      const j = rng(i+1);
      [deck[i],deck[j]] = [deck[j],deck[i]];
    }
    const hands = Object.fromEntries(players.map(player=>[player,deck.splice(0,6)]));
    const trump = suit(deck.at(-1));
    const first = ranks.map(r=>r+trump).find(card=>players.some(p=>hands[p].includes(card)));
    if (!first) continue;
    const attacker = prior?.winner ?? players.find(p=>hands[p].includes(first));
    const state = {hands,deck,trump,attacker,turn:attacker,table:[],discard:[],round:1,
      transfer:settings.transfer ?? true,taking:false,phase:'attack',nextId:1};
    state.limit = limit(state,other(attacker));
    return state;
  }
}

function beats(card,attack,trump) {
  return suit(card) === suit(attack) ? rank(card)>rank(attack) : suit(card) === trump;
}
export function getLegalActions(state,actor) {
  if (state.turn !== actor || state.phase === 'finished') return [];
  const hand = state.hands[actor];
  const {table,phase} = state;
  if (phase === 'attack') return hand.map(card=>({type:'attack',card}));
  if (phase === 'defend') {
    const moves = [{type:'take'}];
    for (const pair of table) {
      if (pair.defense) continue;
      for (const card of hand) {
        if (beats(card,pair.attack,state.trump)) moves.push({type:'defend',card,target:pair.id});
      }
    }
    if (state.transfer && state.round > 1 && !table.some(p=>p.defense) && table.length < limit(state,state.attacker)) {
      for (const card of hand) {
        if (table.every(pair=>rank(pair.attack) === rank(card))) moves.push({type:'transfer',card});
      }
    }
    return moves;
  }
  const moves = [{type:'finish'}];
  if (table.length < state.limit) {
    const allowed = new Set(tableCards(state).map(rank));
    for (const card of hand) if (allowed.has(rank(card))) moves.push({type:'throw_in',card});
  }
  return moves;
}

const isBatch = items => Array.isArray(items) && items.length >= 1 && items.length <= 6;

function actionMoves(action) {
  const {type,cards,defenses} = action;
  if (Object.hasOwn(action,'cards')) {
    if (!['attack','throw_in'].includes(type) || Object.keys(action).length !== 2 || !isBatch(cards))
      return null;
    return Array.from(cards,card=>({type,card}));
  }
  if (Object.hasOwn(action,'defenses')) {
    if (type !== 'defend' || Object.keys(action).length !== 2 || !isBatch(defenses))
      return null;
    const entries = Array.from(defenses);
    if (entries.some(pair=>!pair || Object.keys(pair).length !== 2 ||
        !Object.hasOwn(pair,'card') || !Object.hasOwn(pair,'target'))) return null;
    return entries.map(({card,target})=>({type,card,target}));
  }
  return [action];
}

export function validateAction(state,actor,action) {
  const moves = actionMoves(action);
  if (!moves) return false;
  const legal = getLegalActions(state,actor);
  if (!moves.every(move=>legal.some(candidate =>
    Object.keys(candidate).length === Object.keys(move).length &&
    Object.keys(candidate).every(key=>candidate[key] === move[key])))) return false;

  const {type} = action;
  const played = moves.map(move=>move.card);
  if (new Set(played).size !== played.length) return false;
  if (type === 'defend') return new Set(moves.map(move=>move.target)).size === moves.length;
  if (type === 'attack' && played.some(card=>rank(card) !== rank(played[0]))) return false;
  return !['attack','throw_in'].includes(type) || state.table.length + moves.length <= state.limit;
}

function finishRound(state,events) {
  const defender = other(state.attacker);
  const pile = state.taking ? state.hands[defender] : state.discard;
  pile.push(...tableCards(state));
  events.push({type:state.taking ? 'taken' : 'discarded'});
  state.table = [];
  for (const actor of [state.attacker,defender]) {
    const hand = state.hands[actor];
    while (state.deck.length && hand.length < 6) hand.push(state.deck.shift());
  }
  if (!state.taking) state.attacker = defender;
  state.taking = false;
  state.round++;
  state.limit = limit(state,other(state.attacker));
  if (!state.hands.human.length || !state.hands.model.length) {
    state.phase = 'finished';
    state.turn = null;
  } else {
    state.phase = 'attack';
    state.turn = state.attacker;
  }
}

export function applyAction(previous,actor,action) {
  const state = structuredClone(previous);
  const {type} = action;
  const moves = actionMoves(action);
  const events = moves.map(move=>({...move}));
  const hand = state.hands[actor];
  for (const {card} of moves) if (card) hand.splice(hand.indexOf(card),1);
  if (type === 'finish') {
    finishRound(state,events);
  } else if (type === 'take') {
    state.taking = true;
    state.phase = 'throw_in';
    state.turn = state.attacker;
  } else if (type === 'defend') {
    for (const {card,target} of moves) state.table.find(p=>p.id === target).defense = card;
    if (state.table.every(p=>p.defense)) {
      state.phase = 'throw_in';
      state.turn = state.attacker;
    }
  } else {
    if (type === 'transfer') {
      state.limit = limit(state,state.attacker);
      state.attacker = actor;
    }
    for (const {card} of moves) state.table.push({id:state.nextId++,attack:card});
    if (!state.taking) {
      state.phase = 'defend';
      state.turn = other(state.attacker);
    }
  }
  return {state,events};
}

export function assertState(state) {
  const all = [...state.hands.human,...state.hands.model,...state.deck,...state.discard,...tableCards(state)];
  const unique = new Set(all);
  if (all.length !== cards.length || !cards.every(card=>unique.has(card)) ||
      (state.deck.length && suit(state.deck.at(-1)) !== state.trump) ||
      state.table.length > state.limit || state.limit > (state.discard.length ? 6 : 5) ||
      new Set(state.table.map(p=>p.id)).size !== state.table.length ||
      state.table.some(p=>p.defense && !beats(p.defense,p.attack,state.trump)))
    throw new Error('Invalid card distribution');
  const defending = state.phase === 'defend';
  if (state.phase === 'finished') {
    if (state.turn || state.deck.length || state.table.length || (state.hands.human.length && state.hands.model.length))
      throw new Error('Invalid result');
  } else if (state.turn !== (defending ? other(state.attacker) : state.attacker) ||
      (state.phase === 'attack') !== !state.table.length ||
      defending !== (!state.taking && state.table.some(p=>!p.defense)))
    throw new Error('Invalid turn');
}

export function getView(state,viewer) {
  const {trump,attacker,turn,table,round,transfer,taking,phase,limit} = state;
  return {trump,attacker,turn,table,round,transfer,taking,phase,limit,
    hand:state.hands[viewer],opponentCount:state.hands[other(viewer)].length,
    deckCount:state.deck.length,bottom:state.deck.at(-1) ?? null,discardCount:state.discard.length};
}
export function getResult(state) {
  if (state.phase !== 'finished') return {status:'active'};
  const {human,model} = state.hands;
  return {status:'finished',winner:human.length ? 'model' : model.length ? 'human' : null};
}
