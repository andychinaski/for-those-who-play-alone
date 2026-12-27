<script setup>
import {t,navalLabel} from '../../localization/index.js';
import {computed} from 'vue';
import {coordinate} from '../../scripts/games/battleship.js';

const props = defineProps({message:Object,connection:String,history:Array,historyError:Boolean});
const data = computed(()=>props.message.data);
const pageId = crypto.randomUUID();
const wide = matchMedia('(min-width:850px)').matches;
const suits = {C:'♣',D:'♦',H:'♥',S:'♠'};
const cardEvents = ['attack','defend','transfer','throw_in','take','finish','taken','discarded'];
const shotResults = {miss:'shotMiss',hit:'shotHit',sunk:'shotSunk'};
function describe({type,card,target,cell,result,size,uci,reason,check}) {
  if (type==='resign') return t('resigned');
  if (type==='ready') return t('fleetReady');
  if (type==='fire') return navalLabel(coordinate(cell))+' · '+t(shotResults[result],{size});
  if (type==='mark') return cell;
  if (data.value.game==='solitaire' && type==='transfer') return t('solMove');
  if (data.value.game==='minesweeper' && ['open','flag'].includes(type)) {
    const width=data.value.state.width;
    return t(type)+' · '+(Math.floor(cell/width)+1)+', '+(cell%width+1);
  }
  if (['open','flag','draw','undo','restart','autoFinish'].includes(type)) return t(type)+(cell===undefined?'':' · '+(cell+1));
  if (type==='move') return uci+(reason==='mate'?' #':check?' +':'');
  const rank = card?.slice(0,-1);
  return [cardEvents.includes(type) ? t(type) : type,card && (/[JQKA]/.test(rank) ? t('rank'+rank) : rank)+suits[card.at(-1)],
    target && t('target',{target})].filter(Boolean).join(' ');
}
const rows = computed(()=>props.history.map(entry=>({
  version:entry.version,actor:t(entry.actor==='human'?'you':data.value.opponent==='bot'?'bot':'agent'),
  move:entry.events.map(describe).join(' · ')
})));
const diagnostics = computed(()=>[
  [t('positionVersion'), data.value.version],
  [t('appVersion'), props.message.appVersion],
  [t('session'), data.value.sessionId],
  [t('game'), data.value.matchId],
  [t('page'), pageId],
  [t('server'), props.message.bootId],
  [t('connection'), props.message.connectionId]
]);
</script>

<template>
  <div class="last">
    <span>{{ t('lastMove') }}</span>
    <strong v-if="historyError">{{ t('historyUnavailable') }}</strong>
    <strong v-else-if="!data.version">{{ t('noMoves') }}</strong>
    <strong v-else-if="rows[0]?.version===data.version">{{ rows[0].actor }} · {{ rows[0].move }}</strong>
    <strong v-else>{{ t('updating') }}</strong>
  </div>
  <aside class="details">
    <details :open="wide">
      <summary>{{ t('history') }}</summary>
      <p v-if="historyError">{{ t('historyError') }}</p>
      <p v-else-if="!data.version">{{ t('noMoves') }}</p>
      <ol v-if="rows.length" reversed :key="data.matchId" :aria-label="t('recentMoves')">
        <li v-for="row in rows" :key="row.version" :value="row.version">
          <span>{{ row.actor }}</span> {{ row.move }}
        </li>
      </ol>
    </details>
    <details>
      <summary>{{ t('diagnostics') }} <small :class="connection">{{ connection==='online' ? t('connected') : t('disconnected') }}</small></summary>
      <dl>
        <div v-for="[name,value] in diagnostics" :key="name">
          <dt>{{ name }}</dt><dd>{{ value ?? '—' }}</dd>
        </div>
      </dl>
    </details>
  </aside>
</template>
