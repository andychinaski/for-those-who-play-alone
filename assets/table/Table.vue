<script setup>
import { computed,ref,watch } from 'vue';
import { useLive,api,sessionId } from './live.js';
import Durak from './Durak.vue';
import { describe as describeCard } from './cards.js';

const games = {durak:['Дурак',Durak,describeCard]};
const labels = {human:'Вы',model:'ChatGPT'};
const statuses = {online:'Подключено',offline:'Нет связи · данные устарели',loading:'Подключение…',locked:'Нет доступа',missing:'Сессия не найдена'};
const media = matchMedia('(min-width:850px)');
const wide = ref(media.matches);
media.onchange = event => { wide.value = event.matches; };
const pageId = crypto.randomUUID();
const {message,connection,history,connect} = useLive();
const data = computed(()=>message.value?.data);
const game = computed(()=>games[data.value?.game]);
const selected = ref(null),busy = ref(false),error = ref(''),code = ref('');
const ready = computed(()=>connection.value === 'online' && !busy.value);
const finished = computed(()=>data.value.result?.status === 'finished');
const title = computed(()=> {
  if (finished.value) return data.value.result.winner ? (data.value.result.winner === 'human' ? 'Вы победили' : 'Победил ChatGPT') : 'Ничья';
  return data.value.state.turn === 'human' ? 'Ваш ход' : 'Ход ChatGPT';
});
watch(data,()=>{ selected.value=null; error.value=''; document.title=game.value?.[0] ?? 'Игровой стол'; });
function describe(action) {
  return action.type === 'rematch' ? 'Реванш' : game.value[2](action);
}
async function unlock() {
  if (busy.value) return;
  busy.value=true;
  try {
    await api('/access',{code:code.value.trim()});
    error.value='';
    code.value='';
    await connect();
  } catch { error.value='Не удалось открыть стол. Проверьте код и соединение.'; }
  finally { busy.value=false; }
}
async function send() {
  if (!ready.value || !selected.value) return;
  const {matchId,version} = data.value;
  const body = {matchId,expectedVersion:version,requestId:crypto.randomUUID()};
  if (selected.value.type !== 'rematch') body.action = selected.value;
  busy.value=true;
  error.value='';
  try {
    await api(body.action ? '/actions' : '/rematch',body);
    selected.value=null;
  } catch (err) {
    if (data.value.matchId === matchId) error.value=err.status ? err.message : 'Ответ не получен. Проверьте версию перед повтором.';
  } finally { busy.value=false; }
}
</script>

<template>
  <header>
    <div class="brand"><span aria-hidden="true">♠</span> Один на один</div>
    <span id="status" role="status" :class="connection">{{ statuses[connection] }}</span>
  </header>
  <form v-if="connection==='locked'" @submit.prevent="unlock" class="unlock">
    <h1>Открыть свой стол</h1>
    <label>Код участника
      <input type="password" v-model="code" autocomplete="off" required>
    </label>
    <p>Скопируйте содержимое файла <code>{{ sessionId }}.key</code> из каталога данных. Не отправляйте его в чат.</p>
    <button :disabled="busy">Открыть</button>
    <p role="alert">{{ error }}</p>
  </form>
  <div v-if="data && game" class="layout">
    <section>
      <div class="row">
        <h1>{{ game[0] }}</h1>
      </div>
      <div class="felt">
        <div class="row">
          <strong aria-live="polite">{{ title }}</strong>
          <small>Вы · ChatGPT</small>
        </div>
        <component :is="game[1]" :state="data.state" :legal="data.legal" :selected="selected"
          :disabled="!ready" :key="data.matchId" @select="selected=$event"/>
        <div class="controls">
          <p v-if="data.chat && data.legal.length">Можно назвать публичный ход в чате.</p>
          <div class="buttons" v-if="!selected">
            <button v-for="action in data.legal.filter(a=>Object.keys(a).length===1)" :key="action.type"
              :disabled="!ready" @click="selected=action">{{ describe(action) }}</button>
            <button v-if="finished" :disabled="!ready" @click="selected={type:'rematch'}">Реванш</button>
          </div>
          <div class="buttons" v-else>
            <button :disabled="!ready" @click="send">{{ busy ? 'Отправка…' : 'Подтвердить · '+describe(selected) }}</button>
            <button class="secondary" :disabled="busy" @click="selected=null">Отмена</button>
          </div>
          <p v-if="error" role="alert">{{ error }}</p>
        </div>
      </div>
      <p class="last">Последний ход · {{ history.at(-1)?.events.map(describe).join(', ') || 'Ходов пока нет' }}</p>
    </section>
    <aside class="details">
      <details :open="wide" class="history">
        <summary>История ходов</summary>
        <p v-if="!history.length">Ходов пока нет</p>
        <ol reversed><li v-for="entry in history.slice().reverse()" :key="entry.version" :value="entry.version">
          {{ labels[entry.actor] }} · {{ entry.events.map(describe).join(', ') }}
        </li></ol>
      </details>
      <details>
        <summary>Диагностика</summary>
        <dl>
          <dt>Версия</dt><dd id="version">{{ data.version }}</dd>
          <dt>Версия приложения</dt><dd>{{ message.appVersion }}</dd>
          <dt>Сессия</dt><dd id="sessionId">{{ sessionId }}</dd>
          <dt>Партия</dt><dd id="matchId">{{ data.matchId }}</dd>
          <dt>Страница</dt><dd id="pageId">{{ pageId }}</dd>
          <dt>Сервер</dt><dd id="bootId">{{ message.bootId }}</dd>
          <dt>Соединение</dt><dd id="connectionId">{{ message.connectionId }}</dd>
        </dl>
      </details>
    </aside>
  </div>
</template>
