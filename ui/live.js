import { ref, shallowRef } from 'vue';

const sessionId = location.pathname.split('/')[2]?.toLowerCase();
const base = '/api/v1/sessions/'+sessionId;
export function useLive() {
  const message = shallowRef(null), connection = ref('loading');
  const delays = [500,1000,2000,4000,5000];
  let socket,timer,attempt=0,generation=0;
  function retry() {
    connection.value = 'offline';
    timer = setTimeout(connect,delays[Math.min(attempt++,delays.length-1)]);
  }
  async function connect() {
    clearTimeout(timer);
    const current = ++generation;
    try {
      const res = await fetch(base,{signal:AbortSignal.timeout(5000)});
      if (current !== generation) return;
      if (res.status === 404) {
        message.value = null;
        connection.value = 'missing';
        return;
      }
      if (!res.ok) return retry();
    } catch { if (current === generation) retry(); return; }
    const ws = new WebSocket('ws://'+location.host+base+'/live');
    socket = ws;
    ws.onmessage = event => {
      if (ws !== socket) return;
      const next = JSON.parse(event.data), data = next.data, previous = message.value?.data;
      if (next.type !== 'snapshot' || data?.sessionId !== sessionId ||
          (previous?.matchId === data.matchId && data.version < previous.version)) return;
      message.value = next;
      connection.value = 'online';
      attempt = 0;
    };
    ws.onclose = () => {
      if (ws !== socket) return;
      socket = undefined;
      retry();
    };
  }
  addEventListener('pagehide',() => {
    generation++;
    clearTimeout(timer);
    socket?.close();
    socket = undefined;
    connection.value = 'offline';
  });
  addEventListener('pageshow',event => { if (event.persisted) connect(); });
  connect();
  return {message,connection};
}
