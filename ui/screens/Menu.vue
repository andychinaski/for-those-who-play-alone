<script setup>
import {t} from '../../localization/index.js';
import {ref} from 'vue';
import GameFooter from '../components/GameFooter.vue';
import StatusLine from '../components/StatusLine.vue';
import durak from '../../assets/covers/durak.webp';
import battleship from '../../assets/covers/battleship.webp';
import chess from '../../assets/covers/chess.webp';
import poker from '../../assets/covers/poker.webp';
import ticTacToe from '../../assets/covers/tic-tac-toe.webp';
import dotsAndBoxes from '../../assets/covers/dots-and-boxes.webp';
import solitaire from '../../assets/covers/solitaire.webp';
import minesweeper from '../../assets/covers/minesweeper.webp';
import tetris from '../../assets/covers/tetris.webp';
const games = [
  {id:'durak',art:durak,available:true},
  {id:'battleship',art:battleship,available:true},
  {id:'chess',art:chess,available:true},
  {id:'poker',art:poker},
  {id:'ticTacToe',art:ticTacToe,available:true},
  {id:'dotsAndBoxes',art:dotsAndBoxes},
  {id:'solitaire',art:solitaire,available:true},
  {id:'minesweeper',art:minesweeper,available:true},
  {id:'tetris',art:tetris}
];
const pageSize = 4;
const pages = Array.from({length:Math.ceil(games.length/pageSize)},(_,i)=>games.slice(i*pageSize,(i+1)*pageSize));
const page = ref(0);
</script>
<template>
  <h1>{{ t('chooseGame') }}</h1>
  <section class="catalog" :aria-label="t('games')">
    <button class="catalog-arrow previous" type="button" :aria-label="t('previousGames')"
      :disabled="page===0" @click="page--"><span aria-hidden="true"></span></button>
    <div class="catalog-viewport">
      <div class="catalog-track" :style="{transform:'translateX('+(-page*100)+'%)'}">
        <div v-for="(gamesOnPage,index) in pages" :key="index" class="catalog-page"
          :inert="index!==page" :aria-hidden="index!==page">
          <component :is="game.available?'a':'article'" v-for="game in gamesOnPage" :key="game.id"
            :href="game.available?'/settings/'+game.id:undefined" class="cover" :class="{available:game.available}">
            <img :src="game.art" alt="">
            <h2>{{ t(game.id) }}</h2>
            <i class="ornament" aria-hidden="true">◇</i>
            <small v-if="!game.available"><img src="../../assets/icons/gear.svg" alt="">{{ t('inDevelopment') }}</small>
          </component>
        </div>
      </div>
    </div>
    <button class="catalog-arrow next" type="button" :aria-label="t('nextGames')"
      :disabled="page===pages.length-1" @click="page++"><span aria-hidden="true"></span></button>
    <span class="sr-only" aria-live="polite">{{ t('gamePage',{page:page+1,total:pages.length}) }}</span>
  </section>
  <StatusLine chat>{{ t('invite') }}</StatusLine>
  <GameFooter/>
</template>
