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
const {parseFeed,feeds,selectStories,copyFor}=require('./news');
const {oddFeeds,funnyStories,week}=require('./funny');
const wait=t=>new Promise(r=>setTimeout(r,t));
const password=crypto.randomBytes(24).toString('hex');
async function test(){
  const item=(date,link)=>'<item><title><![CDATA[Story &amp; topic]]></title><description>Desk</description><link>'+link+'</link><pubDate>'+new Date(date).toUTCString()+'</pubDate></item>';
  const good='https://www.theguardian.com/news/test';
  const xml=item(Date.now(),good)+item(Date.now()-49*3600000,good)+item(Date.now(),'https://example.com/unknown')+item(Date.now()+8e6,good);
  const entries=parseFeed(xml,feeds[0]);
  assert.equal(entries.length,1);assert.equal(entries[0].title,'Story & topic');
  const story=(topic,title,slug)=>({topic,title,url:good+'/'+slug,source:'The Guardian',summary:'',at:Date.now()});
  const pool=[
    story('Technology','Open source AI models for creators','ai'),
    story('AI','Open source AI models for creators','ai'),
    story('Technology','Hardware chips for Linux developers','tech'),
    story('Politics','Congress weighs new tech regulation','policy'),
    story('Politics','New debate in Congress','other'),
    story('Culture','Film festival','art')
  ];
  const chosen=selectStories(pool);
  assert.deepEqual(chosen.map(s=>s.topic),['AI','Technology','Politics']);
  assert.deepEqual(chosen.map(s=>s.url.split('/').pop()),['ai','tech','policy']);
  assert.equal(selectStories(pool,['Politics'],1)[0].title,'New debate in Congress');
  assert.equal(selectStories(pool,['Culture'])[0].topic,'Culture');
  const serious=copyFor([story('Politics','Families remember victims of a mass shooting','serious')])[0];
  assert.equal(serious.angle,'serious');
  assert(copyFor(chosen).every(x=>x.hot&&x.question&&x.take));
  const now=Date.parse('2026-12-31T01:00:00Z');
  const unusual='https://www.upi.com/Odd_News/robot-at-work/';
  const quirky=(url,age,title)=>item(now-age,url).replace('Story &amp; topic',title).replace('Desk','A robot took a turn at the counter.');
  const live=parseFeed(quirky(unusual,3*86400e3,'A robot barista')+
    quirky('https://www.upi.com.example.com/problem/',5000,'Robot server')+
    quirky(unusual,week+1,'Another robot server'),oddFeeds[0],now);
  assert.equal(live.length,1);
  const poolOdd=funnyStories([...live,
    {...live[0],title:'Robot crash leaves driver injured',url:unusual+'harm'},
    {...live[0],title:'World record for lottery prizes',url:unusual+'gambling'},
    {...live[0],title:'Robot barista in town',url:unusual+'duplicate'}],0,now);
  assert.equal(poolOdd.filter(x=>x.url.includes('upi.com')).length,1);
  assert(poolOdd.some(x=>x.url===unusual&&!x.archive));
  assert(poolOdd.every(x=>x.setup&&x.punch&&x.question&&x.url.startsWith('https://')));
  assert(funnyStories([],0,now+2*week).every(x=>x.archive));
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
    await page.click('[data-view=takes]');await page.click('[data-view=studio]');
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
    assert.deepEqual(await state(()=>[...document.querySelectorAll('#topics [aria-pressed=true]')].map(btn=>btn.textContent)),['AI','Technology','Politics']);
    assert.equal(await state(()=>document.querySelectorAll('article .sectionCue').length),4);
    assert.equal(await state(()=>document.querySelectorAll('.funnyRow a').length),2);
    assert.equal(await state(()=>[...document.querySelectorAll('article p')].filter(p=>p.textContent==='[Beat]').length),2);
    assert.equal(await state(()=>document.querySelectorAll('.source a.reddit').length),count);
    for(const i of [0,1,2,3]){
      await page.click('[data-section="'+i+'"]');
      assert.equal(await state(()=>document.querySelector('#segments [aria-pressed=true]')?.dataset.section),String(i));
    }
    await page.click('#editTake');
    const original=await state(()=>document.querySelector('#personalText').value);
    assert(original.length>40);
    await state(()=>document.querySelector('#personalText').value='My edited test take.');
    await page.click('#useTake');
    assert(await state(()=>document.querySelector('article').textContent.includes('My edited test take.')));
    const jokes=()=>state(()=>[...document.querySelectorAll('.funnyRow a')].map(a=>a.href));
    const before=await jokes();
    await page.click('.swapFunny');
    const after=await jokes();
    assert.notEqual(before[0],after[0]);assert.equal(before[1],after[1]);
    assert(await state(()=>document.querySelector('article').textContent.includes('My edited test take.')));
    await page.click('#editTake');await page.click('#restoreTake');await page.click('#useTake');
    assert(await page.evaluate(value=>document.querySelector('article').textContent.includes(value),original));
    await page.setViewport({width:320,height:800});
    assert(await state(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.setViewport({width:1366,height:820});
    console.log('Targeted desks, four segment jumps, funny story swap, source links and the personal take editor passed.');
    await page.select('#scriptMode','mine');
    assert.equal(await state(()=>document.querySelector('article').textContent),mine);
    assert(await state(()=>!document.querySelector('#sessionKey').hidden));
    await page.click('#sessionKey summary');
    await page.type('#apiKey','sk-localtestonly12345678');
    await page.click('#saveKey');
    await page.waitForSelector('#writerLabel:not([hidden])');
    await page.click('#saveKey');
    await page.waitForSelector('#writerLabel[hidden]');
    await page.click('#sessionKey summary');
    await page.click('#focus');
    assert(await state(()=>document.body.classList.contains('focus')));
    await page.keyboard.press('Escape');
    for(const width of [1440,1280,1024,900,768,600,390,360,320]){
      await page.setViewport({width,height:840});
      for(const view of ['studio','takes']){
        await page.click('[data-view='+view+']');
        if(view==='studio')assert(await state(()=>['#paper','#pads','#micSelect','#lineToggle','#playBtn'].every(id=>document.querySelector(id).offsetWidth>0)));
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
