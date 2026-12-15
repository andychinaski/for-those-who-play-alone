export const id = 'duel';
export const publicActions = ['pass'];
export const validSettings = s => !Object.keys(s).length;
export function init(settings) {
  if (!validSettings(settings)) throw new Error('Invalid settings');
  return {human:'human-canary-93',model:'model-canary-72',turn:'human',steps:0};
}
export function validateAction(state,actor,action) {
  return actor === state.turn && ['pass','hide'].includes(action.type) && Object.keys(action).length === 1;
}
export function applyAction(state,actor,action) {
  const turn = actor === 'human' ? 'model' : 'human';
  return {state:{...state,turn,steps:state.steps+1},events:[{type:action.type === 'pass' ? 'pass' : 'moved'}]};
}
export function assertState(state) {
  if (state.human === state.model || state.steps > 2) throw new Error('Invalid state');
}
export const getView = (state,viewer) => ({mine:state[viewer],turn:state.turn});
export const getLegalActions = (state,actor) => actor === state.turn && state.steps < 2 ? [{type:'pass'},{type:'hide'}] : [];
export const getResult = state => ({status:state.steps === 2 ? 'finished' : 'active'});
