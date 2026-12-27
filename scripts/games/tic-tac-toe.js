export const chatOnly=true, publicActions=['mark'];
export const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export const winning=(b,s)=>lines.filter(l=>l.every(i=>b[i]===s));
export const validSettings=s=>Object.keys(s).every(k=>k==='sign'&&['X','O','random'].includes(s.sign)||k==='difficulty'&&['easy','normal','perfect'].includes(s.difficulty));
export function init(s,p,rng){
  const human=s.sign==='random'?['X','O'][rng(2)]:s.sign??'X';
  return {board:Array(9).fill(null),human,turn:human==='X'?'human':'model',phase:'playing',last:null,lines:[],winner:null};
}
export function index(c){
  const m=typeof c==='string'&&/^([ABCАБВ])([123])$/iu.exec(c.trim());
  return m?(+m[2]-1)*3+('ABC'.includes(m[1].toUpperCase())?'ABC':'АБВ').indexOf(m[1].toUpperCase()):-1;
}
export const cell=i=>'ABC'[i%3]+(Math.floor(i/3)+1);
export const getView=s=>s;
export const getResult=s=>s.phase==='finished'?{status:'finished',winner:s.winner,reason:s.winner?'line':'draw'}:{status:'active'};
export const getLegalActions=(s,a)=>s.turn===a?s.board.flatMap((v,i)=>v?[]:[{type:'mark',cell:cell(i)}]):[];
export const validateAction=(s,a,m)=>s.turn===a&&m.type==='mark'&&Object.keys(m).length===2&&index(m.cell)>=0&&!s.board[index(m.cell)];
export function applyAction(s,a,m){
  const board=[...s.board],last=index(m.cell),sign=a==='human'?s.human:s.human==='X'?'O':'X';
  board[last]=sign;
  const lines=winning(board,sign),done=lines.length||board.every(Boolean);
  return {state:{...s,board,last,lines,phase:done?'finished':'playing',winner:lines.length?a:null,turn:done?null:a==='human'?'model':'human'},events:[{type:'mark',cell:cell(last),sign}]};
}
export function assertState(s){if(s.board.length!==9||s.board.some(v=>![null,'X','O'].includes(v))) throw Error('Invalid board');}
