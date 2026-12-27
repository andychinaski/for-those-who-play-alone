<script setup>
import {t} from '../../localization/index.js';
import {computed,ref,watch} from 'vue';
import Statistics from '../components/Statistics.vue';
import {name} from '../../scripts/games/chess.js';
const props = defineProps({data:Object,interactive:Boolean});
const emit = defineEmits(['action']);
const s = computed(()=>props.data.state);
const order = computed(()=>Array.from({length:64},(_,i)=>s.value.human==='w'?i^56:i^7));
const pieces = {p:'♟',r:'♜',n:'♞',b:'♝',q:'♛',k:'♚'};
const selected = ref(null), promotions = ref([]);
const sources = computed(()=>new Set(props.interactive?props.data.legal.map(move=>move.uci.slice(0,2)):[]));
const destinations = computed(()=>props.interactive&&selected.value ? props.data.legal.filter(move=>move.uci.startsWith(selected.value)) : []);
const targets = computed(()=>new Set(destinations.value.map(move=>move.uci.slice(2,4))));
watch([()=>props.data.matchId,()=>props.data.version],()=>{
  selected.value = null;
  promotions.value = [];
});
function select(square) {
  const moves = destinations.value.filter(move=>move.uci.slice(2,4)===square);
  if (moves.length===1) emit('action',moves[0]);
  else if (moves.length) promotions.value = moves;
  else {
    promotions.value = [];
    selected.value = selected.value===square ? null : square;
  }
}
</script>
<template>
  <div class="chess-layout" @keydown.esc="selected=null;promotions=[]">
    <aside><Statistics :stats="data.stats" :bot="data.opponent==='bot'"/>
      <div class="chess-turn-info">
        <strong>{{ t(s.reason || (s.color==='w'?'whiteTurn':'blackTurn')) }}</strong>
        <p v-if="s.inCheck&&!s.reason" class="chess-check">{{ t('check') }}</p>
      </div>
    </aside>
    <div class="chess-grid">
      <template v-for="(i,j) in order" :key="i">
        <small v-if="j%8===0">{{ name(i)[1] }}</small>
        <component :is="sources.has(name(i))||targets.has(name(i))?'button':'div'" class="chess-square"
          :aria-label="name(i)" :type="sources.has(name(i))||targets.has(name(i))?'button':undefined"
          :class="{dark:(i+Math.floor(i/8))%2===0, ivory:/[A-Z]/.test(s.board[i]),
            recent:s.last?.includes(name(i)), check:s.inCheck&&s.board[i]===(s.color==='w'?'K':'k'),
            'square-target':targets.has(name(i)), 'square-empty':s.board[i]==='.', 'square-selected':selected===name(i)}"
          @click="(sources.has(name(i))||targets.has(name(i))) && select(name(i))">{{ pieces[s.board[i].toLowerCase()] }}</component>
        <small v-if="j%8===7">{{ name(i)[1] }}</small>
      </template>
      <small/><small v-for="i in order.slice(0,8)" :key="name(i)">{{ name(i)[0].toUpperCase() }}</small>
      <div v-if="interactive && promotions.length" class="promotion-controls" :aria-label="t('promotion')">
        <strong>{{ t('promotion') }}</strong>
        <div class="promotion-pieces">
          <button v-for="move in promotions" :key="move.uci" class="game-button" :class="{ivory:s.color==='w'}" type="button"
            :aria-label="t('promote'+move.uci.at(-1))" :title="t('promote'+move.uci.at(-1))" @click="emit('action',move)">{{ pieces[move.uci.at(-1)] }}</button>
        </div>
      </div>
    </div>
  </div>
</template>
