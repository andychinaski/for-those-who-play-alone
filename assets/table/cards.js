export const suits = {C:'♣',D:'♦',H:'♥',S:'♠'};
export const names = {C:'трефы',D:'бубны',H:'червы',S:'пики'};
export const cardName = card => card.slice(0,-1)+suits[card.at(-1)];
const verbs = {attack:'Заход',defend:'Покрыть',transfer:'Перевести',throw_in:'Подкинуть',
  take:'Беру',finish:'Завершить',taken:'Карты взяты',discarded:'Отбой'};
export function describe({type,card,target}) {
  return [verbs[type],card && cardName(card),target && 'на №'+target].filter(Boolean).join(' ');
}
