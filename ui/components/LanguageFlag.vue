<script setup>
defineProps({language:String});
</script>

<template>
  <svg v-if="language==='ru'" viewBox="0 0 30 18" aria-hidden="true">
    <path fill="#fff" d="M0 0h30v18H0z"/>
    <path fill="#1858a6" d="M0 6h30v6H0z"/>
    <path fill="#d33" d="M0 12h30v6H0z"/>
  </svg>
  <svg v-else-if="language==='en'" viewBox="0 0 30 18" aria-hidden="true">
    <path fill="#214276" d="M0 0h30v18H0z"/>
    <path stroke="#fff" stroke-width="4" d="m0 0 30 18M30 0 0 18"/>
    <path stroke="#c52d3a" stroke-width="1.5" d="m0 0 30 18M30 0 0 18"/>
    <path stroke="#fff" stroke-width="6" d="M0 9h30M15 0v18"/>
    <path stroke="#c52d3a" stroke-width="3.5" d="M0 9h30M15 0v18"/>
  </svg>
</template>
