<script setup>
import {t,navalLabel} from '../../localization/index.js';
import {computed,ref} from 'vue';
import Statistics from '../components/Statistics.vue';
import {cells,coordinate,line,canPlace,randomFleet,fleetSizes} from '../../scripts/games/battleship.js';

const props = defineProps({data:Object,online:Boolean,interactive:Boolean});
const emit = defineEmits(['action']);
const state = computed(()=>props.data.state);
const targets = computed(()=>new Map(props.interactive ? props.data.legal
  .filter(move=>move.type==='fire').map(move=>[coordinate(move.cell),move]) : []));
const placing = computed(()=>state.value.phase==='placement');
const ships = ref([]), vertical = ref(false), busy = ref(false), warning = ref(''), hover = ref(null);
const sizes = [4,3,2,1], size = ref(4);
const left = n=>fleetSizes.filter(x=>x===n).length-ships.value.filter(x=>x.length===n).length;
const preview = computed(()=>line(hover.value,size.value,vertical.value));
const valid = computed(()=>canPlace(ships.value,preview.value));
function arrange(next) {
  ships.value = next;
  size.value = sizes.find(left);
  warning.value = '';
}
function select(i) {
  const found = ships.value.find(ship=>ship.includes(i));
  if (found) return arrange(ships.value.filter(ship=>ship!==found));
  const ship = line(i,size.value,vertical.value);
  if (!canPlace(ships.value,ship)) {
    warning.value = 'fleetInvalid';
    return;
  }
  arrange([...ships.value,ship]);
}
// The public snapshot identifies the accepted draft, never its contents.
const storageKey = id=>'play-alone:fleet:'+id;
const own = computed(()=>{
  if (placing.value) return ships.value.flat();
  try { return JSON.parse(localStorage.getItem(storageKey(state.value.placementId)))?.flat() || []; }
  catch { return []; }
});
async function confirm() {
  const {matchId,sessionId,version} = props.data;
  const requestId = crypto.randomUUID();
  busy.value = true;
  try {
    localStorage.setItem(storageKey(requestId),JSON.stringify(ships.value));
    const res = await fetch('/api/v1/sessions/'+sessionId+'/actions',{
      method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(6000),
      body:JSON.stringify({matchId,expectedVersion:version,requestId,action:{type:'place',ships:ships.value}})
    });
    if (!res.ok) {
      localStorage.removeItem(storageKey(requestId));
      warning.value = 'fleetFailed';
    }
  } catch { warning.value = 'storageError'; }
  finally { busy.value = false; }
}
function hull(i) {
  const has = n=>own.value.includes(n);
  if (!has(i)) return {};
  return {vessel:true,west:i%10>0&&has(i-1),east:i%10<9&&has(i+1),north:has(i-10),south:has(i+10)};
}
const fields = computed(()=>(placing.value?['model']:['model','human']).map(actor=>{
  const shots = state.value.shots.filter(x=>x.actor===actor);
  const sunk = new Set(shots.flatMap(x=>x.sunk||[]));
  const checked = new Set(state.value.checked?.[actor]);
  return {actor,title:actor==='model'?t('yourFleet'):t('enemyGrid'),
    count:10-shots.filter(x=>x.result==='sunk').length,
    marks:cells.map(i=>sunk.has(i)?'sunk':checked.has(i)?'checked':shots.find(x=>x.cell===i)?.result)};
}));
</script>
<template>
  <div class="naval" :class="{placing}">
    <Statistics v-if="!placing" :stats="data.stats" :bot="data.opponent==='bot'"/>
    <section v-for="field in fields" :key="field.actor" class="ocean">
      <h2>{{ field.title }} <small v-if="!placing">· {{ field.count }}/10</small></h2>
      <div class="sea-grid" @mouseleave="hover=null">
        <span/><span v-for="c in t('navalColumns')" :key="c">{{ c }}</span>
        <template v-for="i in cells" :key="i">
          <span v-if="i%10===0">{{ i/10+1 }}</span>
          <button v-if="placing" :aria-label="navalLabel(i)" :disabled="busy" @mouseenter="hover=i" @click="select(i)"
            :class="{...hull(i),preview:preview.includes(i)&&valid}"/>
          <button v-else-if="field.actor==='human' && targets.has(i)" type="button" class="water fire-cell"
            :aria-label="navalLabel(i)" @click="emit('action',targets.get(i))"></button>
          <span v-else class="water" :class="[field.marks[i],field.actor==='model'&&hull(i)]">
            {{ !field.marks[i]?'':field.marks[i]==='checked'?'·':field.marks[i]==='miss'?'•':'×' }}
          </span>
        </template>
      </div>
    </section>
    <section v-if="placing" class="dock">
      <h2>{{ t('placement') }} · {{ ships.length }}/10</h2>
      <p>{{ t('placementHint') }}</p>
      <div class="lengths"><button v-for="n in sizes" :key="n" :disabled="busy||!left(n)" :class="{chosen:size===n}" @click="size=n">
        {{ '▪'.repeat(n) }} × {{ left(n) }}
      </button></div>
      <button :disabled="busy" @click="vertical=!vertical">{{ t('rotate') }} · {{ vertical?t('down'):t('right') }}</button>
      <button :disabled="busy" @click="arrange(randomFleet())">{{ t('randomFleet') }}</button>
      <button :disabled="busy" @click="arrange([])">{{ t('clear') }}</button>
      <button class="chosen" :disabled="busy||!online||ships.length!==10" @click="confirm">{{ t('confirmFleet') }}</button>
      <p role="alert" v-if="warning">{{ t(warning) }}</p>
    </section>
  </div>
  <p v-if="!placing&&!own.length">{{ t('fleetLocal') }}</p>
  <p v-if="!placing" class="legend">• {{ t('miss') }}　<small>· {{ t('checkedWater') }}</small>　<span>× {{ t('hit') }}</span>　<b>× {{ t('sunk') }}</b></p>
</template>
