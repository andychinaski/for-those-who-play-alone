<script setup>
import {t,plural} from '../../localization/index.js';
import Battle from './Battle.vue';
import Chess from './Chess.vue';
import {computed,watch} from 'vue';
import {useLive} from '../live.js';
import GameHeader from '../components/GameHeader.vue';
import Statistics from '../components/Statistics.vue';
import StatusLine from '../components/StatusLine.vue';
import GameDetails from '../components/GameDetails.vue';
import Card from '../components/Card.vue';
import suits from '../../assets/icons/suits.svg';

const {message,connection,history,historyError} = useLive();
const data = computed(()=>message.value?.data);
const state = computed(()=>data.value?.state);
const emit = defineEmits(['game']);
watch(()=>data.value?.game,game=>{
  if (game) emit('game',game);
});
const hint = computed(()=>{
  if (connection.value !== 'online') return t(connection.value);
  const {result,legal,chat,game} = data.value;
  const {phase,turn,taking,inCheck} = state.value;
  if (phase==='finished') return t(result.winner==='human'?'humanWin':result.winner==='model'?'agentWin':'drawRematch');
  if (game==='battleship' && phase==='placement') return t('navalSetup');
  if (!chat) return t('enableChat');
  if (turn!=='human') return t('agentTurn');
  if (game==='battleship') return t('navalTurn');
  if (game==='chess') return t(inCheck?'chessInCheck':'chessTurn');
  const has = type=>legal.some(move=>move.type===type);
  if (phase==='defend' && !has('defend') && !has('transfer')) return t('cannotDefend');
  if (has('transfer')) return t(has('defend')?'defendTransfer':'transferOrTake');
  if (phase==='attack') return t('durakAttack');
  if (phase==='defend') return t('durakDefend');
  if (has('throw_in')) return t(taking?'throwOrFinish':'throwOrDiscard');
  return t(taking?'finishTurn':'discardRound');
});
function weight(card) {
  return (state.value.trump===card.at(-1) ? 4 : 'CDHS'.indexOf(card.at(-1)))*13+
    ['6','7','8','9','10','J','Q','K','A'].indexOf(card.slice(0,-1));
}
const hand = computed(()=>state.value.hand.slice().sort((a,b)=>weight(a)-weight(b)));
const playable = computed(()=>new Set(data.value.legal.map(move=>move.card).filter(Boolean)));
function fan(i,n) {
  const offset = (i-(n+1)/2)/Math.max(1,(n-1)/2);
  return {transform:'translateY('+offset**2*9+'%) rotate('+offset*11+'deg)'};
}
</script>
<template>
  <template v-if="data && data.game!=='durak'">
    <GameHeader :game="data.game" :subtitle="data.game==='chess' ? (state.human==='w'?t('playWhite'):t('playBlack')) : (state.settings.repeat?t('repeatOnHit'):t('takeTurns'))"/>
    <section class="felt tabletop" :aria-label="t('table')">
      <Battle v-if="data.game==='battleship'" :key="data.matchId" :data="data" :online="connection==='online'"/>
      <Chess v-else :data="data"/>
      <StatusLine>{{ hint }}</StatusLine>
    </section>
  </template>
  <template v-else-if="data">
  <GameHeader game="durak" :subtitle="state && (state.transfer ? t('durakModes') : t('throwInMode'))"/>
  <section class="felt" v-if="state" :aria-label="t('table')">
    <aside class="sidebar">
      <Statistics v-if="data.stats" :stats="data.stats"/>
      <div class="stock">
        <div v-if="state.bottom" class="pile">
          <Card :card="state.bottom"/>
          <Card v-if="state.deckCount>1"/>
        </div>
        {{ t('inDeck') }} · {{ state.deckCount }}
        <div class="trump">{{ t('trump') }}
          <svg :class="{red:['D','H'].includes(state.trump)}" :aria-label="state.trump" role="img"><use :href="suits+'#'+state.trump"/></svg>
        </div>
      </div>
    </aside>
    <section class="opponent">
      <div>{{ plural('opponentCards',state.opponentCount) }}</div>
      <div class="fan" :style="{'--count':Math.min(12,state.opponentCount)}">
        <Card v-for="i in Math.min(12,state.opponentCount)" :key="i" :style="fan(i,Math.min(12,state.opponentCount))"/>
      </div>
    </section>
    <TransitionGroup tag="section" name="table-pair" class="field"
      :aria-label="t('onTable')" :style="{'--pairs':state.table.length}">
      <div class="pair" v-for="pair in state.table" :key="pair.id">
        <Card :card="pair.attack"/>
        <Transition name="table-defense">
          <Card v-if="pair.defense" :card="pair.defense"/>
        </Transition>
      </div>
    </TransitionGroup>
    <section class="hand" :aria-label="t('yourCards')" :style="{'--count':hand.length}">
      <Card v-for="card in hand" :card="card" :key="card" :class="{
        legal:playable.size<hand.length && playable.has(card),
        unavailable:state.turn==='human' && !playable.has(card)
      }"/>
    </section>
    <StatusLine>{{ hint }}</StatusLine>
  </section>
  </template>
  <template v-else>
    <GameHeader/>
    <StatusLine>{{ t(connection) }}</StatusLine>
  </template>
  <GameDetails v-if="data" :message="message" :connection="connection"
    :history="history" :history-error="historyError"/>
</template>
