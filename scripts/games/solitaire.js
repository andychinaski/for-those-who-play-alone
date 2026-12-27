export const solo=true;
const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K'],suits='CDHS';
const rank=c=>ranks.indexOf(c.slice(0,-1)), suit=c=>c.at(-1), red=c=>['D','H'].includes(suit(c));
const deck=()=>[...suits].flatMap(s=>ranks.map(r=>r+s));
export const validSettings=s=>Object.keys(s).every(k=>k==='draw'&&[1,3].includes(s.draw)||k==='passes'&&[0,1,3].includes(s.passes)||['undo','emptyColumns'].includes(k)&&typeof s[k]==='boolean');
export function init(settings,p,rng){
  const stock=deck();
  for(let i=stock.length-1;i>0;i--){const j=rng(i+1);[stock[i],stock[j]]=[stock[j],stock[i]];}
  const columns=Array.from({length:7},(_,i)=>stock.splice(0,i+1));
  const position={stock,columns,hidden:columns.map(c=>c.length-1),waste:[],bases:[[],[],[],[]],pass:1,moves:0};
  return {settings:{draw:1,passes:0,undo:true,emptyColumns:false,...settings},position,initial:structuredClone(position),undo:[],phase:'playing',turn:'human'};
}
export function getView(s){
  const p=s.position;
  return {settings:s.settings,phase:s.phase,turn:s.turn,stock:p.stock.length,waste:p.waste.slice(-s.settings.draw),bases:p.bases.map(b=>b.at(-1)??null),columns:p.columns.map((c,i)=>c.map((v,j)=>j<p.hidden[i]?null:v)),pass:p.pass,moves:p.moves,completed:p.bases.reduce((n,b)=>n+b.length,0)};
}
export const getResult=s=>s.phase==='finished'?{status:'finished',winner:'human',reason:'complete'}:{status:'active'};
function stack(p,name){
  if(name==='waste')return p.waste;
  return name[0]==='c'?p.columns[Number(name.slice(1))]:p.bases[Number(name.slice(1))];
}
function fits(card,target,emptyColumns=false){
  return target?rank(card)===rank(target)-1&&red(card)!==red(target):emptyColumns||rank(card)===12;
}
function canDraw(p,s){
  return p.stock.length||p.waste.length&&(!s.passes||p.pass<s.passes);
}
function draw(p,s){
  if(p.stock.length)p.waste.push(...p.stock.splice(0,s.draw));
  else{p.stock=p.waste;p.waste=[];p.pass++;}
}
function finishPosition(s){
  if(s.position.hidden.some(Boolean))return null;
  const p=structuredClone(s.position),seen=new Set();
  while(!p.bases.every(b=>b.length===13)){
    const from=[p.waste,...p.columns].find(c=>{
      const card=c.at(-1);
      return card&&rank(card)===p.bases[suits.indexOf(suit(card))].length;
    });
    if(from){
      const card=from.pop();
      p.bases[suits.indexOf(suit(card))].push(card);
      seen.clear();
    }else{
      const key=p.stock.join(',')+':'+p.waste.join(',');
      if(!canDraw(p,s.settings)||seen.has(key))return null;
      seen.add(key);
      draw(p,s.settings);
    }
    p.moves++;
  }
  return p;
}
export function getLegalActions(s,actor){
  if(s.turn!==actor)return [];
  const p=s.position,actions=[{type:'restart'}];
  if(s.settings.undo&&s.undo.length)actions.push({type:'undo'});
  if(canDraw(p,s.settings))actions.push({type:'draw'});
  if(finishPosition(s))actions.push({type:'autoFinish'});
  const sources=[];
  if(p.waste.length)sources.push(['waste',p.waste.length-1]);
  p.bases.forEach((b,i)=>{if(b.length)sources.push(['b'+i,b.length-1]);});
  p.columns.forEach((c,i)=>{for(let j=p.hidden[i];j<c.length;j++)sources.push(['c'+i,j]);});
  for(const [from,j] of sources){
    const cards=stack(p,from).slice(j),card=cards[0];
    for(let i=0;i<7;i++)if(from!=='c'+i&&fits(card,p.columns[i].at(-1),s.settings.emptyColumns))actions.push({type:'transfer',from,index:j,to:'c'+i});
    const b=suits.indexOf(suit(card));
    if(cards.length===1&&from[0]!=='b'&&rank(card)===p.bases[b].length)actions.push({type:'transfer',from,index:j,to:'b'+b});
  }
  return actions;
}
export function validateAction(s,actor,a){
  return getLegalActions(s,actor).some(m=>Object.keys(m).length===Object.keys(a).length&&Object.keys(m).every(k=>m[k]===a[k]));
}
export function applyAction(source,actor,a){
  const s=structuredClone(source),p=s.position;
  if(a.type==='restart'){s.position=structuredClone(s.initial);s.undo=[];}
  else if(a.type==='undo')s.position=s.undo.pop();
  else{
    if(s.settings.undo)s.undo.push(structuredClone(p));
    if(a.type==='autoFinish'){
      const finished=finishPosition(s);
      if(!finished)throw Error('Auto-finish unavailable');
      s.position=finished;
    }else if(a.type==='draw')draw(p,s.settings);
    else{
      const from=stack(p,a.from),to=stack(p,a.to);
      to.push(...from.splice(a.index));
      if(a.from[0]==='c'){
        const i=Number(a.from.slice(1));
        p.hidden[i]=Math.min(p.hidden[i],Math.max(0,from.length-1));
      }
    }
    if(a.type!=='autoFinish')p.moves++;
  }
  if(s.position.bases.every(b=>b.length===13)){s.turn=null;s.phase='finished';}
  return {state:s,events:[{type:a.type}]};
}
export function assertState(s){
  const p=s.position,all=[...p.stock,...p.waste,...p.columns.flat(),...p.bases.flat()];
  if(all.length!==52||new Set(all).size!==52||all.some(c=>!deck().includes(c)))throw Error('Invalid deck');
  p.columns.forEach((c,i)=>{if(p.hidden[i]>Math.max(0,c.length-1)||c.slice(p.hidden[i]+1).some((card,j)=>!fits(card,c[p.hidden[i]+j])))throw Error('Invalid column');});
}
