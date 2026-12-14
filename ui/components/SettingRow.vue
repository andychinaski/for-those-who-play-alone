<script setup>
defineProps({label:String,options:Array,active:{type:Number,default:0}});
</script>
<template>
  <div class="setting">
    <dt>{{ label }}</dt>
    <dd><span v-for="(value,i) in options" :key="value" :class="{active:i===active}">
      <span v-if="i===active" class="sr-only">Выбрано — </span>{{ value }}
    </span></dd>
  </div>
</template>
