<script setup>
import {t} from '../../localization/index.js';
import {gridKeys} from '../grid-keys.js';
import {cell} from '../../scripts/games/tic-tac-toe.js';
defineProps({data:Object,interactive:Boolean});
const emit=defineEmits(['action']);
</script>
<template>
  <div class="new-game-info">{{ t('you') }} · {{ data.state.human }} / {{ t(data.opponent==='bot'?'bot':'agent') }} · {{ data.state.human==='X'?'O':'X' }}</div>
  <div class="tic-wrap"><div class="tic-labels"><span v-for="letter in t('ticColumns')" :key="letter">{{ letter }}</span></div><div class="tic-rows"><span v-for="n in 3" :key="n">{{ n }}</span></div><div class="tic-grid" @keydown="gridKeys($event,3)">
    <button v-for="(mark,i) in data.state.board" :key="i" type="button" class="tic-cell" :class="{recent:data.state.last===i,winning:data.state.lines.flat().includes(i)}" :aria-disabled="!interactive||!!mark" :aria-label="cell(i)+' '+(mark||'')" @click="interactive&&!mark&&emit('action',{type:'mark',cell:cell(i)})">{{ mark }}</button>
    <svg v-if="data.state.lines.length" viewBox="0 0 300 300" aria-hidden="true"><line v-for="line in data.state.lines" :key="line.join()" :x1="50+line[0]%3*100" :y1="50+Math.floor(line[0]/3)*100" :x2="50+line[2]%3*100" :y2="50+Math.floor(line[2]/3)*100"/></svg>
  </div></div>
</template>
