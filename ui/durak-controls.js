import {computed,ref,watch} from 'vue';

export function useDurakControls(data,enabled,submit) {
  const picked = ref([]), defenseCard = ref(null), staged = ref([]);
  const state = computed(()=>data.value?.state);
  const legal = computed(()=>data.value?.game==='durak' ? data.value.legal : []);
  const has = (type,card,target)=>legal.value.some(move=>move.type===type &&
    (card===undefined || move.card===card) && (target===undefined || move.target===target));
  function reset() {
    picked.value = [];
    defenseCard.value = null;
    staged.value = [];
  }
  watch([()=>data.value?.matchId,()=>data.value?.version],reset);
  const defending = computed(()=>state.value?.phase==='defend');
  const stagedCard = target=>staged.value.find(pair=>pair.target===target)?.card;
  const isSelected = card=>picked.value.includes(card) || defenseCard.value===card ||
    staged.value.some(pair=>pair.card===card);
  const canSelect = card=>enabled.value && legal.value.some(move=>move.card===card);
  const canCover = target=>enabled.value && defenseCard.value &&
    has('defend',defenseCard.value,target);

  function pick(card) {
    if (!canSelect(card)) return;
    if (defending.value) {
      if (staged.value.some(pair=>pair.card===card)) {
        staged.value = staged.value.filter(pair=>pair.card!==card);
        defenseCard.value = card;
      } else {
        defenseCard.value = defenseCard.value===card ? null : card;
      }
    } else if (picked.value.includes(card)) {
      picked.value = picked.value.filter(value=>value!==card);
    } else if (state.value.phase==='attack' && picked.value.length &&
        picked.value[0].slice(0,-1)!==card.slice(0,-1)) {
      picked.value = [card];
    } else if (state.value.table.length+picked.value.length<state.value.limit) {
      picked.value = [...picked.value,card];
    }
  }

  function cover(target) {
    if (!canCover(target)) return;
    staged.value = [...staged.value.filter(pair=>pair.target!==target),{card:defenseCard.value,target}];
    defenseCard.value = null;
  }

  function play() {
    if (!enabled.value) return;
    if (defending.value) {
      if (staged.value.length) submit({type:'defend',defenses:staged.value});
    } else if (picked.value.length) {
      submit({type:state.value.phase==='attack'?'attack':'throw_in',cards:picked.value});
    }
  }

  return {picked,defenseCard,staged,defending,has,stagedCard,isSelected,canSelect,canCover,pick,cover,play};
}
