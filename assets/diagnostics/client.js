const set = (id, value) => { document.getElementById(id).textContent = value; };
const sessionId = location.pathname.split('/')[2].toLowerCase();
const delays = [500, 1000, 2000, 4000, 5000];
let socket, timer, attempt = 0, snapshot;
set('pageId', crypto.randomUUID());
set('sessionId', sessionId);

function connect() {
  timer = undefined;
  const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(scheme + '//' + location.host + '/api/v1/sessions/' + sessionId + '/live');
  socket = ws;
  ws.addEventListener('message', event => {
    if (socket !== ws) return;
    const message = JSON.parse(event.data);
    const data = message.data;
    if (message.type !== 'snapshot' || data?.sessionId !== sessionId ||
        snapshot?.matchId === data.matchId && data.version < snapshot.version) return;
    snapshot = data;
    attempt = 0;
    for (const id of ['version','sessionId','matchId']) set(id,data[id]);
    for (const id of ['bootId','connectionId']) set(id,message[id]);
    set('value',data.state.value);
    set('status','Подключено');
  });
  ws.addEventListener('close', () => {
    if (socket !== ws) return;
    socket = undefined;
    set('status',snapshot ? 'Нет связи · данные устарели' : 'Нет связи · повтор подключения');
    timer = setTimeout(connect,delays[Math.min(attempt++,delays.length - 1)]);
  });
}
addEventListener('pagehide', () => {
  clearTimeout(timer);
  const current = socket;
  socket = undefined;
  current?.close();
});
addEventListener('pageshow', event => { if (event.persisted) connect(); });
connect();
