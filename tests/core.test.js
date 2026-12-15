import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openStorage } from '../scripts/core/storage.js';
import { GameMaster } from '../scripts/core/game-master.js';
import * as counter from './counter.js';

test('counter accepts only safe increments', () => {
  assert.deepEqual(counter.init(), {value:0});
  assert.equal(counter.validateAction({value:0}, 'public', {type:'increment'}), true);
  assert.equal(counter.validateAction({value:Number.MAX_SAFE_INTEGER}, 'public', {type:'increment'}), false);
  assert.equal(counter.validateAction({value:0}, 'public', {type:'other'}), false);
  assert.deepEqual(counter.applyAction({value:0}).state, {value:1});
});
test('atomic changes, replay, conflicts and rematch', () => {
  const db = openStorage(':memory:'); let events = 0;
  try {
    const gm = new GameMaster(db, 'http://localhost:47864', () => events++, {counter});
    const created = gm.change('create', null, {game:'counter', requestId:randomUUID()}, 'model').data;
    const requestId = randomUUID(), body = {requestId, matchId:created.matchId, expectedVersion:0, action:{type:'increment'}};
    const first = gm.change('action', created.sessionId, body, 'model');
    assert.equal(first.data.state.value, 1);
    assert.deepEqual(gm.change('action', created.sessionId, body, 'model').data, first.data);
    assert.equal(events, 2);
    assert.throws(() => gm.change('action', created.sessionId, {...body, action:{type:'other'}},'model'), {code:'REQUEST_ID_REUSED'});
    assert.throws(() => gm.change('action', created.sessionId, {...body, requestId:randomUUID()},'model'), {code:'VERSION_CONFLICT'});
    const next = gm.change('rematch', created.sessionId, {requestId:randomUUID(), matchId:created.matchId, expectedVersion:1},'model').data;
    assert.notEqual(next.matchId, created.matchId);
    assert.equal(next.version, 0);
    assert.throws(() => gm.change('action', created.sessionId, {...body, requestId:randomUUID()},'model'), {code:'MATCH_CONFLICT'});
    assert.equal(db.prepare('SELECT count(*) n FROM actions').get().n, 1);
  } finally { db.close(); }
});

test('failed write rolls back snapshot and request', () => {
  const db = openStorage(':memory:'); let events = 0;
  try {
    const gm = new GameMaster(db, 'http://localhost:47864', () => events++, {counter});
    const created = gm.change('create', null, {game:'counter', requestId:randomUUID()}, 'model').data;
    db.exec("CREATE TRIGGER reject_action BEFORE INSERT ON actions BEGIN SELECT RAISE(ABORT, 'injected failure'); END");
    const requestId = randomUUID();
    assert.throws(() => gm.change('action', created.sessionId, {requestId, matchId:created.matchId, expectedVersion:0, action:{type:'increment'}},'model'));
    assert.equal(gm.state(created.sessionId,'model').version, 0);
    assert.equal(db.prepare('SELECT count(*) n FROM requests WHERE id=?').get(requestId).n, 0);
    assert.equal(events, 1);
  } finally { db.close(); }
});

test('database survives reopening and rejects newer schema', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'g1-storage-'));
  try {
    const path = join(dir, 'game.sqlite');
    let db = openStorage(path);
    const gm = new GameMaster(db, 'http://localhost:47864', undefined, {counter});
    const session = gm.change('create', null, {game:'counter', requestId:randomUUID()}, 'model').data;
    gm.change('action', session.sessionId, {requestId:randomUUID(), matchId:session.matchId, expectedVersion:0, action:{type:'increment'}},'model');
    db.close();
    db = openStorage(path);
    assert.equal(new GameMaster(db, 'http://localhost:47864', undefined, {counter}).state(session.sessionId,'model').state.value, 1);
    db.exec('PRAGMA user_version=999'); db.close();
    assert.throws(() => openStorage(path), /Unsupported database schema version/);
  } finally { rmSync(dir, {recursive:true, force:true}); }
});
