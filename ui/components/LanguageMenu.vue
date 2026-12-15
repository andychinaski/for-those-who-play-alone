<script setup>
import {onMounted,onUnmounted,ref} from 'vue';
import {languages,locale,setLocale,t} from '../../localization/index.js';
import {playEffect} from '../audio.js';
import LanguageFlag from './LanguageFlag.vue';

const control = ref(null);
const trigger = ref(null);
const open = ref(false);

function dismissOutside(event) {
  if (!control.value?.contains(event.target)) open.value = false;
}

function dismissOnBlur(event) {
  if (!control.value?.contains(event.relatedTarget)) open.value = false;
}

function closeAndFocus() {
  open.value = false;
  trigger.value.focus();
}

function choose(language) {
  if (language!==locale.value) playEffect('ui');
  setLocale(language);
  closeAndFocus();
}

onMounted(()=>document.addEventListener('pointerdown',dismissOutside));
onUnmounted(()=>document.removeEventListener('pointerdown',dismissOutside));
</script>

<template>
  <div ref="control" class="locale" @focusout="dismissOnBlur"
    @keydown.esc="open && closeAndFocus()">
    <button ref="trigger" class="locale-trigger" type="button" :aria-expanded="open" @click="open=!open">
      <span class="sr-only">{{ t('language') }} </span>
      <LanguageFlag :language="locale"/>
      <span :lang="locale">{{ t(locale+'Name') }}</span>
      <span class="locale-chevron" aria-hidden="true"></span>
    </button>
    <ul v-if="open" class="locale-options">
      <li v-for="language in languages" :key="language">
        <button type="button" :lang="language" :aria-pressed="language===locale" @click="choose(language)">
          <LanguageFlag :language="language"/>
          {{ t(language+'Name') }}
          <span v-if="language===locale" class="locale-check" aria-hidden="true">✓</span>
        </button>
      </li>
    </ul>
  </div>
</template>
