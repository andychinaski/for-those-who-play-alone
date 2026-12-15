import {randomUUID} from 'node:crypto';
import {strategies} from './index.js';

export function scheduleBots(game,delay=450) {
  const pending = new Map();
  function cancel(id) {
    clearTimeout(pending.get(id));
    pending.delete(id);
  }
  function schedule(id) {
    cancel(id);
    const snapshot = game.botSnapshot(id);
    if (snapshot?.state.turn!=='model' || !snapshot.legal.length) return;
    pending.set(id,setTimeout(()=>{
      pending.delete(id);
      try {
        const current = game.botSnapshot(id);
        if (current?.matchId!==snapshot.matchId || current.version!==snapshot.version) return;
        const action = strategies[current.game](current);
        game.change('action',id,{
          requestId:randomUUID(),matchId:current.matchId,expectedVersion:current.version,action
        },'bot');
      } catch (error) {
        console.error('Bot action failed',error.code ?? error.message);
      }
    },delay));
  }
  return {schedule,close:()=>{for (const id of pending.keys()) cancel(id);}};
}
