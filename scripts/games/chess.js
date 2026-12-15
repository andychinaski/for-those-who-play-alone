const files='abcdefgh';
const diag=[[1,1],[1,-1],[-1,1],[-1,-1]];
const axes=[[1,0],[-1,0],[0,1],[0,-1]];
const kingSteps=[...diag,...axes];
const knightSteps=[[1,2],[2,1],[-1,2],[2,-1],[1,-2],[-2,1],[-1,-2],[-2,-1]];
const enemy=c=>c==='w'?'b':'w';
const side=p=>p==='.'?null:p===p.toUpperCase()?'w':'b';
const piece=(p,c)=>c==='w'?p.toUpperCase():p;
const rank=i=>Math.floor(i/8);
const square=(x,y)=>x<0||x>7||y<0||y>7?-1:y*8+x;
const offset=(i,x,y)=>square(i%8+x,rank(i)+y);
export const name=i=>files[i%8]+(rank(i)+1);
const notation=m=>name(m.from)+name(m.to)+(m.promote||'');

function attacked(board,target,by) {
  function has(i,types) {
    return i>=0 && side(board[i])===by && types.includes(board[i].toLowerCase());
  }
  for (const dx of [-1,1]) if (has(offset(target,dx,by==='w'?-1:1),'p')) return true;
  for (const [x,y] of knightSteps) if (has(offset(target,x,y),'n')) return true;
  for (const [x,y] of kingSteps) {
    let i=offset(target,x,y);
    if (has(i,'k')) return true;
    while (i>=0 && board[i]==='.') i=offset(i,x,y);
    if (has(i,x*y?'bq':'rq')) return true;
  }
  return false;
}

function check(board,color) {
  return attacked(board,board.indexOf(piece('k',color)),enemy(color));
}

function candidates({board,castles,ep,color}) {
  const moves=[];
  for (let from=0;from<64;from++) {
    if (side(board[from])!==color) continue;
    const type=board[from].toLowerCase();
    const add=(to,extra={})=>moves.push({from,to,...extra});
    if (type==='p') {
      const dy=color==='w'?1:-1;
      const one=offset(from,0,dy);
      const pawn=to=>{
        if (rank(to)===0 || rank(to)===7) for (const promote of 'qrbn') add(to,{promote});
        else add(to);
      };
      if (one>=0 && board[one]==='.') {
        pawn(one);
        const two=offset(one,0,dy);
        if (rank(from)===(color==='w'?1:6) && board[two]==='.') add(two,{passed:one});
      }
      for (const dx of [-1,1]) {
        const to=offset(from,dx,dy);
        if (to<0) continue;
        if (side(board[to])===enemy(color)) pawn(to);
        else if (to===ep && board[to-8*dy]===piece('p',enemy(color))) add(to,{capture:to-8*dy});
      }
      continue;
    }
    const steps=type==='n'?knightSteps:type==='b'?diag:type==='r'?axes:kingSteps;
    for (const [x,y] of steps) {
      for (let to=offset(from,x,y);to>=0;to=offset(to,x,y)) {
        if (side(board[to])===color) break;
        add(to);
        if (board[to]!=='.' || type==='k' || type==='n') break;
      }
    }
    if (type!=='k' || from!==(color==='w'?4:60) || check(board,color)) continue;
    for (const d of [1,-1]) {
      const rook=from+(d===1?3:-4);
      if (!castles.includes(piece(d===1?'k':'q',color)) || board[rook]!==piece('r',color)) continue;
      if (board[from+d]!=='.' || board[from+2*d]!=='.' || (d<0 && board[from-3]!=='.')) continue;
      if (!attacked(board,from+d,enemy(color))) add(from+2*d,{rook});
    }
  }
  return moves;
}

function moved(board,m) {
  const next=board.split('');
  next[m.to]=m.promote?piece(m.promote,side(board[m.from])):board[m.from];
  next[m.from]='.';
  if (m.capture!==undefined) next[m.capture]='.';
  if (m.rook!==undefined) {
    next[(m.from+m.to)/2]=next[m.rook];
    next[m.rook]='.';
  }
  return next.join('');
}

function available(s) {
  return candidates(s).filter(m=>!check(moved(s.board,m),s.color));
}

function key(s,moves) {
  return [s.board,s.color,s.castles,moves.some(m=>m.capture!==undefined)?s.ep:-1].join('/');
}

function insufficient(board) {
  const material=[...board].flatMap((p,i)=>/[k.]/i.test(p)?[]:[i]);
  if (material.length<=1) return !material.length || /[bn]/i.test(board[material[0]]);
  return material.every(i=>/b/i.test(board[i])) &&
    new Set(material.map(i=>(rank(i)+i%8)%2)).size===1;
}

function evaluate(s) {
  const moves=available(s);
  const position=key(s,moves);
  const count=(s.positions[position]||0)+1;
  const inCheck=check(s.board,s.color);
  const reason=!moves.length?(inCheck?'mate':'stalemate'):
    insufficient(s.board)?'material':s.halfmove>=100?'fifty':count>=3?'repetition':null;
  const actor=s.color===s.human?'human':'model';
  return {...s,positions:{...s.positions,[position]:count},inCheck,reason,
    winner:reason==='mate'?(actor==='human'?'model':'human'):null,
    turn:reason?null:actor,phase:reason?'finished':'playing'};
}

export function createChess(choice='white', random=Math.random) {
  if (!['white','black','random'].includes(choice)) throw Error('white | black | random');
  const human=choice==='random'?(random()<0.5?'w':'b'):choice[0];
  return evaluate({board:'RNBQKBNRPPPPPPPP'+'.'.repeat(32)+'pppppppprnbqkbnr',
    human,color:'w',castles:'KQkq',ep:-1,halfmove:0,version:0,moves:[],positions:{}});
}

export function chessView(s) {
  const {board,human,color,version,turn,phase,inCheck,moves,winner,reason,castles,ep,halfmove}=s;
  return {board,human,color,version,turn,phase,inCheck,moves:[...moves],winner,reason,castles,ep,halfmove,
    legal:turn?available(s).map(notation):[]};
}

function resolveMove(s,actor,input) {
  if (!s.turn || actor!==s.turn) throw Error('Сейчас нельзя сделать этот ход.');
  let uci=String(input).trim().toLowerCase().replace(/[\s-]/g,'').replaceAll('0','o');
  if (uci==='oo' || uci==='ooo') {
    const row=s.color==='w'?1:8;
    uci='e'+row+(uci==='oo'?'g':'c')+row;
  }
  const move=available(s).find(m=>notation(m)===uci);
  if (!move) throw Error('Недопустимый ход. Используй e2e4, e7e8q или O-O.');
  return move;
}

function nextPosition(s,move) {
  let castles=s.castles;
  for (const [i,rights] of [[0,'Q'],[4,'KQ'],[7,'K'],[56,'q'],[60,'kq'],[63,'k']]) {
    if (move.from===i || move.to===i) for (const right of rights) castles=castles.replace(right,'');
  }
  const reset=/p/i.test(s.board[move.from]) || s.board[move.to]!=='.';
  return {board:moved(s.board,move),color:enemy(s.color),castles,
    ep:move.passed??-1,halfmove:reset?0:s.halfmove+1};
}

export function chessContinuations(position) {
  return available(position).map(move=>({uci:notation(move),position:nextPosition(position,move)}));
}

export function chessCheck(position) {
  return check(position.board,position.color);
}

export function chessHasMoves(position) {
  return candidates(position).some(move=>!check(moved(position.board,move),position.color));
}

export function playChess(s,actor,input) {
  const move=resolveMove(s,actor,input);
  const position=nextPosition(s,move);
  return evaluate({...s,...position,version:s.version+1,moves:[...s.moves,notation(move)],
    positions:!position.halfmove||position.castles!==s.castles?{}:s.positions});
}
export const chatOnly = true;
export const publicActions = ['move'];
export const validSettings = s=>Object.keys(s).every(k=>k==='color' && ['white','black','random'].includes(s.color));
export const init = (s,players,rng)=>createChess(s.color,()=>rng(2));
export const getResult = s=>s.reason ? {status:'finished',winner:s.winner,reason:s.reason} : {status:'active'};
export function getView(s) {
  const {positions,moves,...view} = s;
  return {...view,last:moves.at(-1)};
}
export function getLegalActions(s,actor) {
  return actor===s.turn ? available(s).map(m=>({type:'move',uci:notation(m)})) : [];
}
export function validateAction(s,actor,a) {
  if (a.type!=='move' || typeof a.uci!=='string' || Object.keys(a).length!==2) return false;
  try { resolveMove(s,actor,a.uci); return true; } catch { return false; }
}
export function applyAction(s,actor,a) {
  const state = playChess(s,actor,a.uci);
  return {state,events:[{type:'move',uci:state.moves.at(-1),check:state.inCheck,reason:state.reason}]};
}
export function assertState(s) {
  if (!/^[prnbqk.]{64}$/i.test(s.board) || [...'Kk'].some(k=>s.board.split(k).length!==2) ||
      check(s.board,enemy(s.color)) || s.version!==s.moves.length ||
      Boolean(s.turn)===Boolean(s.reason)) throw Error('Invalid chess position');
}
