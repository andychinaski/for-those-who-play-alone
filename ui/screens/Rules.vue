<script setup>
import {t} from '../../localization/index.js';
import {computed,ref,onMounted} from 'vue';
import SettingRow from '../components/SettingRow.vue';
import Card from '../components/Card.vue';
import StatusLine from '../components/StatusLine.vue';
import {postGame} from '../requests.js';
const props = defineProps({transfer:Boolean,game:String});
const params = new URLSearchParams(location.search);
const selected = (key,values)=>Math.max(0,values.indexOf(params.get(key)));
const firstChoices = ['human','model','random'], colorChoices = ['white','black','random'];
const opponent = ref(params.get('opponent')==='bot'?1:0), first = ref(selected('first',firstChoices)), color = ref(selected('color',colorChoices));
const repeat = ref(Number(params.get('repeat')==='false')), transferChoice = ref(Number(props.transfer));
const sign=ref(selected('sign',['X','O','random'])), difficulty=ref(params.has('difficulty')?selected('difficulty',['easy','normal','perfect']):1);
const solo=computed(()=>['minesweeper','solitaire'].includes(props.game));
const compact=computed(()=>['solitaire','minesweeper','ticTacToe','chess'].includes(props.game));
const level=ref(selected('level',['beginner','intermediate','expert'])), safe=ref(Number(params.get('safe')==='false'));
const draw=ref(selected('draw',['1','3'])), passes=ref(selected('passes',['0','1','3'])), undo=ref(Number(params.get('undo')==='false'));
const emptyColumns=ref(Number(params.get('emptyColumns')==='true'));
const bot = computed(()=>solo.value||opponent.value===1);
const busy = ref(false), error = ref(false);
let lastStart;
const saved=ref([]);
const newGame=computed(()=>['ticTacToe','minesweeper','solitaire'].includes(props.game));
const resumable=computed(()=>saved.value.filter(s=>s.opponent===(solo.value?'solo':bot.value?'bot':'agent')));
onMounted(async()=>{
  if(!newGame.value)return;
  try{
    const response=await fetch('/api/v1/sessions');
    const list=(await response.json()).data.filter(s=>s.game===props.game);
    const states=await Promise.all(list.map(async s=>(await (await fetch('/api/v1/sessions/'+s.sessionId)).json()).data));
    saved.value=states.filter(s=>s?.result.status==='active').reverse();
  }catch{}
});

async function play() {
  if(resumable.value.length&&!window.confirm(t('replaceGame')))return;
  busy.value = true;
  error.value = false;
  const settings = props.game==='solitaire' ? {draw:[1,3][draw.value],passes:[0,1,3][passes.value],undo:undo.value===0,emptyColumns:emptyColumns.value===1} : props.game==='minesweeper' ? {level:['beginner','intermediate','expert'][level.value],safe:safe.value===0} : props.game==='battleship' ? {first:firstChoices[first.value],repeat:repeat.value===0} :
    props.game==='ticTacToe' ? {sign:['X','O','random'][sign.value],difficulty:['easy','normal','perfect'][difficulty.value]} : props.game==='chess' ? {color:colorChoices[color.value]} : {transfer:Boolean(transferChoice.value)};
  const key = JSON.stringify(settings);
  if (lastStart?.key!==key) lastStart = {key,requestId:crypto.randomUUID()};
  try {
    const data = await postGame('',{game:props.game,opponent:solo.value?'solo':'bot',settings,requestId:lastStart.requestId});
    location.assign(data.viewUrl);
  } catch {
    error.value = true;
    busy.value = false;
  }
}
</script>
<template>
  <h1>{{ t(game==='solitaire'?'solSettings':'rules') }}</h1>
  <div v-if="resumable.length" class="new-game-info"><a v-for="(s,i) in resumable" :key="s.sessionId" :href="s.viewUrl" class="game-button">{{ t('continueGame') }}{{ resumable.length>1?' '+(i+1):'' }}</a></div>
  <dl v-if="!solo&&!compact" class="settings">
    <SettingRow :label="t('opponent')" :options="[t('agent'),t('bot')]" :active="opponent"
      interactive @select="opponent=$event"/>
  </dl>
  <div v-if="game==='solitaire'" class="game-setup-panel">
    <dl class="settings game-settings-panel">
      <SettingRow :label="t('drawCards')" :options="[t('oneCard'),t('threeCards')]" :active="draw" interactive @select="draw=$event"/>
      <SettingRow :label="t('passes')" :options="[t('unlimited'),'1','3']" :active="passes" interactive @select="passes=$event"/>
      <SettingRow :label="t('undoSetting')" :options="[t('allowed'),t('undoDisabled')]" :active="undo" interactive @select="undo=$event"/>
      <SettingRow :label="t('emptyColumns')" :options="[t('kingsOnly'),t('anyCard')]" :active="emptyColumns" interactive @select="emptyColumns=$event"/>
    </dl>
    <aside class="game-guide-panel">
      <div aria-hidden="true" class="solitaire-guide-cards"><Card card="AS" compact/><Card card="AH" compact/><Card card="AC" compact/></div>
      <h2>{{ t('solitaire') }}</h2>
      <p class="solitaire-deck-label">{{ t('deck') }} · 52</p>
      <p>{{ t('solInstructions') }}</p>
      <small>{{ t('solControls') }}</small>
    </aside>
  </div>
  <div v-else-if="compact" class="game-setup-panel">
    <dl class="settings game-settings-panel">
      <SettingRow v-if="!solo" :label="t('opponent')" :options="[t('agent'),t('bot')]" :active="opponent" interactive @select="opponent=$event"/>
      <template v-if="game==='minesweeper'">
        <SettingRow :label="t('difficulty')" :options="[t('beginner'),t('intermediate'),t('expert')]" :active="level" interactive @select="level=$event"/>
        <SettingRow :label="t('firstMove')" :options="[t('safeArea'),t('safeCell')]" :active="safe" interactive @select="safe=$event"/>
      </template>
      <template v-else-if="game==='ticTacToe'">
        <SettingRow :label="t('yourSign')" :options="bot?['X','O',t('randomChoice')]:[['X','O',t('randomChoice')][sign]]" :active="bot?sign:0" :interactive="bot" @select="sign=$event"/>
        <SettingRow v-if="bot" :label="t('difficulty')" :options="[t('easy'),t('normal'),t('perfect')]" :active="difficulty" interactive @select="difficulty=$event"/>
      </template>
      <SettingRow v-else :label="t('yourColor')" :options="bot?[t('white'),t('black'),t('randomChoice')]:[t(colorChoices[color]==='random'?'randomChoice':colorChoices[color])]" :active="bot?color:0" :interactive="bot" @select="color=$event"/>
    </dl>
    <aside class="game-guide-panel">
      <span class="game-guide-symbol" aria-hidden="true">{{ game==='chess'?'♞':game==='minesweeper'?'✹':'× · ○' }}</span>
      <h2>{{ t(game) }}</h2>
      <template v-if="game==='minesweeper'">
        <p>{{ t('mineInstructions') }}</p>
        <dl class="game-guide-facts">
          <div><dt>{{ t('grid') }}</dt><dd>{{ ['9 × 9','16 × 16','30 × 16'][level] }}</dd></div>
          <div><dt>{{ t('mineTotal') }}</dt><dd>{{ [10,40,99][level] }}</dd></div>
          <div><dt>{{ t('safeLeft') }}</dt><dd>{{ [71,216,381][level] }}</dd></div>
        </dl>
        <small>{{ t('mineControls') }}</small>
      </template>
      <template v-else-if="game==='ticTacToe'">
        <p>{{ t('ticInstructions') }}</p>
        <dl class="game-guide-facts">
          <div><dt>{{ t('grid') }}</dt><dd>3 × 3</dd></div>
          <div><dt>{{ t('firstMove') }}</dt><dd>{{ sign===0?t('you')+' · X':sign===1?t(bot?'bot':'agent')+' · X':'X' }}</dd></div>
        </dl>
      </template>
      <template v-else>
        <dl class="game-guide-facts">
          <div><dt>{{ t('firstMove') }}</dt><dd>{{ t('white') }}</dd></div>
          <div><dt>{{ t('time') }}</dt><dd>{{ t('unlimited') }}</dd></div>
        </dl>
        <p>{{ t(bot?'chessClick':'chessExamples') }}</p>
        <small>{{ t('drawLabel') }}: {{ t('drawRules') }}</small>
      </template>
    </aside>
  </div>
  <dl v-else-if="game==='battleship'" class="settings">
    <SettingRow :label="t('firstMove')" :options="[t('you'),t('agent'),t('randomChoice')]"
      :alternate-options="[null,t('bot')]" :alternate="bot"
      :active="first" :interactive="bot" @select="first=$event"/>
    <SettingRow :label="t('onHit')" :options="[t('extraShot'),t('alternate')]"
      :active="repeat" :interactive="bot" @select="repeat=$event"/>
    <SettingRow :label="t('grid')" :options="[t('gridSize')]"/>
    <SettingRow :label="t('fleet')" :options="[t('fleetSize')]"/>
    <SettingRow :label="t('placement')" :options="[t('placementRules')]"/>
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
