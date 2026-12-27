import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { token } from './core/access.js';
import { loadConfig } from './core/config.js';
import { uuid, version } from './core/protocol.js';
import { CommandError, lifecycle, probe, readKey, request } from './core/lifecycle.js';

const help = [
  'help | start | status (includes appVersion) | stop | games | sessions',
  'create GAME [--settings JSON] [--chat true|false] [--request-id R]',
  'durak: settings {"transfer":true}, attack|throw_in|transfer {"card":"9H"}, defend {"card":"QH","target":1}, take|finish',
  'durak batches: attack|throw_in {"cards":["9H","9D"]}, defend {"defenses":[{"card":"QH","target":1},{"card":"KD","target":2}]}',
  'battleship: settings {"first":"human|model|random","repeat":true}, fire {"cell":"Б4"}',
  'ticTacToe: settings {"sign":"X|O|random","difficulty":"easy|normal|perfect"}, mark {"cell":"B2"}',
  'minesweeper and solitaire: solo games, start in browser settings',
  'chess: settings {"color":"white|black|random"}, move {"uci":"e2e4"}',
  'state S | legal S | history S [--limit 1..100]',
  'action S TYPE [--params JSON] --match M --version N [--request-id R]',
  'relay S TYPE [--params JSON] --match M --version N [--request-id R] (public human move in chat mode)',
  'rematch S --match M --version N [--request-id R]'
];
const invalid = message => new CommandError('INVALID_ARGUMENT',message,2);
let requestId;
async function main([command = 'help', ...args]) {
  const positional = {help:0,start:0,status:0,stop:0,games:0,sessions:0,create:1,state:1,legal:1,history:1,action:2,relay:2,rematch:1};
  if (!Object.hasOwn(positional,command)) throw new CommandError('UNKNOWN_COMMAND','Unknown command',2);
  const arity = positional[command];
  if (args.length < arity || args.slice(0,arity).some(arg => arg.startsWith('--')))
    throw invalid('Missing positional arguments');
  const move = ['action','relay'].includes(command);
  const matchChange = move || command === 'rematch';
  const change = command === 'create' || matchChange;
  const flags = new Map();
  for (let i = arity; i < args.length; i += 2) {
    const name = args[i], value = args[i+1];
    if (!(change && name === '--request-id' || matchChange && ['--match','--version'].includes(name) ||
          move && name === '--params' || command === 'create' && ['--settings','--chat'].includes(name) ||
          command === 'history' && name === '--limit') ||
         flags.has(name) || !value) throw invalid('Invalid options');
    flags.set(name,value);
  }
  if (command === 'help') return {ok:true,data:help};
  const sessionId = args[0]?.toLowerCase();
  if (arity && command !== 'create' && !uuid.test(sessionId)) throw invalid('Invalid session ID');
  function option(name) {
    let value;
    try { value = JSON.parse(flags.get(name) ?? '{}'); } catch { throw invalid('Invalid JSON'); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('Expected JSON object');
    return value;
  }
  const limit = flags.get('--limit') ?? '20';
  if (!/^(100|[1-9]\d?)$/.test(limit)) throw invalid('Invalid limit');
  if (flags.has('--chat') && !['true','false'].includes(flags.get('--chat'))) throw invalid('Invalid chat mode');
  const matchId = flags.get('--match');
  const rawVersion = flags.get('--version');
  if (matchChange && (!uuid.test(matchId ?? '') || !/^\d+$/.test(rawVersion ?? '') || !version(Number(rawVersion))))
    throw invalid('Expected --match UUID and --version INTEGER');
  if (change) {
    requestId = flags.get('--request-id') ?? randomUUID();
    if (!uuid.test(requestId)) { requestId = undefined; throw invalid('Invalid request ID'); }
  }
  let config;
  try { config = loadConfig(); } catch (err) { throw invalid(err.message); }
  const deadline = Date.now() + config.timeout;
  if (['start','status','stop'].includes(command)) return {ok:true,data:await lifecycle(command,config,deadline)};
  const sessions = '/api/v1/sessions';
  const base = sessions + '/' + sessionId;
  const path = {games:'/api/v1/games',sessions,create:sessions,state:base,action:base+'/actions',
    relay:base+'/relay',rematch:base+'/rematch',legal:base+'/legal',history:base+'/history?limit='+limit}[command];
  let body;
  if (change) {
    body = command === 'create' ? {requestId,game:args[0]} :
      {requestId,matchId,expectedVersion:Number(rawVersion)};
    if (flags.has('--settings')) body.settings = option('--settings');
    if (flags.has('--chat')) body.chat = flags.get('--chat') === 'true';
    if (move) {
      const params = option('--params');
      if (Object.hasOwn(params,'type')) throw invalid('Duplicate action type');
      body.action = {type:args[1],...params};
    }
  }
  const key = await readKey(config);
  const server = await probe(config,key,deadline);
  if (!server?.running) throw new CommandError('SERVER_UNAVAILABLE','Server is unavailable',3);
  const model = arity ? token(await readFile(join(config.dataDir,'model.key')),command === 'create' ? 'create' : sessionId) : undefined;
  const {status,result} = await request(config,path,deadline,{body,key:command === 'create' ? key : undefined,model});
  if (!result.ok) process.exitCode = status === 503 ? 3 : status >= 500 ? 1 : 4;
  return result;
}
let result;
try { result = await main(process.argv.slice(2)); }
catch (err) {
  process.exitCode = err.exitCode ?? 1;
  result = {ok:false,error:{code:err instanceof CommandError ? err.code : 'LOCAL_ERROR',
    message:err instanceof CommandError ? err.message : 'Local operation failed. Check data directory and permissions.'}};
}
if (requestId && !result.requestId) result.requestId = requestId;
process.stdout.write(JSON.stringify(result) + '\n');
