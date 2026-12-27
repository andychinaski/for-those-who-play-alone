<script setup>
import {computed,ref,onUnmounted,watch} from 'vue';
import {gridKeys} from '../grid-keys.js';
import {t} from '../../localization/index.js';
const props=defineProps({data:Object,interactive:Boolean,restartable:Boolean});
const emit=defineEmits(['action','restart']);
const s=computed(()=>props.data.state),flag=ref(false),now=ref(Date.now());
const timer=setInterval(()=>now.value=Date.now(),500);
onUnmounted(()=>{clearInterval(timer);cancel();});
const seconds=computed(()=>s.value.started?Math.max(0,Math.floor(((s.value.ended??now.value)-s.value.started)/1000)):0);
const legal=computed(()=>new Set(props.data.legal.map(a=>a.type+':'+a.cell)));
const canAct=(i,type)=>props.interactive&&legal.value.has(type+':'+i);
function act(i,type){if(canAct(i,type))emit('action',{type,cell:i});}
let touch,held=false;
watch(()=>props.data.matchId,()=>{flag.value=false;cancel();held=false;now.value=Date.now();});
function down(e,i){
  cancel();held=false;
  if(e.pointerType==='touch')touch={x:e.clientX,y:e.clientY,t:setTimeout(()=>{held=true;act(i,'flag')},500)};
}
function cancel(){if(touch)clearTimeout(touch.t);touch=null;}
function move(e){if(touch&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>8){cancel();held=true;}}
function click(i){if(!held)act(i,flag.value?'flag':'open');held=false;}
function context(i){if(!held){cancel();held=true;act(i,'flag');}}
function cellLabel(v,i){
  const label=v===null?t('closed'):v==='mine'?t(s.value.flags.includes(i)?'flag':'mineCell'):v==='flag'?t('flag'):v==='wrong'?t('wrongFlag'):v;
  return (Math.floor(i/s.value.width)+1)+', '+(i%s.value.width+1)+' · '+label;
}
</script>
<template>
  <div class="mine-panel">
    <div class="mine-toolbar">
      <div class="mine-summary">
        <span>{{ t('minesLeft') }}<strong>{{ s.count-s.flags.length }}</strong></span>
        <span>{{ t('time') }}<strong>{{ Math.floor(seconds/60) }}:{{ String(seconds%60).padStart(2,'0') }}</strong></span>
        <span>{{ t('safeLeft') }}<strong>{{ s.width*s.height-s.count-s.opened.length }}</strong></span>
      </div>
      <div class="mine-actions">
        <button class="game-button" :class="{active:!flag}" :aria-pressed="!flag" :disabled="!interactive" @click="flag=false">{{ t('open') }}</button>
        <button class="game-button" :class="{active:flag}" :aria-pressed="flag" :disabled="!interactive" @click="flag=true">{{ t('flag') }}</button>
        <button class="game-button primary" :disabled="!restartable" @click="emit('restart')">{{ t('newField') }}</button>
      </div>
    </div>
    <div class="mine-scroll">
      <div class="mine-grid" role="group" :aria-label="t('table')" @keydown="gridKeys($event,s.width)" :style="{'--columns':s.width,'--rows':s.height}">
        <button v-for="(v,i) in s.cells" :key="i" type="button" class="mine-cell"
          :class="{opened:typeof v==='number',flagged:v==='flag',mine:v==='mine',confirmed:v==='mine'&&s.flags.includes(i),wrong:v==='wrong',exploded:s.exploded===i}"
          :data-number="v" :aria-label="cellLabel(v,i)" :aria-disabled="!canAct(i,flag?'flag':'open')"
          @click="click(i)" @contextmenu.prevent="context(i)" @keydown.f.prevent="act(i,'flag')"
          @pointerdown="down($event,i)" @pointermove="move" @pointerup="cancel" @pointercancel="cancel">{{ v==='mine'?(s.flags.includes(i)?'⚑':'✹'):v==='flag'?'⚑':v==='wrong'?'✕':v||'' }}</button>
      </div>
    </div>
    <small class="mine-scroll-hint" :class="{expert:s.width===30,intermediate:s.width===16}">{{ t('mineScroll') }}</small>
  </div>
</template>
<style scoped>
:global(.board[data-theme="minesweeper"] .stage>.felt.game-field){
  min-height:0;justify-content:flex-start;padding-block:56px 18px;gap:12px
}
:global(.board[data-theme="minesweeper"] .status){width:min(94%,760px);min-height:44px}
.mine-panel{
  width:100%;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;gap:12px;container-type:inline-size
}
.mine-toolbar{
  display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);
  width:min(100%,960px);gap:10px;align-items:center
}
.mine-summary{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));text-align:center;
  border:var(--line);border-radius:11px;padding:5px 0;background:#101b1be8;
  color:var(--muted);font-size:clamp(12px,1.35cqw,15px)
}
.mine-summary span+span{border-left:var(--line)}
.mine-summary span{min-width:0;overflow-wrap:anywhere}
.mine-summary strong{display:block;color:var(--cream);font-size:clamp(17px,2.1cqw,22px);font-variant-numeric:tabular-nums}
.mine-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;min-width:0}
.mine-actions .game-button{border-radius:9px;min-height:42px;padding:5px 6px;font-size:clamp(13px,1.55cqw,16px)}
.mine-actions .active{border-color:var(--gold);background:var(--selected);color:var(--ink);font-weight:bold;text-shadow:none}
.mine-scroll{
  max-width:100%;min-width:0;width:max-content;margin:0 auto;padding:6px;overflow:auto;overscroll-behavior-x:contain;
  border:1px solid #c5b58c99;border-radius:8px;background:#0b1415;box-shadow:0 6px 18px #0008;
  scrollbar-width:thin;scrollbar-color:#b99c6b99 #0b1415
}
.mine-grid{
  --cell:clamp(24px,min(calc((100cqw - 14px)/var(--columns) - 2px),calc((100dvh - 304px)/var(--rows) - 2px)),36px);
  display:grid;grid-template-columns:repeat(var(--columns),var(--cell));width:max-content;margin:0;gap:2px
}
.mine-cell{
  display:grid;place-items:center;appearance:none;width:var(--cell);height:var(--cell);padding:0;
  background:linear-gradient(145deg,#c8d0c8,#91a29a);color:#253631;
  border:1px solid #77867e;border-radius:3px;box-shadow:inset 1px 1px #eff4e8,inset -1px -1px #64766d;
  font:700 clamp(13px,calc(var(--cell)*.58),20px)/1 Arial,sans-serif;text-shadow:none;cursor:pointer;touch-action:manipulation
}
.mine-cell.opened{background:#e8e4d4;border:1px solid #78877b;box-shadow:none}
.mine-cell[aria-disabled="true"]{cursor:default}
.mine-cell[aria-disabled="false"]:hover{filter:brightness(1.13)}
.mine-cell:focus-visible{outline:2px solid #efcc7a;outline-offset:-2px;z-index:1}
.mine-cell[data-number="1"]{color:#1750bc}
.mine-cell[data-number="2"]{color:#28703b}
.mine-cell[data-number="3"]{color:#bb2828}
.mine-cell[data-number="4"]{color:#673c9f}
.mine-cell[data-number="5"]{color:#7a1717}
.mine-cell[data-number="6"]{color:#116e74}
.mine-cell[data-number="7"]{color:#292929}
.mine-cell[data-number="8"]{color:#606060}
.mine-cell.flagged{color:#902b23;background:#d5c9ab}
.mine-cell.mine{color:#1b2826;background:#c9b890;box-shadow:none}
.mine-cell.confirmed{color:#285b36;background:#cedbc3}
.mine-cell.wrong{color:#a41419;background:#e6c6bd;box-shadow:none}
.mine-cell.exploded{color:#fff3dd;background:#b42b26;border-color:#ef9c7d;box-shadow:none}
.mine-scroll-hint{display:none;text-align:center;line-height:1.35}
@container(max-width:680px){
  .mine-toolbar{grid-template-columns:minmax(0,1fr);gap:7px}
  .mine-panel{gap:9px}
}
@container(max-width:790px){.mine-scroll-hint.expert{display:block}}
@container(max-width:428px){.mine-scroll-hint.intermediate{display:block}}
</style>
