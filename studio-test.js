'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const puppeteer=require('puppeteer-core');
const {executablePath}=require('./browser-test');
const port=Number(process.env.TEST_PORT)||14782;
const url='http://127.0.0.1:'+port;
process.env.PORT=port;
process.env.DECK_ORIGIN=url;
delete process.env.OPENAI_API_KEY;
const dir=process.env.DECK_HOME=fs.mkdtempSync(path.join(os.tmpdir(),'deck-tests-'));
const {createOwner}=require('./account');
const {createServer}=require('./server');
const {parseFeed,feeds}=require('./news');
const wait=t=>new Promise(r=>setTimeout(r,t));
const password=crypto.randomBytes(24).toString('hex');
async function test(){
  const item=(date,link)=>'<item><title><![CDATA[Story &amp; topic]]></title><description>Desk</description><link>'+link+'</link><pubDate>'+new Date(date).toUTCString()+'</pubDate></item>';
  const good='https://www.theguardian.com/news/test';
  const xml=item(Date.now(),good)+item(Date.now()-49*3600000,good)+item(Date.now(),'https://example.com/unknown')+item(Date.now()+8e6,good);
  const entries=parseFeed(xml,feeds[0]);
  assert.equal(entries.length,1);assert.equal(entries[0].title,'Story & topic');
  await createOwner(password);
  fs.writeFileSync(path.join(dir,'intro.txt'),('Test script paragraph for timing.\n\n').repeat(15));
  const server=createServer();let browser;
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  try{
    for(const route of ['/api/status','/api/call','/api/brief','/server.js','/owner.json','/.env']){
      assert.equal((await fetch(url+route)).status,401,route);
    }
    for(const route of ['/','/index.html']){
      const page=await (await fetch(url+route)).text();
      assert(page.includes('Studio sign in')&&!page.includes('__deck'));
    }
    const login=(pass,origin)=>fetch(url+'/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({password:pass})});
    assert.equal((await login(password,'https://example.com')).status,403);
    assert.equal((await login('incorrect',url)).status,401);
    browser=await puppeteer.launch({executablePath,headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']});
    const page=await browser.newPage();page.setDefaultTimeout(8000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.setViewport({width:1366,height:820});
    await page.goto(url);
    await page.screenshot({path:'login.png'});
    await page.type('#password',password);
    await Promise.all([page.waitForNavigation(),page.click('form button')]);
    const savedCookie=(await page.cookies())[0];
    assert(savedCookie.httpOnly&&savedCookie.sameSite==='Strict');
    await page.waitForFunction(()=>window.__deck?.S.micReady&&!document.querySelector('#logout').hidden);
    const state=fn=>page.evaluate(fn);
    assert.equal(await state(()=>window.__deck.S.monitor.gain.value),0);
    await page.click('#monitor');await wait(170);
    assert(await state(()=>window.__deck.S.monitor.gain.value>.98));await page.click('#monitor');
    await page.click('#recBtn');await wait(260);await page.click('#markBtn');
    await page.keyboard.press('2');await wait(300);
    await page.click('#pauseBtn');
    assert.equal(await state(()=>window.__deck.S.recState),'paused');
    await page.click('#pauseBtn');await wait(250);await page.click('#recBtn');
    await page.waitForFunction(()=>window.__deck.S.recordings[0]?.saved);
    await page.reload();
    await page.waitForFunction(()=>window.__deck?.S.recordings[0]?.saved);
    assert(await state(()=>{const row=window.__deck.S.recordings[0];return row.size>1000&&row.markers.length===1&&row.dur>630;}));
    await page.click('[data-view=takes]');await page.click('[data-view=prompter]');
    await page.click('#editScript');await page.type('#draft','Test copy');await page.click('#editScript');
    const mine=await state(()=>document.querySelector('article').textContent);
    await page.click('#roll');await wait(1100);await page.click('#roll');
    assert(await state(()=>document.querySelector('#paper').scrollTop>2));
    console.log('Auth, mic monitor, pause, markers, persistence and rolling text passed.');
    // Exercise the command parser with synthetic final speech, never a real microphone.
    await state(()=>{window.SpeechRecognition=class{start(){setTimeout(()=>this.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:'Start show.'}}]}),50);}abort(){}};});
    await page.click('#voiceCmd');await page.click('#listenGo');
    await page.waitForSelector('.source a',{timeout:23000});
    assert.equal(await state(()=>window.__deck.S.recState),'idle');
    const count=await state(()=>document.querySelectorAll('.source').length);
    console.log(count,'fresh feeds loaded by voice command');
    await wait(550);await page.click('#roll');
    await page.screenshot({path:'news.png',fullPage:true});
    await page.select('#scriptMode','mine');
    assert.equal(await state(()=>document.querySelector('article').textContent),mine);
    await page.click('#connect');
    assert(await state(()=>!document.querySelector('#sessionKey').hidden));
    // A real WebRTC peer on the same test page exercises routing without API access or charges.
    await page.type('#apiKey','sk-localtestonly12345678');
    await page.click('#saveKey');
    await page.waitForSelector('#call:not([hidden])');
    await state(()=>{
      const real=window.fetch;
      window.fetch=async(url,init)=>{
        if(url!=='/api/call')return real(url,init);
        const peer=window.testPeer=new RTCPeerConnection();
        peer.ondatachannel=e=>{
          const dc=window.testChannel=e.channel;
          window.messages=[];
          dc.onmessage=e=>window.messages.push(JSON.parse(e.data));
        };
        const {ctx}=window.__deck.S, signal=ctx.createOscillator(), tone=ctx.createMediaStreamDestination();
        signal.connect(tone);signal.start();
        peer.addTrack(tone.stream.getAudioTracks()[0],tone.stream);
        await peer.setRemoteDescription({type:'offer',sdp:JSON.parse(init.body).sdp});
        await peer.setLocalDescription(await peer.createAnswer());
        if(peer.iceGatheringState!=='complete')await new Promise(resolve=>peer.onicegatheringstatechange=()=>{if(peer.iceGatheringState==='complete')resolve();});
        return Response.json({sdp:peer.localDescription.sdp});
      };
    });
    await page.click('#call');
    await page.waitForFunction(()=>window.testChannel?.readyState==='open' && !document.querySelector('#cueHost').hidden);
    await page.keyboard.press('m');
    await page.waitForFunction(()=>{
      const S=window.__deck.S;
      S.hostMeter.getFloatTimeDomainData(S.hostBuf);
      return S.hostBuf.some(v=>Math.abs(v)>.01);
    });
    await page.click('#cueHost');
    await page.waitForFunction(()=>window.messages.some(m=>m.type==='response.create'));
    await state(()=>window.testChannel.send(JSON.stringify({type:'response.done',response:{output:[{type:'function_call',name:'start_show',status:'completed',call_id:'fake-call'}]}})));
    await page.waitForFunction(()=>window.messages.some(v=>v.item?.call_id==='fake-call'));
    assert.equal(await state(()=>document.querySelector('#turn').value),'cue');
    await page.click('#connect');await page.click('#hangup');
    await state(()=>window.testPeer.close());
    console.log('Loopback WebRTC voice, cue and start_show function call passed.');
    for(const width of [1440,1280,1024,900,768,600,390,360,320]){
      await page.setViewport({width,height:840});
      for(const view of ['prompter','studio','takes']){
        await page.click('[data-view='+view+']');
        const overflow=await state(()=>document.documentElement.scrollWidth>innerWidth+1);
        assert(!overflow,view+' overflow at '+width);
      }
    }
    await page.click('#logout');
    await page.waitForSelector('#password');
    const check=await fetch(url+'/api/status',{headers:{Cookie:savedCookie.name+'='+savedCookie.value}});
    assert.equal(check.status,401);
    assert.deepEqual(errors,[]);
    console.log('No layout overflow, no browser errors, owner logout invalidates server session.');
  }finally{
    if(browser)await browser.close();
    server.closeAllConnections();server.close();
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{
  if(fs.existsSync(path.join(dir,'owner.json')))fs.unlinkSync(path.join(dir,'owner.json'));
  if(fs.existsSync(path.join(dir,'intro.txt')))fs.unlinkSync(path.join(dir,'intro.txt'));
  fs.rmdirSync(dir);
});
