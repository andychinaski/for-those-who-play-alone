<script setup>
import {t} from '../../localization/index.js';
import {computed,ref} from 'vue';
import SettingRow from '../components/SettingRow.vue';
import StatusLine from '../components/StatusLine.vue';
import {postGame} from '../requests.js';
const props = defineProps({transfer:Boolean,game:String});
const params = new URLSearchParams(location.search);
const selected = (key,values)=>Math.max(0,values.indexOf(params.get(key)));
const firstChoices = ['human','model','random'], colorChoices = ['white','black','random'];
const opponent = ref(0), first = ref(selected('first',firstChoices)), color = ref(selected('color',colorChoices));
const repeat = ref(Number(params.get('repeat')==='false')), transferChoice = ref(Number(props.transfer));
const bot = computed(()=>opponent.value===1);
const busy = ref(false), error = ref(false);
let lastStart;

async function play() {
  busy.value = true;
  error.value = false;
  const settings = props.game==='battleship' ? {first:firstChoices[first.value],repeat:repeat.value===0} :
    props.game==='chess' ? {color:colorChoices[color.value]} : {transfer:Boolean(transferChoice.value)};
  const key = JSON.stringify(settings);
  if (lastStart?.key!==key) lastStart = {key,requestId:crypto.randomUUID()};
  try {
    const data = await postGame('',{game:props.game,opponent:'bot',settings,requestId:lastStart.requestId});
    location.assign(data.viewUrl);
  } catch {
    error.value = true;
    busy.value = false;
  }
}
</script>
<template>
  <h1>{{ t('rules') }}</h1>
  <dl class="settings">
    <SettingRow :label="t('opponent')" :options="[t('agent'),t('bot')]" :active="opponent"
      interactive @select="opponent=$event"/>
  </dl>
  <dl v-if="game==='battleship'" class="settings">
    <SettingRow :label="t('firstMove')" :options="[t('you'),t('agent'),t('randomChoice')]"
      :alternate-options="[null,t('bot')]" :alternate="bot"
      :active="first" :interactive="bot" @select="first=$event"/>
    <SettingRow :label="t('onHit')" :options="[t('extraShot'),t('alternate')]"
      :active="repeat" :interactive="bot" @select="repeat=$event"/>
    <SettingRow :label="t('grid')" :options="[t('gridSize')]"/>
    <SettingRow :label="t('fleet')" :options="[t('fleetSize')]"/>
    <SettingRow :label="t('placement')" :options="[t('placementRules')]"/>
  </dl>
  <dl v-else-if="game==='chess'" class="settings">
    <SettingRow :label="t('yourColor')" :options="[t('white'),t('black'),t('randomChoice')]"
      :active="color" :interactive="bot" @select="color=$event"/>
    <SettingRow :label="t('firstMove')" :options="[t('white')]"/>
    <SettingRow :label="t('time')" :options="[t('unlimited')]"/>
    <SettingRow :label="t('moveMethod')" :options="[t('chessExamples')]"
      :alternate-options="[t('chessClick')]" :alternate="bot"/>
    <SettingRow :label="t('drawLabel')" :options="[t('drawRules')]"/>
  </dl>
  <dl v-else class="settings">
    <SettingRow :label="t('gameMode')" :options="[t('throwInMode'),t('transferMode')]"
      :active="transferChoice" :interactive="bot" @select="transferChoice=$event"/>
    <SettingRow :label="t('deck')" :options="[t('deckSize')]"/>
    <SettingRow :label="t('firstMove')" :options="[t('lowestTrump')]"/>
    <SettingRow :label="t('attackLimit')" :options="[t('attackLimitRule')]"/>
    <SettingRow :label="t('transfer')" :options="[t('fromSecond')]"
      :alternate-options="[t('disabled')]" :alternate="!transferChoice"/>
  </dl>
  <div class="settings-footer">
    <StatusLine chat :class="{'settings-hidden':bot}">{{ t('confirmRules') }}</StatusLine>
    <button class="settings-launch game-button primary" :class="{'settings-hidden':!bot}"
      type="button" :disabled="busy || !bot" @click="play">{{ t('play') }}</button>
    <p v-if="bot && error" class="settings-launch-error" role="alert">{{ t('startFailed') }}</p>
  </div>
</template>
