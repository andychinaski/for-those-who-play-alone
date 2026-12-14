<script setup>
defineProps({stats:Object});
</script>
<template>
  <section class="statistics">
    <div>Партия №{{ stats.number }}</div>
    <dl><dt>Счёт</dt><dd>Ты <b>{{ stats.human }}</b></dd><dd>ИИ-агент <b>{{ stats.model }}</b></dd></dl>
  </section>
</template>
