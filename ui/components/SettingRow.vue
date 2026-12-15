<script setup>
import {t} from '../../localization/index.js';
defineProps({label:String,options:Array,alternateOptions:Array,alternate:Boolean,active:{type:Number,default:0},interactive:Boolean});
defineEmits(['select']);
</script>
<template>
  <div class="setting">
    <dt>{{ label }}</dt>
    <dd>
      <component :is="interactive?'button':'span'" v-for="(value,i) in options" :key="i"
        class="setting-option" :class="{active:i===active}" :type="interactive?'button':undefined"
        :aria-pressed="interactive?i===active:undefined" @click="interactive && $emit('select',i)">
        <span v-if="!interactive && i===active" class="sr-only">{{ t('selected') }} </span>
        <span class="setting-option-text">
          <span class="setting-copy" :class="{'settings-hidden':alternate && alternateOptions?.[i]}" :data-copy="value">
            <span>{{ value }}</span>
          </span>
          <span v-if="alternateOptions?.[i]" class="setting-copy" :class="{'settings-hidden':!alternate}" :data-copy="alternateOptions[i]">
            <span>{{ alternateOptions[i] }}</span>
          </span>
        </span>
      </component>
    </dd>
  </div>
</template>
