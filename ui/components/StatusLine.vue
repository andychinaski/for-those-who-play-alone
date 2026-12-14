<script setup>
defineProps({chat:Boolean});
</script>
<template>
  <p class="status" role="status"><img v-if="chat" src="../../assets/icons/chat.svg" alt=""><span><slot/></span></p>
</template>
