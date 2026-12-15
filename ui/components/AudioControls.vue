<script setup>
import {audioSettings,setAudioLevel,toggleAudio,unlockAudio} from '../audio.js';
import {t} from '../../localization/index.js';

const channels = ['music','sound'];
const muted = channel=>!audioSettings[channel].enabled || audioSettings[channel].level===0;

function toggle(channel,event) {
  event.currentTarget.focus();
  unlockAudio();
  toggleAudio(channel);
}
</script>

<template>
  <div class="audio-controls">
    <div v-for="channel in channels" :key="channel" class="audio-setting">
      <button class="audio-button" type="button" :aria-label="t(channel)"
        :aria-pressed="!muted(channel)" @click="toggle(channel,$event)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
          stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path v-if="channel==='music'" d="M9 17V6l12-2v11M9 17c0 1.4-1.6 2.5-3.5 2.5S2 18.9 2 17.5 3.6 15 5.5 15 9 15.6 9 17Zm12-2c0 1.4-1.6 2.5-3.5 2.5S14 16.9 14 15.5 15.6 13 17.5 13s3.5.6 3.5 2Z"/>
          <path v-else d="M3 9h4l5-4v14l-5-4H3zM15 9a4 4 0 0 1 0 6m2.5-8a7 7 0 0 1 0 10"/>
          <path v-if="muted(channel)" class="audio-slash" d="M3 21 21 3"/>
        </svg>
      </button>
      <label class="volume-panel">
        <span>{{ t(channel) }}</span>
        <span class="volume-value">{{ muted(channel)?0:audioSettings[channel].level }}%</span>
        <input type="range" min="0" max="100" step="1" :aria-label="t(channel+'Volume')"
          :value="muted(channel)?0:audioSettings[channel].level"
          :style="{'--volume':(muted(channel)?0:audioSettings[channel].level)+'%'}"
          @input="setAudioLevel(channel,$event.target.valueAsNumber)">
      </label>
    </div>
  </div>
</template>
