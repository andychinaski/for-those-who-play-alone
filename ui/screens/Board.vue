<script setup>
import {t,plural} from '../../localization/index.js';
import {playMoveSound} from '../audio.js';
import Battle from './Battle.vue';
import Solitaire from './Solitaire.vue';
import Minesweeper from './Minesweeper.vue';
import TicTacToe from './TicTacToe.vue';
import Chess from './Chess.vue';
import {computed,ref,watch} from 'vue';
import {useLive} from '../live.js';
import {postGame} from '../requests.js';
import {useDurakControls} from '../durak-controls.js';
import GameHeader from '../components/GameHeader.vue';
import HomeControl from '../components/HomeControl.vue';
import Statistics from '../components/Statistics.vue';
import StatusLine from '../components/StatusLine.vue';
import GameDetails from '../components/GameDetails.vue';
import Card from '../components/Card.vue';
import suits from '../../assets/icons/suits.svg';

const {message,connection,history,historyError} = useLive();
const data = computed(()=>message.value?.data);
const state = computed(()=>data.value?.state);
const newGame=computed(()=>['ticTacToe','minesweeper','solitaire'].includes(data.value?.game));
const rulesUrl=computed(()=>'/settings/'+data.value.game+'?'+new URLSearchParams({...data.value.settings,opponent:data.value.opponent}));
const bot = computed(()=>['bot','solo'].includes(data.value?.opponent));
const pending = ref(false), moveError = ref(false);
const canInput = computed(()=>bot.value && connection.value==='online' && !pending.value && state.value?.turn==='human');
watch([()=>data.value?.matchId,()=>data.value?.version],()=>{moveError.value=false;});
async function write(endpoint,action) {
  if (!bot.value || pending.value || connection.value!=='online') return;
  pending.value = true;
  moveError.value = false;
  try {
    const {sessionId,matchId,version} = data.value;
    await postGame('/'+sessionId+'/'+endpoint,{matchId,expectedVersion:version,...(action && {action})});
  } catch {
    moveError.value = true;
  } finally {
    pending.value = false;
  }
}
const send = action=>write('actions',action);
function newDeal(){if(data.value.result.status!=='active'||window.confirm(t('replaceGame')))write('rematch');}
const {picked,defenseCard,staged,defending,has,stagedCard,isSelected,canSelect,canCover,pick,cover,play}
  = useDurakControls(data,canInput,send);
const emit = defineEmits(['game']);
watch(()=>data.value?.game,game=>{
  if (game) emit('game',game);
});
let audioMatch,heardVersion;
watch(data,snapshot=>{
  if (!snapshot) return;
  if (snapshot.matchId!==audioMatch) {
    audioMatch = snapshot.matchId;
    heardVersion = snapshot.version;
  }
});
watch(history,entries=>{
  const snapshot = data.value;
  const latest = entries[0];
  if (!snapshot || snapshot.matchId!==audioMatch || !latest ||
      latest.version!==snapshot.version || latest.version<=heardVersion) return;
  heardVersion = latest.version;
  playMoveSound(snapshot.game,latest.events);
});
const hint = computed(()=>{
  if (connection.value !== 'online') return t(connection.value);
  const {result,legal,chat,game} = data.value;
  const {phase,turn,taking,inCheck} = state.value;
  if(game==='solitaire') return t(phase==='finished'?'humanWin':'solInstructions');
  if(game==='minesweeper') return t(phase==='finished'?(result.winner==='human'?'humanWin':'mineLost'):'mineInstructions');
  if (phase==='finished') return t(result.winner==='human'?'humanWin':result.winner==='model'?(bot.value?'botWin':'agentWin'):'drawRematch');
  if (bot.value) {
    if (phase==='placement') return t('botNavalSetup');
    if (turn!=='human') return t('botTurn');
    if (game==='battleship') return t('botNavalTurn');
    if (game==='ticTacToe') return t('ticTurn');
    if (game==='chess') return t(inCheck?'botChessCheck':'botChessTurn');
    return t(phase==='attack'?'botDurakAttack':phase==='defend'?'botDurakDefend':'botDurakThrow');
  }
  if (game==='battleship' && phase==='placement') return t('navalSetup');
  if (!chat) return t('enableChat');
  if (turn!=='human') return t('agentTurn');
  if (game==='battleship') return t('navalTurn');
  if (game==='ticTacToe') return t('ticInstructions');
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
const collectedBy = ref(null);
watch(data,(next,previous)=>{
  if (next?.game!=='durak' || next.matchId!==previous?.matchId) {
    collectedBy.value = null;
  } else if (next.state.round!==previous.state.round) {
    const last = previous.state;
    collectedBy.value = last.taking && next.state.round===last.round+1
      ? (last.attacker==='human'?'model':'human') : null;
  }
});
function fan(i,n) {
  const offset = (i-(n+1)/2)/Math.max(1,(n-1)/2);
  return {transform:'translateY('+offset**2*9+'%) rotate('+offset*11+'deg)'};
}
</script>
<template>
  <template v-if="data && data.game!=='durak'">
    <GameHeader :game="data.game"
      :subtitle="data.game==='chess' ? (state.human==='w'?t('playWhite'):t('playBlack')) : data.game==='battleship' ? (state.settings.repeat?t('repeatOnHit'):t('takeTurns')) : t(data.game==='solitaire'?'solInstructions':data.game==='minesweeper'?'mineInstructions':'ticInstructions')"/>
    <section class="felt tabletop game-field" :aria-label="t('table')">
      <HomeControl :back="newGame" :session="data"/>
      <a v-if="newGame" class="game-button rules-link" :href="rulesUrl">{{ t('rules') }}</a>
      <Battle v-if="data.game==='battleship'" :key="data.matchId" :data="data" :online="connection==='online'"
        :interactive="canInput" @action="send"/>
      <Solitaire v-else-if="data.game==='solitaire'" :data="data" :interactive="canInput" @action="send" @restart="newDeal"/>
      <Minesweeper v-else-if="data.game==='minesweeper'" :data="data" :interactive="canInput" :restartable="connection==='online'&&!pending" @action="send" @restart="newDeal"/>
      <TicTacToe v-else-if="data.game==='ticTacToe'" :data="data" :interactive="canInput" @action="send"/>
      <Chess v-else :data="data" :interactive="canInput" @action="send"/>
      <StatusLine>{{ hint }}</StatusLine>
      <button v-if="bot && !['solitaire','minesweeper'].includes(data.game) &&
          (['chess','ticTacToe'].includes(data.game)||data.result.status==='finished')"
        class="game-button primary" :class="{'stable-rematch-hidden':data.result.status!=='finished'}"
        :disabled="pending||data.result.status!=='finished'" @click="write('rematch')">{{ t('rematch') }}</button>
    </section>
  </template>
  <template v-else-if="data">
  <GameHeader game="durak" :subtitle="state && (state.transfer ? t('durakModes') : t('throwInMode'))"/>
  <section class="felt game-field" v-if="state" :aria-label="t('table')">
    <HomeControl :back="['ticTacToe','minesweeper','solitaire'].includes(data.game)" :session="data"/>
    <aside class="sidebar">
      <Statistics v-if="data.stats" :stats="data.stats" :bot="bot"/>
      <div class="stock">
        <div class="pile">
          <Card v-if="state.bottom" :card="state.bottom"/>
          <Card v-if="state.deckCount>1"/>
        </div>
        {{ t('inDeck') }} · {{ state.deckCount }}
        <div class="trump">{{ t('trump') }}
          <svg :class="{red:['D','H'].includes(state.trump)}" :aria-label="state.trump" role="img"><use :href="suits+'#'+state.trump"/></svg>
        </div>
      </div>
    </aside>
    <section class="opponent">
      <div>{{ plural(bot?'botCards':'opponentCards',state.opponentCount) }}</div>
      <TransitionGroup tag="div" name="fan-card" class="fan" :class="{'from-table':collectedBy==='model'}"
        :style="{'--count':Math.min(12,state.opponentCount)}">
        <span v-for="i in Math.min(12,state.opponentCount)" :key="i" class="fan-item">
          <Card :style="fan(i,Math.min(12,state.opponentCount))"/>
        </span>
      </TransitionGroup>
    </section>
    <TransitionGroup tag="section" name="table-pair" class="field"
      :aria-label="t('onTable')" :style="{'--pairs':state.table.length}">
      <div class="pair" v-for="pair in state.table" :key="pair.id" :class="{'from-opponent':state.attacker==='model'}">
        <Card :card="pair.attack"/>
        <Transition name="table-defense">
          <Card v-if="pair.defense || stagedCard(pair.id)" :card="pair.defense || stagedCard(pair.id)"
            :class="{'staged-defense':!pair.defense,'from-opponent':state.attacker==='human'}"/>
        </Transition>
        <button v-if="canCover(pair.id)" type="button" class="defense-target"
          :aria-label="t('coverTarget',{n:pair.id})" @click="cover(pair.id)"></button>
      </div>
    </TransitionGroup>
    <TransitionGroup tag="section" name="hand-card" class="hand" :class="{'from-table':collectedBy==='human'}"
      :aria-label="t('yourCards')" :style="{'--count':hand.length}">
      <div v-for="card in hand" :key="card" class="hand-item">
        <button v-if="canSelect(card)" type="button" class="card-button"
          :class="{legal:playable.size<hand.length,chosen:isSelected(card)}" :aria-pressed="isSelected(card)" @click="pick(card)">
          <Card :card="card"/>
        </button>
        <Card v-else :card="card" :class="{
          legal:playable.size<hand.length && playable.has(card),
          unavailable:state.turn==='human' && !playable.has(card)
        }"/>
      </div>
    </TransitionGroup>
    <div class="durak-prompt" :class="{'with-actions':bot}">
      <div v-if="bot && (canInput || data.result.status==='finished')" class="durak-actions">
        <button v-if="data.result.status==='finished'" class="game-button primary" :disabled="pending"
          @click="write('rematch')">{{ t(data.game==='minesweeper'?'newField':'rematch') }}</button>
        <template v-else>
          <button v-if="defending ? staged.length : has(state.phase==='attack'?'attack':'throw_in')" class="game-button primary"
            :disabled="!picked.length && !staged.length" @click="play">
            {{ t(defending?'coverCards':state.phase==='attack'?'attackCards':'throwCards') }}
          </button>
          <button v-if="defending && defenseCard && has('transfer',defenseCard) && !staged.length" class="game-button"
            @click="send({type:'transfer',card:defenseCard})">{{ t('transfer') }}</button>
          <button v-if="has('take')" class="game-button" @click="send({type:'take'})">{{ t('take') }}</button>
          <button v-if="has('finish')" class="game-button" @click="send({type:'finish'})">
            {{ t(state.taking?'finishMove':'discarded') }}
          </button>
        </template>
      </div>
      <StatusLine>{{ hint }}</StatusLine>
    </div>
  </section>
  </template>
  <template v-else>
    <GameHeader/>
    <StatusLine>{{ t(connection) }}</StatusLine>
  </template>
  <p v-if="moveError" class="game-error" role="alert">{{ t('moveFailed') }}</p>
  <GameDetails v-if="data" :message="message" :connection="connection"
    :history="history" :history-error="historyError"/>
</template>
