import {randomInt} from 'node:crypto';
export const solo=true;
export const levels={beginner:[9,9,10],intermediate:[16,16,40],expert:[30,16,99]};
export const validSettings=s=>Object.keys(s).every(k=>k==='level'&&Object.hasOwn(levels,s.level)||k==='safe'&&typeof s.safe==='boolean');
export function init(settings){
  const [width,height,count]=levels[settings.level??'beginner'];
  return {width,height,count,safe:settings.safe!==false,mines:null,opened:[],flags:[],started:null,ended:null,exploded:null,turn:'human',phase:'playing'};
}
function neighbors(s,i){
  const x=i%s.width,y=Math.floor(i/s.width),out=[];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
    if((dx||dy)&&x+dx>=0&&x+dx<s.width&&y+dy>=0&&y+dy<s.height)out.push((y+dy)*s.width+x+dx);
  return out;
}
const number=(s,i)=>neighbors(s,i).filter(n=>s.mines.includes(n)).length;
export function getView(s){
  const {mines,...view}=s;
  return {...view, cells:Array.from({length:s.width*s.height},(_,i)=>{
    if(s.phase==='finished'&&mines?.includes(i))return 'mine';
    if(s.flags.includes(i))return s.phase==='finished'?'wrong':'flag';
    return s.opened.includes(i)?number(s,i):null;
  })};
}
export const getResult=s=>s.phase==='finished'?{status:'finished',winner:s.exploded===null?'human':null,reason:s.exploded===null?'cleared':'exploded'}:{status:'active'};
export function getLegalActions(s,actor){
  if(actor!==s.turn)return [];
  return Array.from({length:s.width*s.height},(_,i)=>i).flatMap(i=>{
    if(s.opened.includes(i))return number(s,i)>0&&neighbors(s,i).filter(n=>s.flags.includes(n)).length===number(s,i)&&neighbors(s,i).some(n=>!s.flags.includes(n)&&!s.opened.includes(n))?[{type:'open',cell:i}]:[];
    return [{type:'flag',cell:i},...(!s.flags.includes(i)?[{type:'open',cell:i}]:[])];
  });
}
export const validateAction=(s,actor,a)=>Object.keys(a).length===2&&Number.isInteger(a.cell)&&getLegalActions(s,actor).some(m=>m.type===a.type&&m.cell===a.cell);
export function applyAction(source,actor,a){
  const s=structuredClone(source),i=a.cell;
  if(a.type==='flag'){
    s.flags=s.flags.includes(i)?s.flags.filter(n=>n!==i):[...s.flags,i];
  }else{
    if(!s.mines){
      const exclude=[i,...(s.safe?neighbors(s,i):[])];
      const pool=Array.from({length:s.width*s.height},(_,j)=>j).filter(j=>!exclude.includes(j));
      s.mines=Array.from({length:s.count},()=>pool.splice(randomInt(pool.length),1)[0]);
      s.started=Date.now();
    }
    const queue=s.opened.includes(i)?neighbors(s,i):[i],opened=new Set(s.opened);
    while(queue.length){
      const n=queue.pop();
      if(opened.has(n)||s.flags.includes(n))continue;
      if(s.mines.includes(n)){s.exploded=n;break;}
      opened.add(n);
      if(!number(s,n))queue.push(...neighbors(s,n));
    }
    s.opened=[...opened];
    if(s.exploded!==null||s.opened.length===s.width*s.height-s.count){
      s.phase='finished';s.turn=null;s.ended=Date.now();
      if(s.exploded===null)s.flags=[...s.mines];
    }
  }
  return {state:s,events:[{type:a.type,cell:i}]};
}
export function assertState(s){
  if(s.mines&&new Set(s.mines).size!==s.count||s.opened.some(i=>s.mines?.includes(i)))throw Error('Invalid minefield');
}
