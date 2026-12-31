'use strict';
const {WebSocketServer,WebSocket}=require('ws');
const {timingSafeEqual}=require('node:crypto');

// Match a signed-in studio to one private OBS source. Only SDP and ICE
// negotiation use this service. Audio and video flow between the two peers.
function attachObs(server,{site,session,limit}){
  const sockets=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:32768});
  let deck=null,source=null;
  function send(ws,msg){
    if(ws?.readyState!==WebSocket.OPEN)return;
    if(ws.bufferedAmount>131072)return ws.terminate();
    ws.send(JSON.stringify(msg));
  }
  function drop(ws){
    if(ws===deck){
      deck=null;
      source?.terminate();
      source=null;
    }else if(ws===source){
      source=null;
      send(deck,{type:'left'});
    }
  }
  function message(ws,raw,binary){
    if(binary||++ws.count>100)return ws.terminate();
    let msg;
    try{msg=JSON.parse(raw);}catch{return ws.terminate();}
    if(!ws.paired){
      if(typeof msg?.pair!=='string'||!/^[a-f0-9]{64}$/.test(msg.pair))return ws.terminate();
      if(ws.owner){
        if(deck||!ws.valid())return ws.close(4001,'Studio busy');
        deck=ws;
        ws.key=Buffer.from(msg.pair,'hex');
        send(ws,{type:'waiting'});
      }else{
        if(!deck||source||!timingSafeEqual(deck.key,Buffer.from(msg.pair,'hex')))return ws.close(4002,'Waiting');
        source=ws;
        send(deck,{type:'ready'});
      }
      ws.paired=true;
      return;
    }
    if(!deck||!source||(ws!==deck&&ws!==source))return;
    if(msg?.type==='ice'&&typeof msg.candidate?.candidate==='string'){
      send(ws===deck?source:deck,{type:'ice',candidate:msg.candidate});
    }else if(msg?.type===(ws===deck?'offer':'answer')&&typeof msg.sdp==='string'){
      send(ws===deck?source:deck,{type:msg.type,sdp:msg.sdp});
    }else ws.terminate();
  }
  server.on('upgrade',(req,socket,head)=>{
    if(req.url!=='/line/obs'&&req.url!=='/line/program')return;
    const reject=()=>socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    if(req.headers.host!==site.host||req.headers.origin!==site.origin)return reject();
    const host=req.url==='/line/program';
    const owner=host&&session(req);
    if(host&&!owner)return reject();
    const addr=site.protocol==='https:'?req.headers['x-real-ip']||'local':socket.remoteAddress;
    try{limit('obs:'+addr,50,60000);}catch{return reject();}
    if(sockets.clients.size>=24)return reject();
    sockets.handleUpgrade(req,socket,head,ws=>{
      ws.owner=owner;
      ws.valid=()=>session(req)===owner;
      ws.count=0;ws.last=ws.opened=Date.now();
      ws.on('message',(raw,binary)=>message(ws,raw,binary));
      ws.on('pong',()=>ws.last=Date.now());
      ws.on('error',()=>ws.terminate());
      ws.on('close',()=>drop(ws));
    });
  });
  const timer=setInterval(()=>{
    for(const ws of sockets.clients){
      ws.count=0;
      if((!ws.paired&&Date.now()-ws.opened>6000)||Date.now()-ws.last>24000||(ws.owner&&!ws.valid()))ws.terminate();
      else if(ws.readyState===WebSocket.OPEN)ws.ping();
    }
  },8000);
  timer.unref();
  server.once('close',()=>{clearInterval(timer);sockets.close();});
  return {revoke(owner){if(owner&&deck?.owner===owner)deck.terminate();}};
}
module.exports={attachObs};
