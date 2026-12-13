import { ref, shallowRef } from 'vue';

export const sessionId = location.pathname.split('/')[2].toLowerCase();
const base = '/api/v1/sessions/'+sessionId;
export async function api(route,body) {
  const res = await fetch(base+route,{
    method:body ? 'POST' : 'GET',
    headers:body ? {'Content-Type':'application/json'} : {},
    body:JSON.stringify(body),signal:AbortSignal.timeout(5000)
  });
  const result = await res.json();
  if (!result.ok) throw Object.assign(new Error(result.error.message),{status:res.status});
  return result.data;
}

export function useLive() {
  const message = shallowRef(null), connection = ref('loading'), history = ref([]);
  const delays = [500,1000,2000,4000,5000];
  let socket,timer,attempt=0,generation=0;
  function retry() {
    connection.value = 'offline';
    timer = setTimeout(connect,delays[Math.min(attempt++,delays.length-1)]);
  }
  async function connect() {
    clearTimeout(timer);
    const current = ++generation;
    try { await api(''); }
    catch (err) {
      if (current !== generation) return;
      if (err.status !== 403 && err.status !== 404) return retry();
      message.value = null;
      history.value = [];
      connection.value = err.status === 403 ? 'locked' : 'missing';
      return;
    }
    if (current !== generation) return;
    const ws = new WebSocket('ws://'+location.host+base+'/live');
    socket = ws;
    ws.onmessage = async event => {
      if (ws !== socket) return;
      const next = JSON.parse(event.data), data = next.data, previous = message.value?.data;
      if (next.type !== 'snapshot' || data?.sessionId !== sessionId ||
          (previous?.matchId === data.matchId && data.version < previous.version)) return;
      if (previous?.matchId !== data.matchId) history.value = [];
      message.value = next;
      connection.value = 'online';
      attempt = 0;
      try {
        const entries = await api('/history?limit=30');
        if (message.value === next && entries.at(-1)?.version === data.version) history.value = entries;
      } catch { if (ws === socket) ws.close(); }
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
  return {message,connection,history,connect};
}
