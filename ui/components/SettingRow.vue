<script setup>
import {t} from '../../localization/index.js';
defineProps({label:String,options:Array,active:{type:Number,default:0},interactive:Boolean});
defineEmits(['select']);
</script>
<template>
  <div class="setting">
    <dt>{{ label }}</dt>
    <dd>
      <template v-for="(value,i) in options" :key="i">
        <button v-if="interactive" type="button" :class="{active:i===active}"
          :aria-pressed="i===active" @click="$emit('select',i)">{{ value }}</button>
        <span v-else :class="{active:i===active}">
          <span v-if="i===active" class="sr-only">{{ t('selected') }} </span>{{ value }}
        </span>
      </template>
    </dd>
  </div>
</template>
