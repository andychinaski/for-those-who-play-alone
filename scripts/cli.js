import { randomUUID } from 'node:crypto';
import { loadConfig } from './core/config.js';
import { uuid, version } from './core/protocol.js';
import { CommandError, lifecycle, probe, readKey, request } from './core/lifecycle.js';

const help = [
  'help | start | status | stop | games | sessions',
  'create counter [--request-id R]', 'state S',
  'action S increment --match M --version N [--request-id R]',
  'rematch S --match M --version N [--request-id R]'
];
const invalid = message => new CommandError('INVALID_ARGUMENT',message,2);
let requestId;
async function main([command = 'help', ...args]) {
  const positional = {help:0,start:0,status:0,stop:0,games:0,sessions:0,create:1,state:1,action:2,rematch:1};
  if (!Object.hasOwn(positional,command)) throw new CommandError('UNKNOWN_COMMAND','Unknown command',2);
  const arity = positional[command];
  if (args.length < arity || args.slice(0,arity).some(arg => arg.startsWith('--')))
    throw invalid('Missing positional arguments');
  const change = ['create','action','rematch'].includes(command);
  const matchChange = ['action','rematch'].includes(command);
  const flags = new Map();
  for (let i = arity; i < args.length; i += 2) {
    const name = args[i], value = args[i+1];
    if (!(change && name === '--request-id' || matchChange && ['--match','--version'].includes(name)) ||
         flags.has(name) || !value) throw invalid('Invalid options');
    flags.set(name,value);
  }
  if (command === 'help') return {ok:true,data:help};
  const sessionId = args[0];
  if ((matchChange || command === 'state') && !uuid.test(sessionId)) throw invalid('Invalid session ID');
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
  const path = {games:'/api/v1/games',sessions,create:sessions,state:base,action:base+'/actions',rematch:base+'/rematch'}[command];
  const key = await readKey(config);
  const server = await probe(config,key,deadline);
  if (!server?.running) throw new CommandError('SERVER_UNAVAILABLE','Server is unavailable',3);
  let body;
  if (change) {
    body = command === 'create' ? {requestId,game:args[0]} :
      {requestId,matchId,expectedVersion:Number(rawVersion)};
    if (command === 'action') body.action = {type:args[1]};
  }
  const {status,result} = await request(config,path,deadline,{body,key});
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
