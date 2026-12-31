'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {randomBytes}=require('node:crypto');
const {once}=require('node:events');
const WebSocket=require('ws');
const puppeteer=require('puppeteer-core');
const {executablePath}=require('./browser-test');
const port=process.env.PORT=String(Number(process.env.TEST_PORT)||14883);
const url=process.env.DECK_ORIGIN='http://127.0.0.1:'+port;
const dir=process.env.DECK_HOME=fs.mkdtempSync(path.join(os.tmpdir(),'deck-calls-'));
const password=randomBytes(20).toString('hex');
const {createOwner}=require('./account');
const {createServer}=require('./server');
const wait=n=>new Promise(resolve=>setTimeout(resolve,n));

async function checkHeaders(route,status,indexable,headers={}){
  const get=await fetch(url+route,{headers});
  const head=await fetch(url+route,{method:'HEAD',headers});
  const body=Buffer.from(await get.arrayBuffer());
  for(const response of [get,head]){
    assert.equal(response.status,status,route);
    assert.equal(response.headers.get('x-robots-tag'),indexable?null:'noindex, nofollow',route);
    assert.equal(response.headers.get('content-length'),String(body.length),route);
  }
  for(const key of ['content-type','cache-control','permissions-policy','vary'])
    assert.equal(head.headers.get(key),get.headers.get(key),route+' '+key);
  assert.equal((await head.arrayBuffer()).byteLength,0,route);
  return body.toString('utf8');
}

async function rejectHandshake(role,origin,status){
  const ws=new WebSocket(url.replace('http','ws')+'/line/'+role,{origin});
  const [,res]=await once(ws,'unexpected-response');
  res.resume();ws.terminate();ws.on('error',()=>{});
  assert.equal(res.statusCode,status);
}
async function join(page,name,topic){
  await page.waitForSelector('#request:not([hidden])');
  await page.type('#name',name);
  await page.type('#topic',topic);
  await page.click('#consent');
  await page.click('#join');
  await page.waitForFunction(()=>active?.stream&&document.querySelector('#badge').textContent.includes('#'));
}
async function test(){
  await createOwner(password);
  const server=createServer();
  let browser,host,guest;
  await new Promise(r=>server.listen(port,'127.0.0.1',r));
  const errors=[];
  const lines=async()=>await(await fetch(url+'/api/lines')).json();
  try{
    assert.deepEqual(await lines(),{open:false,full:false});
    await rejectHandshake('guest',url,503);
    await rejectHandshake('host',url,401);
    await rejectHandshake('guest','https://example.com',403);
    for(const route of ['/call','/call/']){
      const html=await checkHeaders(route,200,true);
      assert(!html.includes('__deck')&&!html.includes('sessionKey'));
      const series=JSON.parse(html.match(/<script nonce="[^"]+" type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      assert.equal(series['@type'],'RadioSeries');
      assert.equal(series.url,'https://radio.common-joe.com/call');
      assert(html.includes('<link rel="canonical" href="'+series.url+'">'));
      assert(html.includes('<meta property="og:image" content="'+series.image+'">'));
    }
    for(const route of ['/show/mic.webp','/show/hot.css','/show/anton.woff2','/show/permanent-marker.woff2'])
      await checkHeaders(route,200,true);
    assert((await checkHeaders('/robots.txt',200,true)).includes('Sitemap: '+url+'/sitemap.xml'));
    const sitemap=await checkHeaders('/sitemap.xml',200,true);
    assert.deepEqual(sitemap.match(/<loc>.*?<\/loc>/g),['<loc>'+url+'/call</loc>']);
    for(const route of ['/','/index.html'])assert.match(await checkHeaders(route,200,false),/Studio sign in/);
    for(const route of ['/obs','/api/lines','/api/show'])await checkHeaders(route,200,false);
    await checkHeaders('/api/status',401,false);
    browser=await puppeteer.launch({executablePath,headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-renderer-backgrounding']});
    host=await browser.newPage();
    guest=await (await browser.createBrowserContext()).newPage();
    for(const page of [host,guest]){
      page.setDefaultTimeout(9000);
      page.on('pageerror',e=>errors.push(e.message));
    }
    await host.setViewport({width:1366,height:768});
    await host.goto(url);
    await host.type('#password',password);
    await Promise.all([host.waitForNavigation(),host.click('form button')]);
    await host.waitForFunction(()=>window.__deck?.S.micReady);
    const owner={Cookie:(await host.cookies()).map(c=>c.name+'='+c.value).join('; ')};
    assert.match(await checkHeaders('/',200,false,owner),/__deck/);
    await checkHeaders('/api/status',200,false,owner);
    console.log('GET and HEAD agree on public show metadata, assets and private studio access.');
    await host.click('#muteBtn');
    await host.click('#lineToggle');
    await host.waitForSelector('#lineToggle[aria-pressed=true]');
    assert.deepEqual(await lines(),{open:true,full:false});
    await guest.goto(url+'/call/');
    await guest.waitForSelector('#request:not([hidden])');
    assert.equal(await guest.evaluate(async()=>(await fetch('/api/status')).status),401);
    for(const width of [1440,1024,810,768,390,360,320]){
      await guest.setViewport({width,height:830});
      assert(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Caller overflow at '+width);
    }
    await guest.click('#join');
    assert(await guest.evaluate(()=>!active));
    await join(guest,'Guest <A>','Can a listener hear their own voice?');
    await host.waitForSelector('.request');
    assert.equal(await host.$eval('.request b',el=>el.textContent),'Guest <A>');
    assert(await guest.evaluate(()=>!active.line.node));
    assert(await host.evaluate(()=>document.querySelector('#liveGuest').hidden));
    const second=new WebSocket(url.replace('http','ws')+'/line/guest',{origin:url});
    await once(second,'open');
    second.send(JSON.stringify({type:'join',name:'Pat',topic:'Second request',consent:true}));
    const [queued]=await once(second,'message');
    assert.deepEqual(JSON.parse(queued),{type:'waiting',position:2});
    await host.waitForSelector('.request:nth-child(2)');
    const passed=once(second,'close',{signal:AbortSignal.timeout(4000)});
    await host.click('.request:nth-child(2) button:last-child');
    await passed;
    const noConsent=new WebSocket(url.replace('http','ws')+'/line/guest',{origin:url});
    await once(noConsent,'open');
    noConsent.send(JSON.stringify({type:'join',name:'Lee',topic:'Hello',consent:false}));
    assert.equal((await once(noConsent,'close'))[0],4000);
    console.log('Private studio, same-origin checks, opt-in, isolated queue, pass and responsive caller page passed.');
    await host.click('.request .hot');
    await guest.waitForSelector('#badge.live');
    // Joe is muted, so his recorder should contain only the guest's test mic.
    await guest.evaluate(()=>{
      window.remote=active.ctx.createAnalyser();
      active.line.node.connect(remote);
      window.peak=()=>{const data=new Float32Array(remote.fftSize);remote.getFloatTimeDomainData(data);return data.some(n=>Math.abs(n)>.005);};
    });
    await host.click('#recBtn');
    await host.waitForFunction(()=>{
      const S=window.__deck.S;
      S.callerMeter.getFloatTimeDomainData(S.callerBuf);
      return S.callerBuf.some(v=>Math.abs(v)>.01);
    },{polling:15});
    assert.equal(await guest.evaluate(async()=>{
      for(let i=0;i<85;i++){
        if(peak())return true;
        await new Promise(r=>setTimeout(r,15));
      }
      return false;
    }),false,'Caller heard their return');
    await host.click('#recBtn');
    await host.waitForFunction(()=>window.__deck.S.recordings[0]?.saved);
    const peak=await host.evaluate(async()=>{
      const S=window.__deck.S;
      const b=await S.ctx.decodeAudioData(await S.recordings[0].blob.arrayBuffer());
      return b.getChannelData(0).reduce((m,v)=>Math.max(m,Math.abs(v)),0);
    });
    assert(peak>.005,'Caller not present in recorded mix');
    await guest.click('#mute');
    await wait(500);
    assert(await host.evaluate(async()=>{
      const S=window.__deck.S;
      for(let i=0;i<65;i++){
        S.callerMeter.getFloatTimeDomainData(S.callerBuf);
        if(S.callerBuf.some(v=>Math.abs(v)>.002))return false;
        await new Promise(r=>setTimeout(r,20));
      }
      return true;
    }),'Guest mute failed');
    await host.click('.pad[data-i="5"]');
    await guest.waitForFunction(()=>peak(),{polling:15});
    await host.click('#stopPads');await wait(450);
    await host.click('#muteBtn');
    await guest.waitForFunction(()=>peak(),{polling:15});
    await host.click('#hangup');
    await guest.waitForFunction(()=>!active);
    await host.waitForSelector('#liveGuest[hidden]');
    assert((await lines()).open);
    console.log('Two-way audio, caller in the recording, mix-minus, mute, pads and hangup passed.');
    await join(guest,'Ace','One more question');
    await guest.evaluate(()=>{window.oldTrack=active.stream.getAudioTracks()[0];});
    await guest.click('#leave');
    assert(await guest.evaluate(()=>oldTrack.readyState==='ended'));
    await host.waitForFunction(()=>!document.querySelector('.request'));
    await join(guest,'Ace','Last call');
    await guest.evaluate(()=>{window.track=active.stream.getAudioTracks()[0];});
    await host.evaluate(async()=>{await fetch('/api/logout',{method:'POST'});});
    await guest.waitForFunction(()=>!active&&track.readyState==='ended');
    assert.deepEqual(await lines(),{open:false,full:false});
    assert.deepEqual(errors,[]);
    console.log('Guest departure and forced shutdown on session revocation passed.');
  }catch(e){
    console.error(errors);
    if(guest)console.error(await guest.evaluate(()=>document.body.innerText.slice(-400)).catch(()=>null));
    throw e;
  }finally{
    if(browser)await browser.close();
    server.closeAllConnections();server.close();
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{
  if(fs.existsSync(path.join(dir,'owner.json')))fs.unlinkSync(path.join(dir,'owner.json'));
  fs.rmdirSync(dir);
});
