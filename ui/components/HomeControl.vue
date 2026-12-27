<script setup>
import {ref,useId} from 'vue';
import {t} from '../../localization/index.js';
import {postGame} from '../requests.js';

const props = defineProps({session:Object,back:Boolean});
const dialog = ref(null), pending = ref(false), error = ref(false);
const titleId = useId(), descriptionId = useId();
let target;

function open() {
  const {sessionId,matchId} = props.session;
  target = {sessionId,matchId,requestId:crypto.randomUUID()};
  error.value = false;
  dialog.value.showModal();
}

async function goHome() {
  if (pending.value) return;
  pending.value = true;
  error.value = false;
  try {
    const {sessionId,matchId,requestId} = target;
    if (props.session.matchId!==matchId || props.session.result.status==='active')
      await postGame('/'+sessionId+'/resign',{matchId,requestId});
    location.assign('/');
  } catch {
    error.value = true;
    pending.value = false;
  }
}
</script>

<template>
  <component v-if="back || session" :is="back?'a':'button'" class="home-trigger"
    :href="back?'/':undefined" :type="back?undefined:'button'" :aria-label="t('menuBack')"
    :title="t('menuBack')" :aria-haspopup="session&&!back?'dialog':undefined" @click="!back && open()">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="m3 10 9-7 9 7M5 9v11h5v-6h4v6h5V9"/>
    </svg>
  </component>
  <dialog v-if="session && !back" ref="dialog" class="home-dialog" :aria-labelledby="titleId"
    :aria-describedby="descriptionId" @cancel="pending && $event.preventDefault()">
    <h2 :id="titleId">{{ t('menuConfirmTitle') }}</h2>
    <p :id="descriptionId">{{ t('menuConfirmWarning') }}</p>
    <div class="home-dialog-actions">
      <button type="button" class="game-button primary" autofocus :disabled="pending"
        @click="dialog.close()">{{ t('stayInGame') }}</button>
      <button type="button" class="game-button" :disabled="pending" @click="goHome">{{ t('goToMenu') }}</button>
    </div>
    <p v-if="error" class="game-error" role="alert">{{ t('menuExitFailed') }}</p>
  </dialog>
</template>
