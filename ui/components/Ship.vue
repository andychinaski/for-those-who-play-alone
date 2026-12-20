<script setup>
import {selectedShipPack} from '../ship-packs.js';

const props = defineProps({length:Number,vertical:Boolean,pack:String});
const width = () => props.length*100;
const sprites = import.meta.glob('../../assets/ships/**/*.png',{eager:true,import:'default',query:'?url'});
function sprite() {
  const pack = props.pack ?? selectedShipPack.value;
  const folder = pack==='standard'?'':pack+'/';
  return sprites['../../assets/ships/'+folder+'ship-'+props.length+'.png'];
}
</script>

<template>
  <svg class="ship" aria-hidden="true" :viewBox="vertical?`0 0 100 ${width()}`:`0 0 ${width()} 100`">
    <g :transform="vertical?`translate(0 ${width()}) rotate(-90)`:undefined">
      <image :href="sprite()" x="4" y="7" :width="width()-8" height="86"/>
    </g>
  </svg>
</template>
