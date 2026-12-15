<script setup>
import {t} from '../../localization/index.js';
import SettingRow from '../components/SettingRow.vue';
import StatusLine from '../components/StatusLine.vue';
defineProps({transfer:Boolean,game:String});
const params = new URLSearchParams(location.search);
const selected = (key,values)=>Math.max(0,values.indexOf(params.get(key)));
</script>
<template>
  <h1>{{ t('rules') }}</h1>
  <dl v-if="game==='battleship'" class="settings">
    <SettingRow :label="t('firstMove')" :options="[t('you'),t('agent'),t('randomChoice')]" :active="selected('first',['human','model','random'])"/>
    <SettingRow :label="t('onHit')" :options="[t('extraShot'),t('alternate')]" :active="Number(params.get('repeat')==='false')"/>
    <SettingRow :label="t('grid')" :options="[t('gridSize')]"/>
    <SettingRow :label="t('fleet')" :options="[t('fleetSize')]"/>
    <SettingRow :label="t('placement')" :options="[t('placementRules')]"/>
  </dl>
  <dl v-else-if="game==='chess'" class="settings">
    <SettingRow :label="t('yourColor')" :options="[t('white'),t('black'),t('randomChoice')]" :active="selected('color',['white','black','random'])"/>
    <SettingRow :label="t('firstMove')" :options="[t('white')]"/>
    <SettingRow :label="t('time')" :options="[t('unlimited')]"/>
    <SettingRow :label="t('chatMoves')" :options="[t('chessExamples')]"/>
    <SettingRow :label="t('drawLabel')" :options="[t('drawRules')]"/>
  </dl>
  <dl v-else class="settings">
    <SettingRow :label="t('gameMode')" :options="[t('throwInMode'),t('transferMode')]" :active="Number(transfer)"/>
    <SettingRow :label="t('deck')" :options="[t('deckSize')]"/>
    <SettingRow :label="t('firstMove')" :options="[t('lowestTrump')]"/>
    <SettingRow :label="t('attackLimit')" :options="[t('attackLimitRule')]"/>
    <SettingRow :label="t('transfer')" :options="[transfer ? t('fromSecond') : t('disabled')]"/>
  </dl>
  <StatusLine chat>{{ t('confirmRules') }}</StatusLine>
</template>
