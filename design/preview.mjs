// Local visual fixture. No storage, keys, CLI or connection to a game server.
import {createServer} from 'node:http';
import {httpHandler} from '../scripts/transport/http.js';
import {attachLive} from '../scripts/transport/websocket.js';

const port=Number(process.env.PREVIEW_PORT || 47937);
const config={url:'http://127.0.0.1:'+port};
const sessionId='00000000-0000-4000-8000-000000000001';
const snapshot={
  sessionId,matchId:sessionId,version:4,game:'durak',chat:true,stats:{number:2,human:1,model:0},
  state:{hand:['7C','8C','10D','JH','QS','AD'],opponentCount:6,trump:'D',bottom:'KD',
    deckCount:18,transfer:true,turn:'human',phase:'throw_in',table:[
      {id:1,attack:'9C',defense:'9D'},{id:2,attack:'KC',defense:'AC'}]},
  legal:[{type:'finish'},{type:'throw_in',card:'AD'}],result:{status:'active'}
};
const moves = [
  {type:'attack',card:'9C'}, {type:'defend',card:'9D',target:1},
  {type:'throw_in',card:'KC'}, {type:'defend',card:'AC',target:2}
].map((event,i)=>({version:i+1,actor:i%2?'model':'human',events:[event]}));
const getGame=()=>({current(){},state:()=>snapshot,history:()=>moves});
const options={config,bootId:sessionId,access:{viewer:()=> 'human'},getGame};
const handler=httpHandler({...options,key:Buffer.alloc(32)});
const server=createServer((req,res)=>{
  const path=req.url.split('?')[0];
  if(req.method!=='GET'||(!['/','/settings/durak','/s/'+sessionId,'/style.css','/client.js',
    '/api/v1/sessions/'+sessionId,'/api/v1/sessions/'+sessionId+'/history'].includes(path)&&!path.startsWith('/assets/'))){
    res.writeHead(404).end();
    return;
  }
  return handler(req,res);
});
attachLive(server,options);
server.listen(port,'127.0.0.1',()=>console.log(config.url+'/',config.url+'/settings/durak',config.url+'/s/'+sessionId));
