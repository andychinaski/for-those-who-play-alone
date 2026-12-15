<script setup>
import GameFooter from '../components/GameFooter.vue';
import StatusLine from '../components/StatusLine.vue';
import durak from '../../assets/covers/durak.webp';
import battleship from '../../assets/covers/battleship.webp';
import chess from '../../assets/covers/chess.webp';
import poker from '../../assets/covers/poker.webp';
const games = [
  {name:'Дурак',art:durak,available:true},
  {name:'Морской бой',art:battleship,available:true},
  {name:'Шахматы',art:chess,available:true},
  {name:'Покер',art:poker}
];
</script>
<template>
  <h1>Выбери игру</h1>
  <section class="catalog" aria-label="Игры">
    <article v-for="game in games" :key="game.name" class="cover" :class="{available:game.available}">
      <img :src="game.art" alt="">
      <h2>{{ game.name }}</h2>
      <i class="ornament" aria-hidden="true">◇</i>
      <small v-if="!game.available"><img src="../../assets/icons/gear.svg" alt="">В разработке</small>
    </article>
  </section>
  <StatusLine chat>Напиши в чате, во что хочешь сыграть</StatusLine>
  <GameFooter/>
</template>
