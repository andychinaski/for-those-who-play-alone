export const id = 'counter';
export const init = () => ({ value: 0 });
export function validateAction(state, action) {
  return action?.type === 'increment' && Number.isSafeInteger(state.value) && state.value >= 0 && state.value < Number.MAX_SAFE_INTEGER;
}
export const applyAction = state => ({ value: state.value + 1 });
export const getPublicView = state => ({ value: state.value });
