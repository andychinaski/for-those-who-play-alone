import {ref,watchEffect} from 'vue';
import ru from './ru.js';
import en from './en.js';

const dictionaries = {ru,en};
export const languages = Object.keys(dictionaries);
const storageKey = 'play-alone:locale';

function savedLanguage() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (languages.includes(saved)) return saved;
  } catch {
    // Switching languages remains available when storage is disabled.
  }
  return 'ru';
}

export const locale = ref(savedLanguage());
export function setLocale(language) {
  if (!languages.includes(language)) return;
  locale.value = language;
  try {
    localStorage.setItem(storageKey,language);
  } catch {
    // The preference still applies to the current page.
  }
}

export function t(key,params={}) {
  const text = dictionaries[locale.value][key] ?? ru[key] ?? key;
  return text.replace(/\{(\w+)\}/g,(token,name)=>params[name] ?? token);
}

const plurals = Object.fromEntries(languages.map(language=>[language,new Intl.PluralRules(language)]));
export function plural(key,count) {
  const form = plurals[locale.value].select(count);
  return t(key+form[0].toUpperCase()+form.slice(1),{count});
}

export function navalLabel(index) {
  return t('navalColumns')[index%10]+(Math.floor(index/10)+1);
}

watchEffect(()=>{ document.documentElement.lang = locale.value; });
