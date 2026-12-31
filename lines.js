'use strict';

const {WebSocketServer,WebSocket}=require('ws');

// One studio, one active guest. Only the studio receives the waiting list.
// Binary frames are a call ID followed by 20 ms of mono 24 kHz signed PCM.
const FRAME=4+480*2, CAPACITY=12;
function attachLines(server,{site,session,limit}){
  const sockets=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:2048});
  const guests=new Map();
  let host=null,live=null,nextId=0;

  function notify(ws,event){
    if(ws?.readyState!==WebSocket.OPEN)return;
    if(ws.bufferedAmount>65536)return ws.terminate();
    ws.send(JSON.stringify(event));
  }
  function announce(){
    if(!host)return;
    const queue=[];
    for(const ws of guests.values()){
      if(!ws.info||ws===live)continue;
      queue.push(ws.info);
      if(ws.position!==queue.length){
        ws.position=queue.length;
        notify(ws,{type:'waiting',position:ws.position});
      }
    }
    notify(host,{type:'studio',queue,live:live?.info||null});
  }
  function remove(ws,reason){
    if(ws===host){
      host=live=null;
      for(const guest of guests.values())guest.close(4001,'Joe closed the lines.');
      guests.clear();
    }else if(guests.delete(ws.id)){
      if(ws===live)live=null;
      if(ws.info)announce();
    }
    if(reason)ws.close(4000,reason);
  }
  function revoke(owner){
    if(host&&host.owner===owner)remove(host,'Sign in again to open the lines.');
  }
  function publicState(){
    return {open:!!host,full:guests.size>=CAPACITY};
  }
  function clean(s,max){
    if(typeof s!=='string'||s.length>max)return '';
    return s.replace(/[\p{Cc}\p{Cf}]/gu,'').trim();
  }
  function control(ws,msg){
    if(ws===host){
      const guest=guests.get(msg.id);
      if(!guest?.info)return;
      if(msg.type==='take'&&!live){
        live=guest;
        notify(guest,{type:'live',id:guest.id});
        announce();
      }else if(msg.type==='end'){
        remove(guest,guest===live?'Thanks for calling The Hot Hour.':'Joe passed on this call. Thanks for checking in.');
      }
      return;
    }
    if(msg.type!=='join'||ws.info||msg.consent!==true)return remove(ws,'A call request and consent are required.');
    const name=clean(msg.name,32),topic=clean(msg.topic,160);
    if(!name||!topic)return remove(ws,'Enter a short name and topic.');
    ws.info={id:ws.id,name,topic};
    announce();
  }
  function receive(ws,data,binary){
    if(ws!==host&&!guests.has(ws.id))return;
    if(!host||host.owner.expires<=Date.now())return host&&revoke(host.owner);
    const now=Date.now();
    if(now>=ws.reset){ws.reset=now+1000;ws.frames=ws.controls=0;}
    if(!binary){
      if(++ws.controls>12)return remove(ws,'Too many actions.');
      let msg;
      try{msg=JSON.parse(data.toString());}catch{}
      if(!msg||typeof msg.type!=='string')return remove(ws,'Invalid request.');
      return control(ws,msg);
    }
    if(++ws.frames>110||data.length!==FRAME||(ws!==host&&ws!==live))return remove(ws,'Unexpected audio.');
    // Never deliver queued audio to a subsequent caller.
    if(!live||data.readUInt32LE(0)!==live.id)return;
    const peer=ws===host?live:host;
    if(peer.readyState===WebSocket.OPEN&&peer.bufferedAmount<FRAME*6)peer.send(data,{binary:true});
  }
  server.on('upgrade',(req,socket,head)=>{
    if(req.url==='/line/obs'||req.url==='/line/program')return;
    const reject=code=>socket.end('HTTP/1.1 '+code+'\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    const studio=req.url==='/line/host';
    if(req.headers.host!==site.host||req.headers.origin!==site.origin||(!studio&&req.url!=='/line/guest'))return reject('403 Forbidden');
    const owner=studio&&session(req);
    if(studio&&!owner)return reject('401 Unauthorized');
    if(studio&&host)return reject('409 Conflict');
    const address=site.protocol==='https:'?req.headers['x-real-ip']||'unknown':req.socket.remoteAddress;
    if(!studio){
      if(!host||publicState().full)return reject('503 Unavailable');
      try{limit('call:'+address,15,60000);}catch{return reject('429 Too Many Requests');}
      if([...guests.values()].filter(g=>g.address===address).length>=3)return reject('429 Too Many Requests');
    }
    sockets.handleUpgrade(req,socket,head,ws=>{
      ws.address=address;
      ws.pongAt=ws.started=Date.now();
      ws.reset=0;
      ws.on('pong',()=>ws.pongAt=Date.now());
      ws.on('error',()=>ws.terminate());
      ws.on('close',()=>remove(ws));
      ws.on('message',(data,binary)=>receive(ws,data,binary));
      if(studio){
        host=ws;
        ws.owner=owner;
        announce();
      }else{
        ws.id=++nextId;
        guests.set(ws.id,ws);
      }
    });
  });
  const timer=setInterval(()=>{
    const now=Date.now();
    if(host&&host.owner.expires<=now)revoke(host.owner);
    for(const ws of sockets.clients){
      if(ws.readyState!==WebSocket.OPEN)continue;
      if(now-ws.pongAt>19000)ws.terminate();
      else if(ws!==host&&ws!==live&&now-ws.started>(ws.info?30*60000:8000))remove(ws,'Your place expired. Please join again.');
      else ws.ping();
    }
  },8000);
  timer.unref();
  server.once('close',()=>{clearInterval(timer);sockets.close();});
  return {publicState,revoke};
}
module.exports={attachLines};
