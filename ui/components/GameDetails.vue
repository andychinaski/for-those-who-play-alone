<script setup>
import {computed} from 'vue';

const props = defineProps({message:Object,connection:String,history:Array,historyError:Boolean});
const data = computed(()=>props.message.data);
const pageId = crypto.randomUUID();
const wide = matchMedia('(min-width:850px)').matches;
const labels = {human:'Ты',model:'ИИ-агент'};
const suits = {C:'♣',D:'♦',H:'♥',S:'♠'};
const ranks = {J:'В',Q:'Д',K:'К',A:'Т'};
const verbs = {attack:'Заход',defend:'Защита',transfer:'Перевод',throw_in:'Подкидывание',
  take:'Беру',finish:'Пас',taken:'Карты взяты',discarded:'Отбой'};
function describe({type,card,target,cell,result,size,uci,reason,check}) {
  if (type==='ready') return 'Флот готов';
  if (type==='fire') return cell+' · '+({miss:'мимо',hit:'попадание',sunk:'потоплен ('+size+')'}[result]);
  if (type==='move') return uci+(reason==='mate'?' #':check?' +':'');
  const rank = card?.slice(0,-1);
  return [verbs[type] ?? type,card && (ranks[rank] ?? rank)+suits[card.at(-1)],
    target && 'на №'+target].filter(Boolean).join(' ');
}
const rows = computed(()=>props.history.map(entry=>({
  version:entry.version,actor:labels[entry.actor],
  move:entry.events.map(describe).join(' · ')
})));
const diagnostics = computed(()=>[
  ['Версия позиции', data.value.version],
  ['Версия приложения', props.message.appVersion],
  ['Сессия', data.value.sessionId],
  ['Партия', data.value.matchId],
  ['Страница', pageId],
  ['Сервер', props.message.bootId],
  ['Соединение', props.message.connectionId]
]);
</script>

<template>
  <div class="last">
    <span>Последний ход</span>
    <strong v-if="historyError">История недоступна</strong>
    <strong v-else-if="!data.version">Ходов пока нет</strong>
    <strong v-else-if="rows[0]?.version===data.version">{{ rows[0].actor }} · {{ rows[0].move }}</strong>
    <strong v-else>Обновление…</strong>
  </div>
  <aside class="details">
    <details :open="wide">
      <summary>История ходов</summary>
      <p v-if="historyError">Не удалось обновить историю.</p>
      <p v-else-if="!data.version">Ходов пока нет</p>
      <ol v-if="rows.length" reversed :key="data.matchId" aria-label="Последние 100 ходов">
        <li v-for="row in rows" :key="row.version" :value="row.version">
          <span>{{ row.actor }}</span> {{ row.move }}
        </li>
      </ol>
    </details>
    <details>
      <summary>Диагностика <small :class="connection">{{ connection==='online' ? 'Подключено' : 'Нет связи' }}</small></summary>
      <dl>
        <div v-for="[name,value] in diagnostics" :key="name">
          <dt>{{ name }}</dt><dd>{{ value ?? '—' }}</dd>
        </div>
      </dl>
    </details>
  </aside>
</template>
