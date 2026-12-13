import { WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';
import { appVersion } from '../core/config.js';

export function attachLive(server, {config, access, getGame, bootId}) {
  const wss = new WebSocketServer({noServer:true, maxPayload:1024});
  const subscribers = new Map();
  function send(ws, data) {
    try {
      if (ws.bufferedAmount > 65536) return ws.terminate();
      ws.send(JSON.stringify({type:'snapshot',bootId,appVersion,connectionId:ws.connectionId,data}),
        err => { if (err) ws.terminate(); });
    } catch { ws.terminate(); }
  }
  server.on('upgrade', (req, socket, head) => {
    const reject = status => socket.end('HTTP/1.1 ' + status + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    if (req.headers.host !== new URL(config.url).host || req.headers.origin !== config.url)
      return reject('403 Forbidden');
    const match = /^\/api\/v1\/sessions\/([a-f0-9-]+)\/live$/i.exec(req.url);
    const game = getGame();
    if (!game) return reject('503 Service Unavailable');
    if (!match) return reject('404 Not Found');
    const id = match[1].toLowerCase();
    let data;
    const viewer = access.viewer(req,id);
    try { data = game.state(id,viewer); } catch (err) {
      if (err.status === 403) return reject('403 Forbidden');
      return reject(err.status === 404 ? '404 Not Found' : '500 Internal Server Error');
    }
    wss.handleUpgrade(req,socket,head,ws => {
      const group = subscribers.get(id) ?? new Set();
      subscribers.set(id,group);
      group.add(ws);
      ws.connectionId = randomUUID();
      ws.viewer = viewer;
      ws.on('error', () => ws.terminate());
      ws.on('message', () => ws.close(1008, 'Read only'));
      ws.once('close', () => {
        group.delete(ws);
        if (!group.size) subscribers.delete(id);
      });
      send(ws,data);
    });
  });
  return {
    count: () => wss.clients.size,
    publish(id) {
      for (const ws of subscribers.get(id) ?? []) {
        try { send(ws,getGame().state(id,ws.viewer)); }
        catch { ws.terminate(); }
      }
    },
    close() {
      for (const ws of wss.clients) ws.close(1001, 'Server stopping');
      const timer = setTimeout(() => {
        for (const ws of wss.clients) ws.terminate();
      }, 500);
      timer.unref();
      wss.close(() => clearTimeout(timer));
    }
  };
}
