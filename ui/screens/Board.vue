<script setup>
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
const connectionText = {loading:'Подключение…',offline:'Нет связи. Переподключение…',missing:'Сессия не найдена'};
const emit = defineEmits(['game']);
const names = {durak:'Дурак',battleship:'Морской бой',chess:'Шахматы'};
watch(()=>data.value?.game,game=>{
  if (!game) return;
  emit('game',game);
  document.title = names[game]+' · Play Alone';
});
const modes = {attack:'С какой карты заходишь?',defend:'Отбей карты или забери их.'};
const hint = computed(()=>{
  if (connection.value !== 'online') return connectionText[connection.value];
  const {result,legal,chat} = data.value;
  const {phase,turn,taking} = state.value;
  if (phase==='finished') return ({human:'Ты выиграл!',model:'Победил ИИ-агент.'}[result.winner] || 'Ничья.')+' Реванш?';
  if (data.value.game==='battleship' && phase==='placement') return 'Подтверди флот, затем напиши в чате «Корабли поставлены».';
  if (!chat) return 'Для ходов в чате нужна партия с параметром --chat true.';
  if (turn!=='human') return 'Ход ИИ-агента. Жди ответа в чате.';
  if (data.value.game==='battleship') return 'Твой ход. Напиши координаты в чате, например Б4.';
  if (data.value.game==='chess') return (state.value.inCheck?'Шах! ':'')+'Твой ход. Напиши его в чате.';
  const has = type=>legal.some(move=>move.type===type);
  if (phase==='defend' && !has('defend') && !has('transfer')) return 'Отбиться нечем. Напиши «Беру».';
  if (has('transfer')) return has('defend') ? 'Отбей, переведи или забери карты.' : 'Переведи или забери карты.';
  const finish = taking ? 'заверши ход' : 'объяви отбой';
  return 'Твой ход. '+(modes[phase] || (has('throw_in') ? 'Подкинь или '+finish+'.' : taking ? 'Заверши ход.' : 'Объяви отбой.'));
});
function weight(card) {
  return (state.value.trump===card.at(-1) ? 4 : 'CDHS'.indexOf(card.at(-1)))*13+
    ['6','7','8','9','10','J','Q','K','A'].indexOf(card.slice(0,-1));
}
const hand = computed(()=>state.value.hand.slice().sort((a,b)=>weight(a)-weight(b)));
const plurals = new Intl.PluralRules('ru');
const cardWord = computed(()=>({one:'карта',few:'карты',many:'карт'}[plurals.select(state.value.opponentCount)]));
const playable = computed(()=>new Set(data.value.legal.map(move=>move.card).filter(Boolean)));
function fan(i,n) {
  const offset = (i-(n+1)/2)/Math.max(1,(n-1)/2);
  return {transform:'translateY('+offset**2*9+'%) rotate('+offset*11+'deg)'};
}
</script>
<template>
  <template v-if="data && data.game!=='durak'">
    <GameHeader :game="names[data.game]" :subtitle="data.game==='chess' ? (state.human==='w'?'Ты играешь белыми':'Ты играешь чёрными') : (state.settings.repeat?'Повтор при попадании':'По очереди')"/>
    <section class="felt tabletop" aria-label="Игровой стол">
      <Battle v-if="data.game==='battleship'" :key="data.matchId" :data="data" :online="connection==='online'"/>
      <Chess v-else :data="data"/>
      <StatusLine>{{ hint }}</StatusLine>
    </section>
  </template>
  <template v-else-if="data">
  <GameHeader game="Дурак" :subtitle="state && (state.transfer ? 'Подкидной / Переводной' : 'Подкидной')"/>
  <section class="felt" v-if="state" aria-label="Игровой стол">
    <aside class="sidebar">
      <Statistics v-if="data.stats" :stats="data.stats"/>
      <div class="stock">
        <div v-if="state.bottom" class="pile">
          <Card :card="state.bottom"/>
          <Card v-if="state.deckCount>1"/>
        </div>
        В колоде · {{ state.deckCount }}
        <div class="trump">Козырь
          <svg :class="{red:['D','H'].includes(state.trump)}" :aria-label="state.trump" role="img"><use :href="suits+'#'+state.trump"/></svg>
        </div>
      </div>
    </aside>
    <section class="opponent">
      <div>ИИ-агент · {{ state.opponentCount }} {{ cardWord }}</div>
      <div class="fan" :style="{'--count':Math.min(12,state.opponentCount)}">
        <Card v-for="i in Math.min(12,state.opponentCount)" :key="i" :style="fan(i,Math.min(12,state.opponentCount))"/>
      </div>
    </section>
    <section class="field" aria-label="На столе" :style="{'--pairs':state.table.length}">
      <div class="pair" v-for="pair in state.table" :key="pair.id">
        <Card :card="pair.attack"/>
        <Card v-if="pair.defense" :card="pair.defense"/>
      </div>
    </section>
    <section class="hand" aria-label="Твои карты" :style="{'--count':hand.length}">
      <Card v-for="card in hand" :card="card" :key="card" :class="{legal:playable.size<hand.length && playable.has(card)}"/>
    </section>
    <StatusLine>{{ hint }}</StatusLine>
  </section>
  </template>
  <StatusLine v-else>{{ connectionText[connection] }}</StatusLine>
  <GameDetails v-if="data" :message="message" :connection="connection"
    :history="history" :history-error="historyError"/>
</template>
