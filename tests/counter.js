export const id = 'counter';
export const validSettings = settings => !Object.keys(settings).length;
export function init(settings = {}) {
  if (!validSettings(settings)) throw new Error('Invalid settings');
  return {value:0};
}
export function validateAction(state, actor, action) {
  return action?.type === 'increment' && Object.keys(action).length === 1 &&
    Number.isSafeInteger(state.value) && state.value >= 0 && state.value < Number.MAX_SAFE_INTEGER;
}
export function applyAction(state) {
  const next = {value:state.value + 1};
  return {state:next,events:[{type:'increment'}]};
}
export function assertState(state, previous) {
  if (!Number.isSafeInteger(state.value) || state.value < 0 ||
      state.value !== (previous ? previous.value + 1 : 0)) throw new Error('Invalid counter');
}
export const getView = state => ({value:state.value});
export const getLegalActions = state => validateAction(state,null,{type:'increment'}) ? [{type:'increment'}] : [];
export const getResult = () => ({status:'active'});
