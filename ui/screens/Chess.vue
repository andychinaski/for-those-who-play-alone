<script setup>
import {t} from '../../localization/index.js';
import {computed} from 'vue';
import Statistics from '../components/Statistics.vue';
import {name} from '../../scripts/games/chess.js';
const props = defineProps({data:Object});
const s = computed(()=>props.data.state);
const order = computed(()=>Array.from({length:64},(_,i)=>s.value.human==='w'?i^56:i^7));
const pieces = {p:'♟',r:'♜',n:'♞',b:'♝',q:'♛',k:'♚'};
</script>
<template>
  <div class="chess-layout">
    <aside><Statistics :stats="data.stats"/>
      <strong>{{ t(s.reason || (s.color==='w'?'whiteTurn':'blackTurn')) }}</strong>
      <p v-if="s.inCheck&&!s.reason">{{ t('check') }}</p>
    </aside>
    <div class="chess-grid">
      <template v-for="(i,j) in order" :key="i">
        <small v-if="j%8===0">{{ name(i)[1] }}</small>
        <div :aria-label="name(i)" :class="{dark:(i+Math.floor(i/8))%2===0, ivory:/[A-Z]/.test(s.board[i]),
          recent:s.last?.includes(name(i)), check:s.inCheck&&s.board[i]===(s.color==='w'?'K':'k')}">{{ pieces[s.board[i].toLowerCase()] }}</div>
        <small v-if="j%8===7">{{ name(i)[1] }}</small>
      </template>
      <small/><small v-for="i in order.slice(0,8)" :key="name(i)">{{ name(i)[0].toUpperCase() }}</small>
    </div>
  </div>
</template>
