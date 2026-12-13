export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const version = value => Number.isSafeInteger(value) && value >= 0;
export const marker = 'for-those-who-play-alone';
export const protocolVersion = 1;
