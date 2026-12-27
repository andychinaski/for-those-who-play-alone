<script setup>
import {computed,ref,watch} from 'vue';
import {t} from '../../localization/index.js';
import Card from '../components/Card.vue';
const props=defineProps({data:Object,interactive:Boolean});
const emit=defineEmits(['action','restart']);
const s=computed(()=>props.data.state),selected=ref(null);
const moves=computed(()=>props.data.legal.filter(a=>a.type==='transfer'));
const matching=(from,i)=>moves.value.filter(a=>a.from===from&&(i===undefined||a.index===i));
const targets=computed(()=>selected.value?matching(selected.value.from,selected.value.index).map(a=>a.to):[]);
watch(()=>[props.data.matchId,props.data.version],()=>selected.value=null);
function choose(from,i){
  if(!props.interactive)return;
  const target=selected.value&&matching(selected.value.from,selected.value.index).find(a=>a.to===from);
  if(target){emit('action',target);selected.value=null;return;}
  const m=matching(from,i)[0];
  selected.value=m&&!(selected.value?.from===from&&selected.value.index===m.index)?{from,index:m.index}:null;
}
function auto(from,i){const m=matching(from,i).find(a=>a.to[0]==='b');if(props.interactive&&m)emit('action',m);}
function drag(e,from,i){const m=matching(from,i)[0];if(!props.interactive||!m){e.preventDefault();return;}selected.value={from,index:m.index};e.dataTransfer.setData('text/plain',from);}
function command(type){if(type==='restart'&&!window.confirm(t('replaceGame')))return;if(props.interactive&&props.data.legal.some(a=>a.type===type))emit('action',{type});}
const has=type=>props.interactive&&props.data.legal.some(a=>a.type===type);
</script>
<template>
  <div class="new-game-info"><span>{{ t('movesCount') }} {{ s.moves }}</span><span>{{ t('passes') }} {{ s.pass }}/{{ s.settings.passes||'∞' }}</span><span>{{ t('bases') }} {{ s.completed }}/52</span></div>
  <div class="solitaire-table" @keydown.esc="selected=null">
    <div class="solitaire-top">
      <button class="sol-slot" :disabled="!has('draw')" @click="command('draw')" :aria-label="t('inDeck')+' '+s.stock"><Card v-if="s.stock"/><span v-else>↻</span><small>{{ s.stock }}</small></button>
      <button class="sol-slot waste" :disabled="!interactive" @click="choose('waste')" @dblclick="auto('waste')" draggable="true" @dragstart="drag($event,'waste')" :aria-label="t('waste')"><Card v-for="(card,i) in s.waste" :key="card" :card="card" :style="{left:i*10+'%'}"/></button>
      <div/>
      <button v-for="(card,i) in s.bases" :key="i" class="sol-slot" :class="{target:targets.includes('b'+i)}" :aria-label="t('bases')+' '+['♣','♦','♥','♠'][i]" @click="choose('b'+i)" @dragover.prevent @drop.prevent="choose('b'+i)" draggable="true" @dragstart="drag($event,'b'+i)"><Card v-if="card" :card="card"/><span v-else>{{ ['♣','♦','♥','♠'][i] }}</span></button>
    </div>
    <div class="solitaire-columns">
      <div v-for="(column,i) in s.columns" :key="i" class="sol-column" :class="{target:targets.includes('c'+i)}" @dragover.prevent @drop.prevent="choose('c'+i)">
        <button v-if="!column.length" class="sol-slot" @click="choose('c'+i)" :aria-label="t('emptyColumn')">K</button>
        <button v-for="(card,j) in column" :key="j" class="sol-card" :class="{face:card,chosen:selected?.from==='c'+i&&j>=selected.index}" :disabled="!card||!interactive" :draggable="!!card" @click="choose('c'+i,j)" @dblclick="auto('c'+i,j)" @dragstart="drag($event,'c'+i,j)"><Card :card="card||undefined"/></button>
      </div>
    </div>
  </div>
  <div class="new-game-info"><button v-if="s.settings.undo" class="game-button" :disabled="!has('undo')" @click="command('undo')">{{ t('undo') }}</button><button class="game-button" :disabled="!has('restart')" @click="command('restart')">{{ t('restart') }}</button><button class="game-button" @click="emit('restart')">{{ t('newDeal') }}</button></div>
</template>
