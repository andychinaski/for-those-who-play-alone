import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { GameError } from '../core/game-master.js';
import { marker, protocolVersion, uuid, version } from '../core/protocol.js';
import { games } from '../core/registry.js';

const assets = new Map([
  ['/client.js', ['client.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
]);
const exact = (obj, ...keys) => obj && typeof obj === 'object' &&
  !Array.isArray(obj) && Object.keys(obj).length === keys.length &&
  keys.every(key => Object.hasOwn(obj, key));
const error = (code, status, message) => new GameError(code, status, message);

async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw error('CONTENT_TYPE', 415, 'Expected application/json');
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 16384) {
      req.resume();
      throw error('BODY_TOO_LARGE', 413, 'Body exceeds 16 KiB');
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw error('INVALID_JSON', 400, 'Invalid JSON'); }
}

export function httpHandler({ config, key, getGame, getStatus, stop }) {
  const host = new URL(config.url).host;
  const secret = Buffer.from(key.toString('hex'));
  return async (req, res) => {
    let requestId;
    const json = (status, body) => {
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
      res.end(JSON.stringify(requestId === undefined ? body : {...body, requestId}));
    };
    const ok = (data, status = 200) => json(status, {ok:true, data});
    try {
      if (req.headers.host !== host) throw error('FORBIDDEN', 403, 'Invalid Host');
      const url = new URL(req.url, config.url);
      const path = url.pathname;
      const game = getGame();
      if (!game) throw error('UNAVAILABLE', 503, 'Server is starting or stopping');
      const session = /^\/api\/v1\/sessions\/([^/]+)(?:\/(actions|rematch))?$/.exec(path);
      const page = /^\/s\/([^/]+)$/.exec(path);
      const writable = path === '/api/v1/stop' || Boolean(session?.[2]);
      const both = path === '/api/v1/sessions';
      const asset = assets.get(path);
      if (!session && !page && !asset && !writable && !both &&
          !['/api/v1/status','/api/v1/games'].includes(path))
        throw error('NOT_FOUND', 404, 'Unknown route');
      if (!(req.method === 'GET' && !writable || req.method === 'POST' && (writable || both))) {
        res.setHeader('Allow', both ? 'GET, POST' : writable ? 'POST' : 'GET');
        throw error('METHOD_NOT_ALLOWED', 405, 'Unsupported method');
      }
      if (session && !uuid.test(session[1]) || page && !uuid.test(page[1]))
        throw error('INVALID_ARGUMENT', 400, 'Invalid session ID');
      if (req.method === 'GET') {
        if (path === '/api/v1/status') {
          const nonce = url.searchParams.get('nonce');
          const status = {...getStatus(), marker, protocolVersion};
          if (/^[a-f0-9]{64}$/.test(nonce ?? ''))
            status.proof = createHmac('sha256', key).update(nonce + status.bootId).digest('hex');
          return ok(status);
        }
        if (path === '/api/v1/games') return ok(Object.keys(games));
        if (both) return ok(game.sessions());
        if (session) return ok(game.state(session[1].toLowerCase()));
        if (page) game.state(page[1].toLowerCase());
        const [file, type] = asset ?? ['index.html', 'text/html'];
        res.writeHead(200, {
          'Content-Type': type + '; charset=utf-8',
          'Content-Security-Policy': "default-src 'self'; connect-src 'self' ws://" + host,
          'X-Content-Type-Options':'nosniff'
        });
        return res.end(readFileSync(new URL('../../assets/diagnostics/' + file, import.meta.url)));
      }
      const supplied = Buffer.from(req.headers['x-gm-control'] ?? '');
      if (supplied.length !== secret.length || !timingSafeEqual(supplied, secret) ||
          req.headers.origin && req.headers.origin !== config.url)
        throw error('FORBIDDEN', 403, 'Invalid control credentials');
      const body = await readJson(req);
      if (!getGame()) throw error('UNAVAILABLE', 503, 'Server is stopping');
      if (path === '/api/v1/stop') {
        if (!exact(body)) throw error('INVALID_ARGUMENT', 400, 'Expected empty object');
        stop(res);
        return ok({running:false, alreadyStopped:false});
      }
      if (typeof body?.requestId === 'string' && uuid.test(body.requestId)) requestId = body.requestId;
      const kind = both ? 'create' : session[2] === 'actions' ? 'action' : 'rematch';
      const fields = both ? ['game'] : ['matchId','expectedVersion'];
      if (kind === 'action') fields.push('action');
      if (!requestId || !exact(body, 'requestId', ...fields) ||
          (both ? typeof body.game !== 'string' :
            typeof body.matchId !== 'string' || !uuid.test(body.matchId) || !version(body.expectedVersion)) ||
          kind === 'action' && (!exact(body.action,'type') || typeof body.action.type !== 'string'))
        throw error('INVALID_ARGUMENT', 400, 'Invalid command body');
      body.requestId = requestId.toLowerCase();
      if (!both) body.matchId = body.matchId.toLowerCase();
      const result = game.change(kind, session?.[1].toLowerCase(), body);
      return ok(result.data, result.status);
    } catch (err) {
      if (err instanceof GameError) return json(err.status, {ok:false, error:{code:err.code,message:err.message,...err.extra}});
      console.error(err);
      if (!res.headersSent) json(500, {ok:false,error:{code:'STORAGE_ERROR',message:'Server operation failed'}});
      else res.destroy();
    }
  };
}
