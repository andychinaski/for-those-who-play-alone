<script setup>
import GameHeader from './components/GameHeader.vue';
import Menu from './screens/Menu.vue';
import Rules from './screens/Rules.vue';
import Board from './screens/Board.vue';

const screen = location.pathname.startsWith('/s/') ? 'board' :
  location.pathname === '/settings/durak' ? 'rules' : 'menu';
const transfer = new URLSearchParams(location.search).get('transfer') !== 'false';
document.title = {menu:'Play Alone',rules:'Правила партии · Play Alone',board:'Дурак · Play Alone'}[screen];
</script>

<template>
  <div class="scene" :class="screen" :data-theme="screen === 'menu' ? 'menu' : 'durak'">
    <div class="stage">
      <template v-if="screen === 'menu'">
        <GameHeader subtitle="Игровой режим с ИИ-агентом"/>
        <Menu/>
      </template>
      <template v-else-if="screen === 'rules'">
        <GameHeader game="Дурак"/>
        <section class="felt"><Rules :transfer="transfer"/></section>
      </template>
      <Board v-else/>
    </div>
  </div>
</template>
