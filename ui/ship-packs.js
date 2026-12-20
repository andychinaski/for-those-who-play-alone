import {ref} from 'vue';

export const shipPacks = ['standard','black-flag','dreadnought','iron-squadron','leviathan','armada'];
const storageKey = 'play-alone:ship-pack';

function savedPack() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (shipPacks.includes(saved)) return saved;
  } catch {}
  return 'standard';
}

export const selectedShipPack = ref(savedPack());

export function selectShipPack(pack) {
  if (!shipPacks.includes(pack)) return;
  selectedShipPack.value = pack;
  try { localStorage.setItem(storageKey,pack); } catch {}
}
