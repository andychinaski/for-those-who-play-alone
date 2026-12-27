import { spawn } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import { json } from 'node:stream/consumers';
import { mkdir, readFile, writeFile, link, unlink, open } from 'node:fs/promises';
import { randomBytes, randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { marker, protocolVersion } from './protocol.js';

export class CommandError extends Error {
  constructor(code,message,exitCode) { super(message); Object.assign(this,{code,exitCode}); }
}
const problem = (code,message,exitCode=1) => new CommandError(code,message,exitCode);
export async function request(config,path,deadline,{body,key,model}={}) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw problem('TIMEOUT','Command timed out',3);
  const signal = AbortSignal.timeout(remaining);
  try {
    const req = httpRequest(config.url + path, {
      method:body === undefined ? 'GET' : 'POST',
      headers:{
        ...(body && {'Content-Type':'application/json'}),
        ...(key && {'X-GM-Control':key.toString('hex')}),
        ...(model && {'X-GM-Model':model})
      },
      signal
    });
    const res = await new Promise((resolve,reject) => {
      req.once('response',resolve);
      req.once('error',reject);
      req.end(JSON.stringify(body));
    });
    return {status:res.statusCode, result:await json(res)};
  } catch (err) {
    if (signal.aborted) throw problem('TIMEOUT','Server did not respond',3);
    if (err.code === 'ECONNREFUSED') throw problem('SERVER_UNAVAILABLE','Server is unavailable',3);
    if (!path.startsWith('/api/v1/status?')) throw problem('SERVER_UNAVAILABLE','Could not read server response',3);
    throw Object.assign(problem('PORT_IN_USE','Could not verify the service on this port',4),{cause:err});
  }
}
async function installFile(dir,name,contents) {
  const target = join(dir,name);
  const temporary = join(dir,'.' + name + '-' + randomUUID());
  try {
    await writeFile(temporary,contents,{flag:'wx',mode:0o600});
    try { await link(temporary,target); }
    catch (err) { if (err.code !== 'EEXIST') throw err; }
  } finally { await unlink(temporary).catch(() => {}); }
  return readFile(target);
}
export async function readKey(config) {
  const key = await readFile(join(config.dataDir,'control.key')).catch(err => {
    if (err.code !== 'ENOENT') throw err;
  });
  if (key && key.length !== 32) throw problem('INVALID_CONTROL_KEY','Invalid control key');
  return key;
}
export async function probe(config,key,deadline) {
  const nonce = randomBytes(32).toString('hex');
  let res;
  try { res = await request(config,'/api/v1/status?nonce=' + nonce,deadline); }
  catch (err) { if (err.code === 'SERVER_UNAVAILABLE') return null; throw err; }
  const body = res.result;
  const status = body?.data;
  if (res.status === 503 && body?.error?.code === 'UNAVAILABLE') return {pending:true};
  if (status?.marker === marker && status.protocolVersion === protocolVersion &&
      key && typeof status.bootId === 'string' && typeof status.proof === 'string' && /^[a-f0-9]{64}$/.test(status.proof)) {
    const proof = createHmac('sha256',key).update(nonce + status.bootId).digest();
    if (timingSafeEqual(proof,Buffer.from(status.proof,'hex'))) {
      const {proof:_,marker:__,...verified} = status;
      return verified;
    }
  }
  throw problem('PORT_IN_USE','Port is occupied by a different service',4);
}
export async function lifecycle(command,config,deadline) {
  let key;
  if (command === 'start') {
    await mkdir(config.dataDir,{recursive:true});
    const port = await installFile(config.dataDir,'port',String(config.port));
    if (port.toString() !== String(config.port))
      throw problem('PORT_MISMATCH','Data directory is assigned to another port',4);
    for (const name of ['control.key','model.key'])
      await installFile(config.dataDir,name,randomBytes(32));
  }
  key = await readKey(config);
  let current = await probe(config,key,deadline);
  if (command === 'status' || command === 'stop') {
    if (current?.pending) throw problem('UNAVAILABLE','Server is transitioning',3);
    if (command === 'status') return current ?? {running:false,url:config.url};
    if (!current) return {running:false,alreadyStopped:true};
    const {result} = await request(config,'/api/v1/stop',deadline,{body:{},key});
    if (!result.ok) throw problem(result.error.code,result.error.message,4);
    while (Date.now() < deadline) {
      try {
        if (!(await probe(config,key,deadline))) return result.data;
      } catch (err) {
        // A closing listener can reset the first probe before refusing connections.
        if (err.code !== 'PORT_IN_USE') throw err;
      }
      await delay(50);
    }
    throw problem('TIMEOUT','Port did not close in time',3);
  }
  if (current && !current.pending) return {...current,reused:true};
  let child, spawnError, exitCode;
  if (!current) {
    const log = await open(join(config.dataDir,'server.log'),'a');
    try {
      const sqliteFlags = process.allowedNodeEnvironmentFlags.has('--experimental-sqlite')
        ? ['--experimental-sqlite'] : [];
      child = spawn(process.execPath,[...sqliteFlags,fileURLToPath(new URL('../server.js',import.meta.url))], {
        detached:true,windowsHide:true,shell:false,stdio:['ignore',log.fd,log.fd]
      });
      child.once('error', err => { spawnError = err; });
      child.once('exit', code => { exitCode = code; });
      child.unref();
    } finally { await log.close(); }
  }
  while (Date.now() < deadline) {
    try { current = await probe(config,key,deadline); }
    catch (err) {
      // A child failing initialization may close the listener before replying.
      if (!child || exitCode === 98 || err.cause?.code !== 'ECONNRESET') throw err;
      current = null;
    }
    if (current && !current.pending) return {...current,reused:current.pid !== child?.pid};
    if (spawnError || exitCode !== undefined && exitCode !== 98)
      throw problem('START_FAILED','Server failed to start. See server.log');
    await delay(50);
  }
  throw problem('TIMEOUT','Server did not become ready. See server.log',3);
}
