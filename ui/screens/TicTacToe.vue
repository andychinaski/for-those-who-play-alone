<script setup>
import {computed} from 'vue';
import {t} from '../../localization/index.js';
import {gridKeys} from '../grid-keys.js';
import {cell} from '../../scripts/games/tic-tac-toe.js';
const props=defineProps({data:Object,interactive:Boolean});
const emit=defineEmits(['action']);
const state=computed(()=>props.data.state);
const players=computed(()=>[
  {id:'human',label:t('you'),mark:state.value.human},
  {id:'model',label:t(props.data.opponent==='bot'?'bot':'agent'),mark:state.value.human==='X'?'O':'X'}
]);
const legal=computed(()=>new Set(props.data.legal.filter(a=>a.type==='mark').map(a=>a.cell)));
const canPlay=i=>props.interactive&&legal.value.has(cell(i));
const label=i=>t('ticColumns')[i%3]+(Math.floor(i/3)+1);
function play(i){if(canPlay(i))emit('action',{type:'mark',cell:cell(i)});}
</script>
<template>
  <div class="tic-players">
    <div v-for="player in players" :key="player.id" class="tic-player"
      :class="{active:state.turn===player.id,victor:state.winner===player.id}" :aria-current="state.turn===player.id?'true':undefined">
      <strong :data-mark="player.mark">{{ player.mark }}</strong>
      <span>{{ player.label }}</span>
    </div>
  </div>
  <div class="tic-wrap">
    <div class="tic-labels"><span v-for="letter in t('ticColumns')" :key="letter">{{ letter }}</span></div>
    <div class="tic-rows"><span v-for="n in 3" :key="n">{{ n }}</span></div>
    <div class="tic-grid" @keydown="gridKeys($event,3)">
      <button v-for="(mark,i) in state.board" :key="i" type="button" class="tic-cell"
        :class="{recent:state.last===i,winning:state.lines.flat().includes(i)}" :data-mark="mark" :data-cell="cell(i)"
        :aria-disabled="!canPlay(i)" :aria-label="label(i)+(mark?' '+mark:'')" @click="play(i)">{{ mark }}</button>
      <svg v-if="state.lines.length" viewBox="0 0 300 300" aria-hidden="true">
        <line v-for="line in state.lines" :key="line.join()" :x1="50+line[0]%3*100" :y1="50+Math.floor(line[0]/3)*100" :x2="50+line[2]%3*100" :y2="50+Math.floor(line[2]/3)*100"/>
      </svg>
    </div>
  </div>
</template>
<style scoped>
:global(.board[data-theme="ticTacToe"] .game-field){
  --tic-size:min(100%,400px,max(235px,calc(100dvh - 380px)));
  justify-content:flex-start;gap:clamp(10px,1.3cqw,14px)
}
:global(.board[data-theme="ticTacToe"] .status){width:min(94%,540px);min-height:44px}
.tic-players{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;width:var(--tic-size)}
.tic-player{
  display:flex;align-items:center;justify-content:center;gap:9px;min-width:0;min-height:48px;
  padding:6px;border:var(--line);border-radius:11px;background:#0c1e1bd9;color:var(--muted)
}
.tic-player.active,.tic-player.victor{border-color:var(--gold);background:#263e2ce8;color:var(--cream)}
.tic-player.active{box-shadow:inset 0 -3px var(--gold)}
.tic-player.victor{box-shadow:inset 0 0 0 2px var(--gold)}
.tic-player strong{font:bold 26px/1 system-ui,sans-serif}
[data-mark="X"]{color:#f5d399}
[data-mark="O"]{color:#9edccb}
.tic-wrap{
  width:var(--tic-size);display:grid;grid-template-columns:16px minmax(0,1fr);
  gap:6px;color:var(--gold);font-size:clamp(13px,1.6cqw,17px)
}
.tic-labels{grid-column:2;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));text-align:center}
.tic-rows{display:grid;grid-template-rows:repeat(3,minmax(0,1fr));align-items:center;text-align:center}
.tic-grid{
  display:grid;grid-template:repeat(3,minmax(0,1fr))/repeat(3,minmax(0,1fr));
  width:100%;aspect-ratio:1;margin:0;position:relative;gap:2px;background:#cfba8a;
  border:2px solid #cfba8a;border-radius:12px;overflow:hidden;box-shadow:0 6px 22px #0006
}
.tic-cell{
  appearance:none;display:grid;place-items:center;min-width:0;min-height:0;padding:0;
  border:0;background:#142b25;font:700 clamp(36px,14cqw,76px)/1 system-ui,sans-serif;
  text-shadow:0 2px 5px #0006;cursor:pointer
}
.tic-cell[aria-disabled="true"]{cursor:default}
.tic-cell[aria-disabled="false"]:hover{background:#365953}
.tic-cell:focus-visible{outline:2px solid var(--cream);outline-offset:-4px;z-index:1}
.tic-cell.recent{box-shadow:inset 0 0 0 2px #bfac87}
.tic-cell.winning{background:#345343}
.tic-grid svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.tic-grid line{stroke:#f5dfad;stroke-width:5;stroke-linecap:round;opacity:.85}
</style>
