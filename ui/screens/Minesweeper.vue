<script setup>
import {computed,ref,onUnmounted} from 'vue';
import {gridKeys} from '../grid-keys.js';
import {t} from '../../localization/index.js';
const props=defineProps({data:Object,interactive:Boolean});
const emit=defineEmits(['action']);
const s=computed(()=>props.data.state),flag=ref(false),now=ref(Date.now());
const timer=setInterval(()=>now.value=Date.now(),500);
onUnmounted(()=>clearInterval(timer));
const seconds=computed(()=>s.value.started?Math.max(0,Math.floor(((s.value.ended??now.value)-s.value.started)/1000)):0);
const legal=computed(()=>new Set(props.data.legal.map(a=>a.type+':'+a.cell)));
function act(i,type){if(props.interactive&&legal.value.has(type+':'+i))emit('action',{type,cell:i});}
let touch,held=false;
function down(e,i){held=false;if(e.pointerType==='touch')touch={x:e.clientX,y:e.clientY,t:setTimeout(()=>{held=true;act(i,'flag')},500)};}
function cancel(){if(touch)clearTimeout(touch.t);touch=null;}
function move(e){if(touch&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>8)cancel();}
function click(i){if(!held)act(i,flag.value?'flag':'open');held=false;}
</script>
<template>
  <div class="new-game-info"><span>{{ t('minesLeft') }} {{ s.count-s.flags.length }}</span><span>{{ t('time') }} {{ Math.floor(seconds/60) }}:{{ String(seconds%60).padStart(2,'0') }}</span><span>{{ t('safeLeft') }} {{ s.width*s.height-s.count-s.opened.length }}</span></div>
  <div class="mine-scroll"><div class="mine-grid" @keydown="gridKeys($event,s.width)" :style="{'--columns':s.width}">
    <button v-for="(v,i) in s.cells" :key="i" type="button" class="mine-cell" :class="{opened:typeof v==='number',exploded:s.exploded===i}" :data-number="v" :aria-label="(Math.floor(i/s.width)+1)+', '+(i%s.width+1)+' '+(v===null?t('closed'):v)" @click="click(i)" @contextmenu.prevent="act(i,'flag')" @keydown.f.prevent="act(i,'flag')" @pointerdown="down($event,i)" @pointermove="move" @pointerup="cancel" @pointercancel="cancel">{{ v==='mine'?(s.flags.includes(i)?'⚑':'✹'):v==='flag'?'⚑':v==='wrong'?'✕':v||'' }}</button>
  </div></div>
  <div class="new-game-info"><button class="game-button" :aria-pressed="!flag" @click="flag=false">{{ t('open') }}</button><button class="game-button" :aria-pressed="flag" @click="flag=true">{{ t('flag') }}</button></div>
</template>
