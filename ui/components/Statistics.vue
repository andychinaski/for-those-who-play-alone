<script setup>
import {t} from '../../localization/index.js';
defineProps({stats:Object,bot:Boolean});
</script>
<template>
  <section class="statistics">
    <div>{{ t('gameNumber',{number:stats.number}) }}</div>
    <dl><dt>{{ t('score') }}</dt><dd>{{ t('you') }} <b>{{ stats.human }}</b></dd><dd>{{ t(bot?'bot':'agent') }} <b>{{ stats.model }}</b></dd></dl>
  </section>
</template>
