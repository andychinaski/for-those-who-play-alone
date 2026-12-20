<script setup>
import {t,navalLabel} from '../../localization/index.js';
import {computed,ref} from 'vue';
import Statistics from '../components/Statistics.vue';
import Ship from '../components/Ship.vue';
import ShipPacks from '../components/ShipPacks.vue';
import {shipPacks,selectedShipPack} from '../ship-packs.js';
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
const packKey = id=>'play-alone:fleet-pack:'+id;
const fleetPack = computed(()=>{
  if (placing.value) return selectedShipPack.value;
  try {
    const saved = localStorage.getItem(packKey(state.value.placementId));
    if (shipPacks.includes(saved)) return saved;
  } catch {}
  return selectedShipPack.value;
});
const own = computed(()=>{
  if (placing.value) return ships.value;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(state.value.placementId)));
    return Array.isArray(saved)?saved:[];
  }
  catch { return []; }
});
async function confirm() {
  const {matchId,sessionId,version} = props.data;
  const requestId = crypto.randomUUID();
  busy.value = true;
  try {
    localStorage.setItem(storageKey(requestId),JSON.stringify(ships.value));
    localStorage.setItem(packKey(requestId),selectedShipPack.value);
    const res = await fetch('/api/v1/sessions/'+sessionId+'/actions',{
      method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(6000),
      body:JSON.stringify({matchId,expectedVersion:version,requestId,action:{type:'place',ships:ships.value}})
    });
    if (!res.ok) {
      localStorage.removeItem(storageKey(requestId));
      localStorage.removeItem(packKey(requestId));
      warning.value = 'fleetFailed';
    }
  } catch { warning.value = 'storageError'; }
  finally { busy.value = false; }
}
const upright = ship=>ship.length>1&&Math.max(...ship)-Math.min(...ship)>9;
function hullArea(ship) {
  const start = Math.min(...ship);
  const [rows,cols] = upright(ship)?[ship.length,1]:[1,ship.length];
  return `${Math.floor(start/10)+2} / ${start%10+2} / span ${rows} / span ${cols}`;
}
const fields = computed(()=>(placing.value?['model']:['model','human']).map(actor=>{
  const shots = state.value.shots.filter(x=>x.actor===actor);
  const wrecks = shots.filter(x=>x.sunk).map(x=>x.sunk);
  const sunk = new Set(wrecks.flat());
  const checked = new Set(state.value.checked?.[actor]);
  return {actor,title:actor==='model'?t('yourFleet'):t('enemyGrid'),
    ships:actor==='model'&&own.value.length?own.value:wrecks,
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
          <button v-if="placing" :aria-label="navalLabel(i)" :disabled="busy" @mouseenter="hover=i" @click="select(i)"/>
          <button v-else-if="field.actor==='human' && targets.has(i)" type="button" class="water fire-cell"
            :aria-label="navalLabel(i)" @click="emit('action',targets.get(i))"></button>
          <span v-else class="water" :class="field.marks[i]">
            <span v-if="field.marks[i]" class="shot-mark">{{ field.marks[i]==='checked'?'·':field.marks[i]==='miss'?'•':'×' }}</span>
          </span>
        </template>
        <Ship v-for="ship in field.ships" :key="Math.min(...ship)" class="vessel" :length="ship.length" :pack="fleetPack"
          :class="{wreck:field.marks[ship[0]]==='sunk'}" :vertical="upright(ship)" :style="{gridArea:hullArea(ship)}"/>
        <Ship v-if="placing&&valid" class="vessel preview" :length="preview.length"
          :vertical="upright(preview)" :style="{gridArea:hullArea(preview)}"/>
      </div>
    </section>
    <section v-if="placing" class="dock">
      <h2>{{ t('placement') }} · {{ ships.length }}/10</h2>
      <p>{{ t('placementHint') }}</p>
      <div class="lengths"><button v-for="n in sizes" :key="n" :disabled="busy||!left(n)" :aria-label="n+' × '+left(n)" :class="{chosen:size===n}" @click="size=n">
        <Ship :length="n"/> × {{ left(n) }}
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
  <ShipPacks v-if="placing" :disabled="busy"/>
</template>
