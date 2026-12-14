<script setup>
import {computed,useId} from 'vue';
import suits from '../../assets/icons/suits.svg';
import jack from '../../assets/cards/jack.png';
import queen from '../../assets/cards/queen.png';
import king from '../../assets/cards/king.png';
const ink = useId();
const props = defineProps({card:String});
const ranks = {J:'В',Q:'Д',K:'К',A:'Т'};
const faces = {J:jack,Q:queen,K:king};
const names = {C:'треф',D:'бубен',S:'пик',H:'червей'};
const rank = computed(()=>props.card?.slice(0,-1));
const suit = computed(()=>props.card?.at(-1));
const icon = computed(()=>suits+'#'+suit.value);
</script>
<template>
  <span v-if="!card" class="card back" aria-hidden="true"></span>
  <svg v-else class="card" role="img" :aria-label="(ranks[rank] || rank)+' '+names[suit]"
    viewBox="0 0 100 144" :class="{red:suit==='D'||suit==='H'}">
    <defs v-if="faces[rank]">
      <filter :id="ink" color-interpolation-filters="sRGB">
        <feComponentTransfer>
          <feFuncR type="linear" slope=".36" intercept=".64"/>
          <feFuncG type="linear" slope=".91" intercept=".09"/>
          <feFuncB type="linear" slope=".93" intercept=".07"/>
        </feComponentTransfer>
      </filter>
    </defs>
    <text x="7" y="31">{{ ranks[rank] || rank }}</text>
    <use :href="icon" x="9" y="35" width="19" height="20"/>
    <image v-if="faces[rank]" :href="faces[rank]" :filter="suit==='D'||suit==='H' ? 'url(#'+ink+')' : undefined" x="9" y="48" width="88" height="94"/>
    <use v-else :href="icon" x="30" y="57" width="40" height="44"/>
  </svg>
</template>
