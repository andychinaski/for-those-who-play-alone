import { randomUUID, createHash } from 'node:crypto';
import { games } from './registry.js';
export class GameError extends Error {
  constructor(code, status, message, extra = {}) { super(message); Object.assign(this, { code, status, extra }); }
}
const fail = (code, status, message, extra) => { throw new GameError(code, status, message, extra); };
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
export class GameMaster {
  constructor(db, url, publish = () => {}) { this.db = db; this.url = url; this.publish = publish; }
  state(id) {
    const row = this.db.prepare('SELECT s.id sessionId, s.game, m.id matchId, m.version, m.state_json FROM sessions s JOIN matches m ON m.session_id=s.id AND m.closed_at IS NULL WHERE s.id=?').get(id);
    if (!row) fail('SESSION_NOT_FOUND', 404, 'Сессия не найдена');
    return { sessionId: row.sessionId, matchId: row.matchId, game: row.game, version: row.version, state: games[row.game].getPublicView(JSON.parse(row.state_json)), viewUrl: `${this.url}/s/${row.sessionId}` };
  }
  sessions() { return this.db.prepare('SELECT s.id sessionId, s.game, m.id matchId FROM sessions s JOIN matches m ON m.session_id=s.id AND m.closed_at IS NULL ORDER BY s.created_at').all().map(row => ({...row, viewUrl:`${this.url}/s/${row.sessionId}`})); }
  change(kind, sessionId, body) {
    const { requestId, ...content } = body;
    const fingerprint = createHash('sha256').update(JSON.stringify(canonical({ method: 'POST', path: kind === 'create' ? '/api/v1/sessions' : `/api/v1/sessions/${sessionId}/${kind === 'action' ? 'actions' : 'rematch'}`, content }))).digest('hex');
    const db = this.db;
    let data, status, replay = false;
    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = db.prepare('SELECT * FROM requests WHERE id=?').get(requestId);
      if (existing) {
        if (existing.fingerprint !== fingerprint) fail('REQUEST_ID_REUSED', 409, 'Идентификатор запроса уже использован');
        data = JSON.parse(existing.response_json); status = existing.http_status; replay = true;
      } else {
        const now = new Date().toISOString();
        if (kind === 'create') {
          if (!Object.hasOwn(games, body.game)) fail('UNKNOWN_GAME', 404, 'Неизвестный модуль');
          sessionId = randomUUID(); const matchId = randomUUID();
          db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(sessionId, body.game, now);
          db.prepare('INSERT INTO matches VALUES (?,?,1,0,?,?,NULL)').run(matchId, sessionId, JSON.stringify(games[body.game].init()), now);
          data = this.state(sessionId); status = 201;
        } else {
          const current = this.state(sessionId);
          if (current.matchId !== body.matchId) fail('MATCH_CONFLICT', 409, 'Партия изменилась');
          if (current.version !== body.expectedVersion) fail('VERSION_CONFLICT', 409, 'Состояние уже изменилось', {currentVersion:current.version});
          const row = db.prepare('SELECT * FROM matches WHERE id=?').get(current.matchId);
          if (kind === 'action') {
            const game = games[current.game], state = JSON.parse(row.state_json);
            if (!game.validateAction(state, body.action)) fail('INVALID_ACTION', 422, 'Недопустимое действие');
            const next = game.applyAction(state);
            if (!Number.isSafeInteger(next.value) || next.value !== state.value + 1) throw new Error('Invalid game state');
            const updated = db.prepare('UPDATE matches SET state_json=?, version=version+1 WHERE id=? AND version=? AND closed_at IS NULL').run(JSON.stringify(next), row.id, row.version);
            if (updated.changes !== 1) fail('VERSION_CONFLICT', 409, 'Состояние уже изменилось');
          } else {
            db.prepare('UPDATE matches SET closed_at=? WHERE id=? AND closed_at IS NULL').run(now, row.id);
            db.prepare('INSERT INTO matches VALUES (?,?,?,0,?,?,NULL)').run(randomUUID(), sessionId, row.number + 1, JSON.stringify(games[current.game].init()), now);
          }
          data = this.state(sessionId); status = 200;
        }
        db.prepare('INSERT INTO requests VALUES (?,?,?,?,?)').run(requestId, fingerprint, status, JSON.stringify(data), now);
        if (kind === 'action') db.prepare('INSERT INTO actions VALUES (?,?,?,?,?)').run(data.matchId, data.version, requestId, JSON.stringify(body.action), now);
      }
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    if (!replay) { try { this.publish(sessionId, data); } catch { /* A committed change remains successful. */ } }
    return { data, status, replay };
  }
}
