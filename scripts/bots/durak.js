const ranks = ['6','7','8','9','10','J','Q','K','A'];
const rank = card=>ranks.indexOf(card.slice(0,-1));
const value = (card,trump)=>rank(card)+(card.at(-1)===trump?10:0);

function attack(legal,state) {
  const attacks = legal.filter(move=>move.type==='attack')
    .sort((a,b)=>value(a.card,state.trump)-value(b.card,state.trump));
  const first = attacks[0].card;
  const cards = [first,...attacks.slice(1).map(move=>move.card)
    .filter(card=>rank(card)===rank(first) && value(card,state.trump)<10)].slice(0,state.limit);
  return cards.length>1 ? {type:'attack',cards} : attacks[0];
}

function defense(legal,state) {
  const open = state.table.filter(pair=>!pair.defense);
  const targets = new Map(open.map((pair,index)=>[pair.id,1<<index]));
  const byCard = new Map();
  for (const move of legal.filter(move=>move.type==='defend')) {
    if (!byCard.has(move.card)) byCard.set(move.card,[]);
    byCard.get(move.card).push(move.target);
  }
  // For each subset of attacks, keep the cheapest cover with distinct cards.
  let covers = new Map([[0,{cost:0,pairs:[]}]]);
  for (const [card,choices] of byCard) {
    const expanded = new Map(covers);
    for (const [mask,cover] of covers) for (const target of choices) {
      const bit = targets.get(target);
      if (mask & bit) continue;
      const next = mask|bit, cost = cover.cost+value(card,state.trump);
      if (!expanded.has(next) || expanded.get(next).cost>cost)
        expanded.set(next,{cost,pairs:[...cover.pairs,{card,target}]});
    }
    covers = expanded;
  }
  const cover = covers.get((1<<open.length)-1);
  const transfer = legal.filter(move=>move.type==='transfer')
    .sort((a,b)=>value(a.card,state.trump)-value(b.card,state.trump))[0];
  if (transfer && (!cover || value(transfer.card,state.trump)+2<cover.cost)) return transfer;
  if (!cover || (state.deckCount>0 && open.length===1 && value(cover.pairs[0].card,state.trump)>=15 &&
      value(open[0].attack,state.trump)<=3 && state.opponentCount>2 && state.hand.length>=4)) return {type:'take'};
  if (cover.pairs.length===1) return {type:'defend',...cover.pairs[0]};
  return {type:'defend',defenses:cover.pairs};
}

export function chooseDurak({state,legal}) {
  if (state.phase==='attack') return attack(legal,state);
  if (state.phase==='defend') return defense(legal,state);
  const budget = state.limit-state.table.length;
  const maxValue = state.deckCount===0 && state.opponentCount<=3 ? Infinity : 6;
  const cards = legal.filter(move=>move.type==='throw_in' && value(move.card,state.trump)<=maxValue)
    .sort((a,b)=>value(a.card,state.trump)-value(b.card,state.trump))
    .slice(0,budget).map(move=>move.card);
  if (!cards.length) return {type:'finish'};
  return cards.length===1 ? {type:'throw_in',card:cards[0]} : {type:'throw_in',cards};
}
