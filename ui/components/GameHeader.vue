<script setup>
import {t} from '../../localization/index.js';
import AudioControls from './AudioControls.vue';
import LanguageMenu from './LanguageMenu.vue';

defineProps({game:String,subtitle:String});
</script>
<template>
  <header class="mast">
    <strong class="brand">Play Alone</strong>
    <span v-if="game" class="game-name">
      <span v-if="game==='battleship'" aria-hidden="true">⚓︎</span>
      <span v-else-if="game==='chess'" aria-hidden="true">♟︎</span>
      <span v-else-if="game==='ticTacToe'" aria-hidden="true">×○</span>
      <span v-else-if="game==='minesweeper'" aria-hidden="true">✹</span>
      <img v-else src="../../assets/icons/spade.svg" alt="">{{ t(game) }}
    </span>
    <span v-if="subtitle" class="subtitle">{{ subtitle }}</span>
    <div class="mast-controls">
      <AudioControls/>
      <LanguageMenu/>
    </div>
  </header>
</template>
