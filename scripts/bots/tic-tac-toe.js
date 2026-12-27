import {winning,index} from '../games/tic-tac-toe.js';
const other=s=>s==='X'?'O':'X';
function score(b,s,bot,depth){
  if(winning(b,other(s)).length)return other(s)===bot?10-depth:depth-10;
  if(b.every(Boolean))return 0;
  const values=b.flatMap((v,i)=>{
    if(v)return [];
    b[i]=s;
    const value=score(b,other(s),bot,depth+1);
    b[i]=null;
    return [value];
  });
  return s===bot?Math.max(...values):Math.min(...values);
}
export function chooseTicTacToe({state,legal,settings}){
  const b=[...state.board],s=other(state.human);
  if(settings.difficulty==='easy')return legal[Math.floor(Math.random()*legal.length)];
  if(settings.difficulty==='perfect')return legal.map(a=>{
    const i=index(a.cell);
    b[i]=s;
    const value=score(b,other(s),s,1);
    b[i]=null;
    return {a,value};
  }).sort((a,b)=>b.value-a.value)[0].a;
  for(const sign of [s,state.human])for(const a of legal){
    const i=index(a.cell);
    b[i]=sign;
    const win=winning(b,sign).length;
    b[i]=null;
    if(win)return a;
  }
  return legal.find(a=>index(a.cell)===4)||legal.find(a=>[0,2,6,8].includes(index(a.cell)))||legal[0];
}
