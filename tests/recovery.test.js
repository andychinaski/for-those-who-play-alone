import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './fixture.js';
import { GameMaster } from '../scripts/core/game-master.js';
import { openStorage } from '../scripts/core/storage.js';
import { token } from '../scripts/core/access.js';
import { assertState } from '../scripts/games/durak.js';

test('G5-01…08 Durak: two players, isolated sessions, rollback, replay, transfers, end and rematch', async t => {
  const {run,dir,dbPath,url,subscribe} = await fixture(t);
  await run('start');
  const db = openStorage(dbPath);
  try {
    let seed = 2;
    const gm = new GameMaster(db,url,undefined,undefined,n=>(seed=seed*16807%2147483647)%n);
    const create = () => gm.change('create',null,{game:'durak',requestId:randomUUID()},'model').data;
    const {sessionId:id,matchId} = create(), second = create();
    const model = readFileSync(join(dir,'model.key'));
    const headers = {
      human:{Origin:url},
      model:{'X-GM-Model':token(model,id)}
    };
    const actors = ['human','model'];
    const views = () => actors.map(actor=>gm.state(id,actor));
    const record = () => ({views:views(),row:gm.current(id),history:gm.history(id,'human',100)});
    const watch = () => Promise.all(actors.map(a=>subscribe(id,headers[a])));
    let clients = await watch();
    const other = await subscribe(second.sessionId,{'X-GM-Model':token(model,second.sessionId)});
    const command = action => ({action,requestId:randomUUID(),matchId,expectedVersion:gm.current(id).version});
    async function post(actor,body,drop=false) {
      const res = await fetch(url+'/api/v1/sessions/'+id+'/actions',{
        method:'POST',headers:{...headers[actor],'Content-Type':'application/json'},
        body:JSON.stringify(body),signal:AbortSignal.timeout(5000)
      });
      if (drop) {
        await res.body.cancel();
        return {status:res.status};
      }
      return {status:res.status,...await res.json()};
    }
    let deliveries = 1;
    async function check(version) {
      const row = gm.current(id), state = JSON.parse(row.state_json);
      assertState(state);
      assert.equal(row.version,version);
      assert.equal(db.prepare('SELECT count(*) n FROM actions WHERE match_id=?').get(row.id).n,version);
      for (const [i,view] of views().entries()) {
        const snapshots = await clients[i].snapshots();
        assert.equal(snapshots.length,deliveries);
        assert.deepEqual(snapshots.at(-1),view);
        assert.deepEqual(view.state.hand,state.hands[actors[i]]);
        assert.deepEqual(view.result,JSON.parse(row.result_json));
      }
    }
    async function restart() {
      const before = record();
      await run('stop');
      await run('start');
      clients = await watch();
      deliveries = 1;
      assert.deepEqual(record(),before);
      await check(before.row.version);
    }
    async function move(actor,action) {
      const body = command(action);
      const result = await post(actor,body);
      assert.equal(result.status,200,JSON.stringify(body));
      deliveries++;
      await check(body.expectedVersion+1);
      assert.deepEqual(result.data,gm.state(id,actor));
    }

    const first = command({type:'attack',card:'9D'});
    const before = record();
    db.exec("CREATE TRIGGER fail BEFORE INSERT ON actions BEGIN SELECT RAISE(ABORT,'test'); END");
    assert.equal((await post('human',first)).status,500);
    assert.deepEqual(before,record());
    await check(0);
    assert.deepEqual(await other.snapshots(),[second]);
    await restart();
    db.exec('DROP TRIGGER fail');
    const b = await subscribe(second.sessionId,{'X-GM-Model':token(model,second.sessionId)});
    const race = [first,command({type:'attack',card:'9H'})];
    const results = await Promise.all(race.map(body=>post('human',body,true)));
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    const accepted = race[results.findIndex(r=>r.status===200)];
    deliveries++;
    await check(1);
    assert.deepEqual(await b.snapshots(),[second]);
    assert.deepEqual(gm.history(second.sessionId,'model',10),[]);
    const original = gm.state(id,'human');
    await restart();
    assert.equal(gm.state(id,'model').state.turn,'model');
    assert.deepEqual((await post('human',accepted)).data,original);
    for (const conflict of [await post('model',accepted),await post('human',{...accepted,action:{type:'take'}})]) {
      assert.equal(conflict.error.code,'REQUEST_ID_REUSED');
      assert.equal(conflict.data,undefined);
    }
    await check(1);
    await move('model',{type:'take'});
    await move('human',{type:'finish'});
    await move('human',{type:'attack',card:'QS'});
    await move('model',{type:'transfer',card:'QH'});
    await restart();
    await move('human',{type:'take'});
    await move('model',{type:'throw_in',card:'QC'});
    await restart();
    await move('model',{type:'finish'});

    const stale = command({type:'take'});
    const trace = [];
    while (gm.state(id,'model').result.status === 'active') {
      assert.ok(trace.length<1000,'Test player stalled: '+JSON.stringify(trace));
      const actor = gm.state(id,'model').state.turn;
      const options = gm.legal(id,actor);
      const action = options.find(a=>a.type==='defend') ?? options[0];
      trace.push(action);
      await move(actor,action);
    }
    await restart();
    const final = gm.state(id,'model');
    const {data:next} = await run('rematch '+id+' --match '+matchId+' --version '+final.version);
    deliveries++;
    await check(0);
    assert.equal((await post('human',stale)).error.code,'MATCH_CONFLICT');
    assert.deepEqual((await post('human',accepted)).data,original);
    assert.deepEqual(gm.state(id,'model'),next);
    assert.deepEqual(gm.history(id,'model',100),[]);
    assert.deepEqual((await subscribe(id,headers.human)).messages[0].data,gm.state(id,'human'));
    await check(0);
  } finally { db.close(); }
});

test('G5-09 migration failure rolls back prior DDL and preserves old rows',async t=>{
  const {dbPath} = await fixture(t);
  const old = new DatabaseSync(dbPath);
  old.exec(readFileSync(new URL('../scripts/migrations/001.sql',import.meta.url),'utf8'));
  old.exec(`PRAGMA user_version=1;
    INSERT INTO sessions VALUES ('original','counter','now');
    ALTER TABLE actions ADD COLUMN events_json TEXT`);
  old.close();
  assert.throws(()=>openStorage(dbPath),/duplicate column/);
  const db = new DatabaseSync(dbPath);
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version,1);
    assert.deepEqual(db.prepare('SELECT * FROM sessions').get().id,'original');
    assert.deepEqual(db.prepare('PRAGMA table_info(sessions)').all().map(r=>r.name),['id','game','created_at']);
    db.exec('PRAGMA user_version=999');
  } finally { db.close(); }
  assert.throws(()=>openStorage(dbPath),/Unsupported/);
});
