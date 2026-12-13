import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { loadConfig, appVersion } from './core/config.js';
import { openStorage, schemaVersion } from './core/storage.js';
import { accessFor } from './core/access.js';
import { GameMaster } from './core/game-master.js';
import { httpHandler } from './transport/http.js';
import { attachLive } from './transport/websocket.js';

const config = loadConfig();
const access = accessFor(config.dataDir);
const key = readFileSync(join(config.dataDir,'control.key'));
if (key.length !== 32) throw new Error('Invalid control key');
if (readFileSync(join(config.dataDir,'port'),'utf8') !== String(config.port))
  throw new Error('Port differs from data directory configuration');
let bootId, live, game, db, stopping = false;
const getGame = () => stopping ? undefined : game;
function stop(response) {
  if (stopping) return;
  stopping = true;
  const close = () => {
    live?.close();
    server.close(() => db?.close());
    const timer = setTimeout(() => server.closeAllConnections(), 750);
    timer.unref();
  };
  if (response) {
    response.setHeader('Connection','close');
    response.once('finish',close);
    response.once('close', () => { if (!response.writableFinished) close(); });
  } else close();
}
const server = createServer(httpHandler({config,key,access,getGame,stop,getStatus: () => ({
  running:true, bootId, appVersion, pid:process.pid, uptimeMs:Math.floor(process.uptime()*1000),
  url:config.url, schemaVersion, connections:live.count()
})}));

server.on('error', err => {
  console.error(err);
  process.exitCode = err.code === 'EADDRINUSE' ? 98 : 1;
});
server.listen({host:'127.0.0.1',port:config.port,exclusive:true}, () => {
  try {
    db = openStorage(join(config.dataDir,'game.sqlite'));
    db.prepare('SELECT count(*) FROM sessions').get();
    bootId = randomUUID();
    live = attachLive(server,{config,access,getGame,bootId});
    game = new GameMaster(db,config.url,live.publish);
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
    stop();
  }
});
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
