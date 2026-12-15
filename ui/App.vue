<script setup>
import {t} from '../localization/index.js';
import GameHeader from './components/GameHeader.vue';
import HomeControl from './components/HomeControl.vue';
import Menu from './screens/Menu.vue';
import Rules from './screens/Rules.vue';
import Board from './screens/Board.vue';
import {setAudioTheme} from './audio.js';

import {ref,watchEffect} from 'vue';
const game = ref(location.pathname.startsWith('/settings/') ? location.pathname.split('/')[2] : 'menu');
const screen = location.pathname.startsWith('/s/') ? 'board' :
  location.pathname.startsWith('/settings/') ? 'rules' : 'menu';
const transfer = new URLSearchParams(location.search).get('transfer') !== 'false';
watchEffect(()=>setAudioTheme(screen==='board' && game.value==='menu' ? null : game.value));
watchEffect(()=>{
  document.title = screen==='menu' ? 'Play Alone' :
    t(screen==='rules'?'rules':game.value==='menu'?'table':game.value)+' · Play Alone';
});
</script>

<template>
  <div class="scene" :class="screen" :data-theme="game">
    <div class="stage">
      <template v-if="screen === 'menu'">
        <GameHeader :subtitle="t('playModes')"/>
        <Menu/>
      </template>
      <template v-else-if="screen === 'rules'">
        <GameHeader :game="game"/>
        <section class="felt game-field">
          <HomeControl back/>
          <Rules :game="game" :transfer="transfer"/>
        </section>
      </template>
      <Board v-else @game="game=$event"/>
    </div>
  </div>
</template>
