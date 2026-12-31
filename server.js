'use strict';
const http=require('node:http');
const {readFile}=require('node:fs/promises');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {readOwner,dir}=require('./account');
const {brief,desks}=require('./news');
const {attachLines}=require('./lines');
const {attachObs}=require('./obs');
const {showPage}=require('./show');

const port=Number(process.env.PORT || 4782);
const site=new URL(process.env.DECK_ORIGIN || 'http://127.0.0.1:'+port);
const secure=site.protocol==='https:';
if(!secure && !['127.0.0.1','localhost'].includes(site.hostname)) throw Error('Public sites require HTTPS.');
const sessionName=secure?'__Host-deck':'deck.local';
const lifetime=12*3600;
const showAssets=new Set(['/show/anton.woff2','/show/permanent-marker.woff2','/show/mic.webp','/show/hot.css']);
const token=()=>randomBytes(32).toString('hex');
const key=process.env.OPENAI_API_KEY;
const fail=(status,message)=>Object.assign(Error(message),{status});
async function body(req) {
  if(req.headers['content-type']?.split(';')[0]!=='application/json') throw fail(415,'Expected JSON');
  let size=0, parts=[];
  for await(const b of req){
    size+=b.length;
    if(size>65536)throw fail(413,'Request too large');
    parts.push(b);
  }
  try {
    const data=JSON.parse(Buffer.concat(parts).toString('utf8'));
    if(data && typeof data==='object' && !Array.isArray(data))return data;
  } catch {}
  throw fail(400,'Invalid request');
}

function createServer(){
  const verify=readOwner();
  const show=showPage();
  const sessions=new Map(),limits=new Map();
  let checking=false, writing=false;
  function limit(id,max,period){
    const now=Date.now();
    for(const [k,v] of limits) if(v.until<=now) limits.delete(k);
    const item=limits.get(id)||{count:0,until:now+period};
    limits.set(id,item);
    if(++item.count>max)throw fail(429,'Too many requests. Try again in a few minutes.');
  }
  function sessionId(req){
    return (req.headers.cookie||'').split(/;\s*/).find(c=>c.startsWith(sessionName+'='))?.slice(sessionName.length+1);
  }
  function signOut(id){
    const owner=sessions.get(id);
    lines.revoke(owner);
    obs.revoke(owner);
    show.revoke(owner);
    sessions.delete(id);
  }
  function expireSessions(){
    for(const [k,entry] of sessions)if(entry.expires<=Date.now())signOut(k);
  }
  const sweep=setInterval(expireSessions,60_000);
  sweep.unref();
  const server=http.createServer(async(req,res)=>{
    const readOnly=req.method==='GET'||req.method==='HEAD';
    const reply=(status,data,headers)=>{
      res.writeHead(status,{...headers,'Content-Length':Buffer.byteLength(data)});
      res.end(req.method==='HEAD'?undefined:data);
    };
    const send=(status,data,type='application/json')=>{
      reply(status,type==='application/json'?JSON.stringify(data):data,{'Content-Type':type+'; charset=utf-8'});
    };
    const cookie=(value,age)=>res.setHeader('Set-Cookie',sessionName+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':''));
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','camera=(), microphone=(self), display-capture=()');
    try{
      if(req.headers.host!==site.host) throw fail(403,'Unexpected host');
      const url=req.url.split('?')[0];
      const nonce=token();
      res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self' blob: "+(secure?"wss:":"ws:")+"//"+site.host+"; media-src 'self' blob:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'nonce-"+nonce+"'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
      const guest=url==='/call'||url==='/call/';
      const logo=url==='/common-joe.png'||url==='/reactivvibeai.png';
      if(guest)res.setHeader('Content-Security-Policy',res.getHeader('Content-Security-Policy')+'; frame-src https://www.youtube-nocookie.com');
      else if(!logo&&!showAssets.has(url)&&url!=='/robots.txt'&&url!=='/sitemap.xml')res.setHeader('X-Robots-Tag','noindex, nofollow');
      const sid=sessionId(req);
      expireSessions();
      const auth=sessions.has(sid);
      if(readOnly){
        if(logo){
          if(url==='/common-joe.png'){
            res.setHeader('Vary','Accept');
            if(req.headers.accept?.includes('image/webp')){
              const small=await readFile(path.join(dir,'common-joe.webp')).catch(()=>null);
              if(small){
                return reply(200,small,{'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'});
              }
            }
          }
          const image=await readFile(path.join(dir,url.slice(1))).catch(()=>null);
          if(!image)return send(404,{error:'No artwork'});
          return reply(200,image,{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'});
        }
        if(url==='/api/lines')return send(200,lines.publicState());
        if(url==='/call-audio.js'||url==='/line-worklet.js'){
          return send(200,await readFile(path.join(__dirname,url.slice(1))),'text/javascript');
        }
        if(url==='/robots.txt')return send(200,'User-agent: *\nAllow: /call\nDisallow: /api/\nDisallow: /line/\nDisallow: /obs\nSitemap: '+site.origin+'/sitemap.xml\n','text/plain');
        if(url==='/sitemap.xml')return send(200,'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+site.origin+'/call</loc></url></urlset>','application/xml');
        if(showAssets.has(url)){
          const asset=await readFile(path.join(__dirname,'public',url.slice(6)));
          return reply(200,asset,{'Content-Type':url.endsWith('.woff2')?'font/woff2':url.endsWith('.css')?'text/css':'image/webp','Cache-Control':'public, max-age=0, must-revalidate'});
        }
        if(url==='/api/show')return send(200,show.state());
        if(url==='/obs'){
          res.setHeader('Permissions-Policy','camera=(), microphone=(), display-capture=()');
          const html=await readFile(path.join(__dirname,'obs.html'),'utf8');
          return send(200,html.replace('<script>','<script nonce="'+nonce+'">'),'text/html');
        }
        if(guest||url==='/'||url==='/index.html'){
          const html=await readFile(path.join(__dirname,guest?'call.html':auth?'index.html':'login.html'),'utf8');
          if(auth&&!guest)res.setHeader('Permissions-Policy','camera=(self), microphone=(self), display-capture=()');
          return send(200,html.replace(/<script(?=>| type="application\/ld\+json")/g,'<script nonce="'+nonce+'"'),'text/html');
        }
      }
      if(req.method==='POST' && req.headers.origin!==site.origin)throw fail(403,'Return to the studio to try again.');
      if(req.method==='POST' && url==='/api/login'){
        const id='login:'+(secure?req.headers['x-real-ip']||'local':'local');
        limit(id,8,5*60e3);
        const {password}=await body(req);
        if(checking)throw fail(429,'Another login is in progress. Try again.');
        checking=true;
        try{
          if(typeof password!=='string'||password.length>256||!await verify(password))throw fail(401,'Incorrect password.');
        }finally{checking=false;}
        limits.delete(id);
        signOut(sid);
        const session=token();
        sessions.set(session,{expires:Date.now()+lifetime*1000});
        cookie(session,lifetime);
        return send(200,{ok:true});
      }
      if(!auth)throw fail(401,'Sign in again. Save any recording before reloading.');
      const active=sessions.get(sid);
      const apiKey=key || active.apiKey;
      if(readOnly && url==='/api/status'){
        const intro=await readFile(path.join(dir,'intro.txt'),'utf8').catch(()=>'');
        return send(200,{writer:!!apiKey,serverKey:!!key,topics:desks,intro});
      }
      if(req.method!=='POST')throw fail(404,'Not found');
      if(url==='/api/logout'){signOut(sid);cookie('',0);return send(200,{ok:true});}
      const data=await body(req);
      if(url==='/api/show'){
        limit('show',60,60000);
        return send(200,show.update(active,data));
      }
      if(url==='/api/writer-key'){
        if(key)throw fail(409,'The server is already configured.');
        if(typeof data.key!=='string'||(data.key&&!/^sk-[a-zA-Z0-9_-]{16,512}$/.test(data.key)))throw fail(400,'Check your OpenAI API key.');
        active.apiKey=data.key;
        return send(200,{writer:!!active.apiKey});
      }
      if(url==='/api/brief'){
        limit('news',12,60e3);
        if(writing)throw fail(409,'A brief is already being prepared.');
        writing=true;
        try{return send(200,await brief(data.topics,Math.min(99,Math.abs(parseInt(data.offset)||0)),data.write===true?apiKey:null));}
        catch{throw fail(503,'No fresh stories from those desks. Try another topic or check your connection.');}
        finally{writing=false;}
      }
      throw fail(404,'Not found');
    }catch(e){send(e.status||500,{error:e.status?e.message:'Studio service unavailable.'});}
  });
  const access={site,limit,session(req){
    expireSessions();
    return sessions.get(sessionId(req));
  }};
  const lines=attachLines(server,access);
  const obs=attachObs(server,access);
  server.once('close',()=>clearInterval(sweep));
  return server;
}
module.exports={createServer};
if(require.main===module)createServer().listen(port,'127.0.0.1',()=>console.log('Radio Deck ready at '+site.origin));
