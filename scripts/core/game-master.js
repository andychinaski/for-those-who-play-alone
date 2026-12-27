import { randomUUID, createHash, randomInt } from 'node:crypto';
import { games } from './registry.js';
import { strategies } from '../bots/index.js';

export class GameError extends Error {
  constructor(code, status, message, extra = {}) { super(message); Object.assign(this, {code,status,extra}); }
}
const fail = (code,status,message,extra) => { throw new GameError(code,status,message,extra); };
const denied = () => fail('FORBIDDEN',403,'Нет доступа');
const invalid = () => fail('INVALID_ACTION',422,'Действие недоступно');
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(k => [k,canonical(value[k])]));
}
const players = ['human','model'];

export class GameMaster {
  constructor(db,url,publish = () => {},registry = games,rng = randomInt) {
    Object.assign(this,{db,url,publish,registry,rng});
  }
  module(id) {
    if (!Object.hasOwn(this.registry,id)) fail('UNKNOWN_GAME',404,'Неизвестный модуль');
    return this.registry[id];
  }
  current(id) {
    const row = this.db.prepare(`SELECT s.game,s.chat,s.opponent,m.* FROM sessions s JOIN matches m
      ON m.session_id=s.id AND m.closed_at IS NULL WHERE s.id=?`).get(id);
    if (!row || !Object.hasOwn(this.registry,row.game)) fail('SESSION_NOT_FOUND',404,'Сессия не найдена');
    return row;
  }
  requireViewer(viewer) {
    if (!players.includes(viewer)) denied();
    return viewer;
  }
  sessionViewer(row,viewer) {
    if (row.opponent==='solo' && viewer!=='human') denied();
    if (row.opponent==='bot') {
      if (viewer==='bot') return 'model';
      if (viewer==='model') denied();
    }
    return this.requireViewer(viewer);
  }
  botSnapshot(id) {
    return this.current(id).opponent==='bot' ? this.state(id,'bot') : null;
  }
  state(id,viewer) {
    const row = this.current(id);
    const game = this.module(row.game);
    viewer = this.sessionViewer(row,viewer);
    const state = JSON.parse(row.state_json);
    const result = JSON.parse(row.result_json);
    const view = game.getView(state,viewer);
    if (result.reason==='resigned') {
      Object.assign(view,{phase:'finished',turn:null,winner:result.winner,reason:result.reason});
      if (Object.hasOwn(view,'version')) view.version = row.version;
    }
    const stats = viewer === 'human' ? this.db.prepare(`SELECT
      count(*) AS number,
      count(*) FILTER (WHERE json_extract(result_json,'$.winner')='human') AS human,
      count(*) FILTER (WHERE json_extract(result_json,'$.winner')='model') AS model
      FROM matches WHERE session_id=?`).get(id) : undefined;
    return {sessionId:id,matchId:row.id,game:row.game,version:row.version,...(stats && {stats:{...stats}}),
      state:view,viewUrl:this.url+'/s/'+id,
      viewer,opponent:row.opponent,chat:Boolean(row.chat),settings:JSON.parse(row.settings_json),
      result,legal:result.status==='active'?game.getLegalActions(state,viewer):[]};
  }
  legal(id,viewer) {
    const row = this.current(id);
    const game = this.module(row.game);
    const participant = this.sessionViewer(row,viewer);
    return JSON.parse(row.result_json).status==='active' ? game.getLegalActions(JSON.parse(row.state_json),participant) : [];
  }
  history(id,viewer,limit) {
    const row = this.current(id);
    this.sessionViewer(row,viewer);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail('INVALID_LIMIT',400,'Ожидается от 1 до 100 записей');
    return this.db.prepare(`SELECT version,actor,events_json FROM actions WHERE match_id=?
      ORDER BY version DESC LIMIT ?`).all(row.id,limit).reverse()
      .map(({version,actor,events_json}) => ({version,actor,events:JSON.parse(events_json)}));
  }
  sessions() {
    return this.db.prepare(`SELECT s.id sessionId,s.game,s.opponent,m.id matchId FROM sessions s JOIN matches m
      ON m.session_id=s.id AND m.closed_at IS NULL ORDER BY s.created_at`).all()
      .filter(row => Object.hasOwn(this.registry,row.game))
      .map(row => ({...row,viewUrl:this.url+'/s/'+row.sessionId}));
  }
  change(kind,id,body,viewer) {
    const {requestId,...content} = body;
    const create = kind === 'create';
    const resign = kind === 'resign';
    const path = '/api/v1/sessions'+(create ? '' : '/'+id+'/'+(kind === 'action' ? 'actions' : kind));
    const fingerprint = createHash('sha256').update(JSON.stringify(canonical({method:'POST',path,content}))).digest('hex');
    const db = this.db;
    const status = create ? 201 : 200;
    let data, publish = true;
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = create ? null : this.current(id);
      const game = this.module(create ? body.game : row.game);
      const opponent = create ? body.opponent ?? 'agent' : row.opponent;
      const participant = create ? this.requireViewer(viewer) : this.sessionViewer(row,viewer);
      if (create && (!['agent','bot','solo'].includes(opponent) || Boolean(game.solo)!==(opponent==='solo') ||
          opponent==='bot' && (!Object.hasOwn(strategies,body.game) || body.chat===true) ||
          opponent==='agent' && game.chatOnly && body.chat===false))
        fail('INVALID_SETTINGS',400,'Неверный режим партии');
      if (create && (opponent!=='agent')!==(viewer==='human')) denied();
      if (resign && viewer!=='human') denied();
      if (!resign && opponent==='agent' && game.chatOnly && viewer==='human' &&
          (kind!=='action' || body.action.type!==game.setupAction)) denied();
      const relay = kind === 'relay';
      if (relay && (opponent!=='agent' || viewer!=='model' || !row.chat || !game.publicActions?.includes(body.action.type))) denied();
      if (viewer==='bot' && kind!=='action') denied();
      const actor = relay ? 'human' : participant;
      const previous = db.prepare('SELECT actor,fingerprint,http_status FROM requests WHERE id=?').get(requestId);
      if (previous) {
        if (previous.actor !== viewer || previous.fingerprint !== fingerprint)
          fail('REQUEST_ID_REUSED',409,'Идентификатор запроса уже использован');
        const saved = db.prepare('SELECT response_json FROM requests WHERE id=?').get(requestId);
        db.exec('COMMIT');
        return {data:JSON.parse(saved.response_json),status:previous.http_status,replay:true};
      }
      const now = new Date().toISOString();
      if (row && row.id !== body.matchId) fail('MATCH_CONFLICT',409,'Партия изменилась');
      if (row && !resign && row.version !== body.expectedVersion)
        fail('VERSION_CONFLICT',409,'Состояние уже изменилось',{currentVersion:row.version});
      let events;
      if (resign) {
        if (JSON.parse(row.result_json).status==='active') {
          const result = {status:'finished',winner:game.solo?null:'model',reason:'resigned'};
          db.prepare('UPDATE matches SET result_json=?,version=version+1 WHERE id=?')
            .run(JSON.stringify(result),row.id);
          events = [{type:'resign'}];
        } else {
          publish = false;
        }
      } else if (create || kind === 'rematch') {
        const settings = create ? body.settings ?? {} : JSON.parse(row.settings_json);
        if (!game.validSettings(settings)) fail('INVALID_SETTINGS',400,'Неверные настройки');
        const prior = row && JSON.parse(row.result_json);
        const state = game.init(settings,players,this.rng,prior);
        game.assertState(state);
        if (create) {
          id = randomUUID();
          db.prepare('INSERT INTO sessions(id,game,created_at,chat,opponent) VALUES (?,?,?,?,?)')
            .run(id,body.game,now,Number(opponent==='agent' && (body.chat ?? game.chatOnly ?? false)),opponent);
        } else {
          const result = prior.status === 'active' ? {status:'interrupted'} : prior;
          db.prepare('UPDATE matches SET closed_at=?,result_json=? WHERE id=?').run(now,JSON.stringify(result),row.id);
        }
        db.prepare(`INSERT INTO matches(id,session_id,number,version,state_json,created_at,settings_json,result_json)
          VALUES (?,?,?,0,?,?,?,?)`).run(randomUUID(),id,(row?.number ?? 0)+1,JSON.stringify(state),now,
            JSON.stringify(settings),JSON.stringify(game.getResult(state)));
      } else {
        const state = JSON.parse(row.state_json);
        if (JSON.parse(row.result_json).status !== 'active' || !game.validateAction(state,actor,body.action)) invalid();
        const next = game.applyAction(state,actor,body.action,requestId);
        game.assertState(next.state,state);
        events = next.events;
        const update = db.prepare(`UPDATE matches SET state_json=?,result_json=?,version=version+1
          WHERE id=? AND version=? AND closed_at IS NULL`).run(JSON.stringify(next.state),
            JSON.stringify(game.getResult(next.state)),row.id,row.version);
        if (update.changes !== 1) fail('VERSION_CONFLICT',409,'Состояние уже изменилось');
      }
      data = relay ? {sessionId:id,matchId:row.id,version:row.version+1} : this.state(id,viewer);
      db.prepare('INSERT INTO requests VALUES (?,?,?,?,?,?)').run(requestId,fingerprint,status,JSON.stringify(data),now,viewer);
      if (events) {
        const action = resign ? {type:'resign'} : body.action.type===game.setupAction ? {type:game.setupAction} : body.action;
        db.prepare('INSERT INTO actions VALUES (?,?,?,?,?,?,?)')
          .run(data.matchId,data.version,requestId,JSON.stringify(action),now,actor,JSON.stringify(events));
      }
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    if (publish) this.publish(id);
    return {data,status,replay:false};
  }
}
