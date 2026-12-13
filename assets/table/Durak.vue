<script setup>
import { ref,computed,watch } from 'vue';
import { cardName,suits,names,describe } from './cards.js';

const props = defineProps(['state','legal','disabled','selected']);
const emit = defineEmits(['select']);
const choice = ref(null);
const moves = card => props.legal.filter(a=>a.card === card);
const options = computed(()=>choice.value ? moves(choice.value) : []);
const hand = computed(()=>props.state.hand.slice().sort((a,b)=>weight(a)-weight(b)));
function weight(card) {
  const suit = card.at(-1);
  return (suit === props.state.trump ? 4 : 'CDHS'.indexOf(suit))*10 +
    ['6','7','8','9','10','J','Q','K','A'].indexOf(card.slice(0,-1));
}
function choose(card) {
  const actions = moves(card);
  choice.value = actions.length > 1 ? card : null;
  emit('select',actions.length === 1 ? actions[0] : null);
}
watch(()=>props.state,()=>{ choice.value=null; });
watch(()=>props.selected,action=>{ if (action) choice.value=null; });
const hint = computed(()=>{
  const s = props.state;
  if (s.phase === 'finished') return 'Партия завершена';
  if (s.turn !== 'human') return 'Ожидайте ответа в чате';
  if (s.phase === 'attack') return 'Выберите карту для захода';
  if (s.phase === 'defend') return 'Выберите карту защиты или возьмите стол';
  return s.taking ? 'Соперник берёт. Подкиньте или завершите' : 'Подкиньте карту или завершите отбой';
});
</script>

<template>
  <div class="deckline">
    <div><small>Колода · {{ state.deckCount }}</small>
      <b v-if="state.bottom" class="trump" :class="state.trump">{{ cardName(state.bottom) }}</b>
      <b v-else> {{ suits[state.trump] }}</b>
    </div>
    <div class="opponent"><span class="back" aria-hidden="true"></span> ChatGPT · {{ state.opponentCount }}</div>
  </div>
  <div class="row"><small>Козырь · {{ names[state.trump] }}</small><small>Атак {{ state.table.length }} из {{ state.limit }}</small></div>
  <div class="pairs">
    <div v-if="!state.table.length" class="empty">Розыгрыш {{ state.round }}</div>
    <div v-for="pair in state.table" :key="pair.id" class="pair">
      <small>№{{ pair.id }}</small>
      <span class="card" :class="pair.attack.at(-1)">{{ cardName(pair.attack) }}</span>
      <span v-if="pair.defense" class="card cover" :class="pair.defense.at(-1)">{{ cardName(pair.defense) }}</span>
    </div>
  </div>
  <p>{{ hint }}</p>
  <div class="hand" aria-label="Ваши карты">
    <button v-for="card in hand" :key="card" class="card"
      :aria-label="card.slice(0,-1)+' '+names[card.at(-1)]"
      :class="[card.at(-1),{chosen:selected?.card===card || choice===card}]"
      :disabled="disabled || !moves(card).length" @click="choose(card)">
      {{ card.slice(0,-1) }}<span>{{ suits[card.at(-1)] }}</span>
    </button>
  </div>
  <div v-if="options.length" class="buttons options">
    <button v-for="move in options" :key="describe(move)" :disabled="disabled" @click="emit('select',move)">
      {{ describe(move) }}
    </button>
    <button class="secondary" @click="choice=null">Отмена</button>
  </div>
  <small>Перевод {{ !state.transfer ? 'отключён' : state.round === 1 ? 'со второго розыгрыша' : 'включён' }} · В отбое {{ state.discardCount }}</small>
</template>

<style scoped>
.deckline,.opponent,.pairs,.hand {display:flex;align-items:center;gap:.45rem;flex-wrap:wrap}
.deckline {margin:1rem 0 .45rem;justify-content:space-between;font-size:.9rem}
.back {width:23px;height:32px;border:2px solid #fff9eb;border-radius:4px;background:repeating-linear-gradient(45deg,#80442c 0 2px,#e6a678 2px 4px)}
.trump,.card {color:#132839;background:#fffaf0;border-radius:7px;box-shadow:0 2px 3px #001c1870;font:700 1.15rem Georgia,serif}
.trump {margin-left:.5rem;padding:.4rem .3rem}
.pairs {justify-content:center;min-height:135px;padding:.65rem 0;border-block:1px solid #ffffff36;margin-top:.7rem}
.empty {color:#d2e7db;font-size:1.1rem}
.pair {position:relative;width:79px;height:111px}
.pair small {display:block}
.card {display:inline-flex;flex-direction:column;justify-content:space-between;align-items:flex-start;width:clamp(44px,6.6vw,68px);aspect-ratio: .71;padding:.3rem}
.card span {align-self:center;font-size:1.5em;line-height:1}
.pair .card {width:47px;font-size:1.05rem}
.cover {position:absolute;left:25px;top:43px;transform:rotate(7deg)}
.hand {gap:clamp(4px,.5vw,8px);margin:1rem 0 .5rem}
.card.H,.card.D,.trump.H,.trump.D {color:#b12532}
.card:disabled {opacity:1;background:#c1d0c8}
.card:enabled:hover,.chosen {transform:translateY(-6px);outline:3px solid #ffda84}
.options {margin:.8rem 0}
</style>
