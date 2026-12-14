<script setup>
defineProps({game:String,subtitle:String});
</script>
<template>
  <header class="mast">
    <strong class="brand">Play Alone</strong>
    <span v-if="game" class="game-name"><img src="../../assets/icons/spade.svg" alt="">{{ game }}</span>
    <span v-if="subtitle" class="subtitle">{{ subtitle }}</span>
    <span class="locale" lang="ru"><i></i>Русский</span>
  </header>
</template>
