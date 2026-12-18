<script setup>
import ship1 from '../../assets/ships/ship-1.png';
import ship2 from '../../assets/ships/ship-2.png';
import ship3 from '../../assets/ships/ship-3.png';
import ship4 from '../../assets/ships/ship-4.png';
const props = defineProps({length:Number,vertical:Boolean});
const width = () => props.length*100;
const sprites = [null,ship1,ship2,ship3,ship4];
</script>
<template>
  <svg class="ship" aria-hidden="true" :viewBox="vertical?`0 0 100 ${width()}`:`0 0 ${width()} 100`">
    <g :transform="vertical?`translate(0 ${width()}) rotate(-90)`:undefined">
      <image :href="sprites[length]" x="4" y="7" :width="width()-8" height="86"/>
    </g>
  </svg>
</template>
