import {chessCheck,chessContinuations,chessHasMoves} from '../games/chess.js';

const value = {p:100,n:320,b:335,r:500,q:900,k:0};

function positionScore({board},color) {
  let score = 0;
  for (let i=0;i<64;i++) {
    const glyph = board[i];
    if (glyph==='.') continue;
    const side = glyph===glyph.toUpperCase()?'w':'b', type = glyph.toLowerCase();
    const center = 7-Math.abs(i%8-3.5)-Math.abs(Math.floor(i/8)-3.5);
    const advance = side==='w'?Math.floor(i/8):7-Math.floor(i/8);
    const placement = type==='p'?advance*5+center*3 : 'nb'.includes(type)?center*8 : type==='k'?-center*5:center*2;
    score += (side===color?1:-1)*(value[type]+placement);
  }
  return score;
}

export function chooseChess({state,legal}) {
  const allowed = new Map(legal.map(move=>[move.uci,move]));
  let best = -Infinity, choice = legal[0];
  for (const {uci,position} of chessContinuations(state)) {
    if (!allowed.has(uci)) continue;
    const checked = chessCheck(position);
    const replies = chessContinuations(position);
    if (!replies.length && checked) return allowed.get(uci);
    const score = replies.length
      ? Math.min(...replies.map(reply=>{
          const check = chessCheck(reply.position);
          if (check && !chessHasMoves(reply.position)) return -100000;
          return positionScore(reply.position,state.color)-(check?45:0);
        }))
        +(checked?28:0)+positionScore(position,state.color)*.04
      : 0;
    if (score>best) {
      best = score;
      choice = allowed.get(uci);
    }
  }
  return choice;
}
