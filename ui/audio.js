import {reactive,ref,watch} from 'vue';

const assets = import.meta.glob('../sounds/*/*.wav',{eager:true,query:'?url',import:'default'});
const soundUrl = (theme,name)=>assets[`../sounds/${theme}/${name}.wav`];
const storageKey = 'play-alone:audio';
const defaults = {music:{enabled:false,level:35},sound:{enabled:true,level:65}};

function preferences() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  return Object.fromEntries(Object.entries(defaults).map(([name,fallback])=>{
    const value = saved?.[name];
    return [name,{
      enabled:typeof value?.enabled==='boolean' ? value.enabled : fallback.enabled,
      level:Number.isInteger(value?.level) && value.level>=0 && value.level<=100 ? value.level : fallback.level
    }];
  }));
}

export const audioSettings = reactive(preferences());
const theme = ref(null);
const decoded = new Map();
let context,musicGain,soundGain,musicSource,currentTrack;
let musicRequest = 0;
let resumeRequest;

export function setAudioTheme(game) {
  theme.value = game;
}

export function toggleAudio(channel) {
  const setting = audioSettings[channel];
  setting.enabled = !setting.enabled || setting.level===0;
  if (setting.enabled && setting.level===0) setting.level = defaults[channel].level;
  if (channel==='sound' && setting.enabled) playEffect('ui');
}

export function setAudioLevel(channel,level) {
  const setting = audioSettings[channel];
  setting.level = level;
  setting.enabled = level>0;
}

function bufferFor(url) {
  if (!decoded.has(url)) {
    const buffer = fetch(url).then(response=>{
      if (!response.ok) throw new Error('Audio unavailable');
      return response.arrayBuffer();
    }).then(data=>context.decodeAudioData(data)).catch(error=>{
      decoded.delete(url);
      throw error;
    });
    decoded.set(url,buffer);
  }
  return decoded.get(url);
}

function outputLevel(setting) {
  return setting.enabled ? setting.level/100 : 0;
}

function syncMusic() {
  if (!context) return;
  musicGain.gain.setTargetAtTime(outputLevel(audioSettings.music),context.currentTime,.025);
  const track = outputLevel(audioSettings.music)>0 && context.state==='running'
    ? soundUrl(theme.value,'music') : undefined;
  if (track===currentTrack) return;
  currentTrack = track;
  const request = ++musicRequest;
  if (musicSource) {
    musicSource.stop();
    musicSource = undefined;
  }
  if (!track) return;
  bufferFor(track).then(buffer=>{
    if (request!==musicRequest) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(musicGain);
    source.start();
    musicSource = source;
  }).catch(()=>{
    if (request===musicRequest) currentTrack = undefined;
  });
}

function syncAudio() {
  if (!context) return;
  soundGain.gain.setTargetAtTime(outputLevel(audioSettings.sound),context.currentTime,.025);
  syncMusic();
}

export function unlockAudio() {
  const AudioEngine = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioEngine) return;
  if (!context) {
    context = new AudioEngine();
    musicGain = context.createGain();
    soundGain = context.createGain();
    for (const [gain,setting] of [[musicGain,audioSettings.music],[soundGain,audioSettings.sound]]) {
      gain.gain.value = outputLevel(setting);
      gain.connect(context.destination);
    }
    context.addEventListener('statechange',syncAudio);
  }
  if (context.state==='running' || resumeRequest) return;
  resumeRequest = context.resume().then(syncAudio).catch(()=>{}).finally(()=>{resumeRequest=undefined;});
}

export function playEffect(name) {
  const game = theme.value;
  const url = soundUrl(game,name);
  if (!url || !context || !outputLevel(audioSettings.sound)) return;
  Promise.resolve(resumeRequest).then(()=>{
    if (context.state==='running') return bufferFor(url);
  }).then(buffer=>{
    if (!buffer) return;
    if (theme.value!==game || context.state!=='running' || !outputLevel(audioSettings.sound)) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(soundGain);
    source.start();
  }).catch(()=>{});
}

const durakSounds = {attack:'card',defend:'card',transfer:'card',throw_in:'card',take:'collect',taken:'collect',discarded:'discard'};

export function playMoveSound(game,events) {
  if (game!==theme.value) return;
  const event = events.at(-1);
  if (!event) return;
  if (game==='durak') playEffect(durakSounds[event.type]);
  if (game==='battleship') playEffect(event.type==='ready'?'ready':event.result);
  if (game==='chess' && event.type==='move') playEffect(event.reason?'end':event.check?'check':'move');
}

watch(audioSettings,()=>{
  try { localStorage.setItem(storageKey,JSON.stringify(audioSettings)); } catch {}
  syncAudio();
});
watch(theme,syncMusic);
