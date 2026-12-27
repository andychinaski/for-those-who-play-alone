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
const canFinish=computed(()=>props.data.legal.some(a=>a.type==='autoFinish'));
const stackOffset=(column,index)=>index+2*Math.max(0,index-column.filter(card=>!card).length);
</script>
<template>
  <div class="new-game-info solitaire-summary"><span>{{ t('movesCount') }} <strong>{{ s.moves }}</strong></span><span>{{ t('passes') }} <strong>{{ s.pass }}/{{ s.settings.passes||'∞' }}</strong></span><span>{{ t('bases') }} <strong>{{ s.completed }}/52</strong></span></div>
  <div class="solitaire-table" @keydown.esc="selected=null">
    <div class="solitaire-top">
      <button class="sol-slot" :disabled="!has('draw')" @click="command('draw')" :aria-label="t('inDeck')+' '+s.stock"><Card v-if="s.stock"/><span v-else>↻</span><small>{{ s.stock }}</small></button>
      <button class="sol-slot waste" :class="{chosen:selected?.from==='waste'}" :disabled="!interactive||!s.waste.length" :aria-pressed="selected?.from==='waste'" @click="choose('waste')" @dblclick="auto('waste')" draggable="true" @dragstart="drag($event,'waste')" :aria-label="t('waste')"><Card v-for="(card,i) in s.waste" :key="card" :card="card" compact :style="{left:i*13+'%'}"/></button>
      <button v-for="(card,i) in s.bases" :key="i" class="sol-slot" :class="{target:targets.includes('b'+i)}" :aria-label="t('bases')+' '+['♣','♦','♥','♠'][i]" @click="choose('b'+i)" @dragover.prevent @drop.prevent="choose('b'+i)" draggable="true" @dragstart="drag($event,'b'+i)"><Card v-if="card" :card="card" compact/><span v-else>{{ ['♣','♦','♥','♠'][i] }}</span></button>
    </div>
    <div class="solitaire-columns">
      <div v-for="(column,i) in s.columns" :key="i" class="sol-column" :class="{target:targets.includes('c'+i)}" :style="{'--stack-points':stackOffset(column,column.length-1)}" @click.self="choose('c'+i)" @dragover.prevent @drop.prevent="choose('c'+i)">
        <button v-if="!column.length" class="sol-slot" @click="choose('c'+i)" :aria-label="t('emptyColumn')">{{ s.settings.emptyColumns?'·':'K' }}</button>
        <button v-for="(card,j) in column" :key="j" class="sol-card" :class="{chosen:selected?.from==='c'+i&&j>=selected.index}" :style="{'--stack-offset':stackOffset(column,j)}" :disabled="!card||!interactive" :aria-pressed="!!card&&selected?.from==='c'+i&&j>=selected.index" :draggable="!!card" @click="choose('c'+i,j)" @dblclick="auto('c'+i,j)" @dragstart="drag($event,'c'+i,j)"><Card :card="card||undefined" compact/></button>
      </div>
    </div>
  </div>
  <div class="new-game-info solitaire-actions"><button v-if="s.settings.undo" class="game-button" :disabled="!has('undo')" @click="command('undo')">{{ t('undo') }}</button><button class="game-button" :disabled="!has('restart')" @click="command('restart')">{{ t('restart') }}</button><button class="game-button" @click="emit('restart')">{{ t('newDeal') }}</button><button v-if="canFinish" class="game-button primary" :disabled="!has('autoFinish')" @click="command('autoFinish')">{{ t('autoFinish') }}</button></div>
</template>
