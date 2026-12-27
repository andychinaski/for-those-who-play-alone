import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { bundle } from '../tools/bundle.js';
import { fixture } from './fixture.js';

test('G6-01/02 standalone skill, read-only resources, loopback only, restart and upgrade',async t=>{
  const dir = mkdtempSync(join(tmpdir(),'Offline skill '));
  const root = join(dir,'play-alone');
  const cli = join(root,'scripts','cli.js');
  const {run,env,url} = await fixture(t,null,cli);
  t.after(()=>rmSync(dir,{recursive:true,maxRetries:10}));
  bundle(root);
  const files = readdirSync(root,{recursive:true});
  for (const required of ['SKILL.md','licenses/vue.txt','node_modules/ws/LICENSE','dist/client.js'])
    assert.ok(files.includes(join(...required.split('/'))),required);
  assert.ok(!files.some(name=>/runtime|\.key$|\.sqlite|\.log$|counter|duel|tests/i.test(name)));
  assert.doesNotMatch(readFileSync(join(root,'dist/client.js'),'utf8'),/Счётчик|Дуэль|human-canary/);
  const parent = env.GM_DATA_DIR;
  const data = join(parent,'data');
  env.GM_DATA_DIR = data;
  const guard = join(dir,'local.cjs');
  writeFileSync(guard,`
    const net = require('node:net');
    const original = net.Socket.prototype.connect;
    net.Socket.prototype.connect = function(...args) {
      const options = Array.isArray(args[0]) ? args[0][0] : args[0];
      if (options.host !== '127.0.0.1') throw Error('External connection');
      return original.apply(this,args);
    };
    if (process.permission.has('fs.write',process.argv[1])) throw Error('Writable resources');
  `);
  const flag = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission';
  env.NODE_OPTIONS = flag+' --allow-child-process --allow-fs-read=* --allow-fs-write="'+
    parent.replaceAll('\\','/')+'" --require="'+guard.replaceAll('\\','/')+'"';
  assert.equal((await run('status')).data.running,false);
  const first = (await run('start')).data;
  assert.deepEqual((await run('games')).data,['durak','battleship','chess','ticTacToe','minesweeper','solitaire']);
  const game = (await run('create durak --chat true')).data;
  const state = await fetch(game.viewUrl);
  assert.equal(state.status,200);
  assert.match(await state.text(),/client.js/);
  assert.equal((await fetch(url+'/client.js')).status,200);
  const {sessionId:id,matchId} = game;
  assert.deepEqual(readdirSync(data).filter(name=>name.endsWith('.key')).sort(),['control.key','model.key']);
  const actor = game.state.turn;
  const card = actor === 'model' ? game.state.hand[0] :
    (await (await fetch(url+'/api/v1/sessions/'+id)).json()).data.state.hand[0];
  const cmd = actor === 'model' ? 'action' : 'relay';
  await run(cmd+' '+id+' attack --params '+JSON.stringify({card})+' --match '+matchId+' --version 0');
  const saved = (await run('state '+id)).data;
  assert.equal(saved.version,1);
  await run('stop');
  bundle(root);
  const manifest = join(root,'package.json');
  writeFileSync(manifest,JSON.stringify({...JSON.parse(readFileSync(manifest)),version:'test-upgrade'}));
  const next = (await run('start')).data;
  assert.notEqual(first.bootId,next.bootId);
  assert.equal(next.appVersion,'test-upgrade');
  assert.deepEqual((await run('state '+id)).data,saved);
  const rematch = (await run('rematch '+id+' --match '+matchId+' --version 1')).data;
  assert.notEqual(rematch.matchId,matchId);
  assert.equal(rematch.version,0);
  await run('stop');
  const foreign = createServer((req,res)=>res.end('occupied'));
  const busy = await fixture(t,foreign,cli);
  assert.equal((await busy.run('start',4)).error.code,'PORT_IN_USE');
});
