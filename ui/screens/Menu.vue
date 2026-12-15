<script setup>
import {t} from '../../localization/index.js';
import GameFooter from '../components/GameFooter.vue';
import StatusLine from '../components/StatusLine.vue';
import durak from '../../assets/covers/durak.webp';
import battleship from '../../assets/covers/battleship.webp';
import chess from '../../assets/covers/chess.webp';
import poker from '../../assets/covers/poker.webp';
const games = [
  {id:'durak',art:durak,available:true},
  {id:'battleship',art:battleship,available:true},
  {id:'chess',art:chess,available:true},
  {id:'poker',art:poker}
];
</script>
<template>
  <h1>{{ t('chooseGame') }}</h1>
  <section class="catalog" :aria-label="t('games')">
    <component :is="game.available?'a':'article'" v-for="game in games" :key="game.id"
      :href="game.available?'/settings/'+game.id:undefined" class="cover" :class="{available:game.available}">
      <img :src="game.art" alt="">
      <h2>{{ t(game.id) }}</h2>
      <i class="ornament" aria-hidden="true">◇</i>
      <small v-if="!game.available"><img src="../../assets/icons/gear.svg" alt="">{{ t('inDevelopment') }}</small>
    </component>
  </section>
  <StatusLine chat>{{ t('invite') }}</StatusLine>
  <GameFooter/>
</template>
