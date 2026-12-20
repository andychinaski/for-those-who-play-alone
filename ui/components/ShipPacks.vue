<script setup>
import {t} from '../../localization/index.js';
import {shipPacks,selectedShipPack,selectShipPack} from '../ship-packs.js';
import Ship from './Ship.vue';
defineProps({disabled:Boolean});
</script>

<template>
  <section class="ship-packs" :aria-label="t('shipPacks')">
    <h2>{{ t('shipPacks') }}</h2>
    <div class="ship-pack-list">
      <button v-for="pack in shipPacks" :key="pack" type="button" class="ship-pack"
        :disabled="disabled" :aria-pressed="selectedShipPack===pack" @click="selectShipPack(pack)">
        <Ship :length="4" :pack="pack"/>
        <span>{{ t('shipPack-'+pack) }}</span>
      </button>
    </div>
  </section>
</template>
