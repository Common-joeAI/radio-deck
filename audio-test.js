const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const {FILE,executablePath}=require('./browser-test');

function writeWav(file, seconds, freq){
  const sr=44100, n=sr*seconds, buf=Buffer.alloc(44+n*2);
  buf.write('RIFF',0); buf.writeUInt32LE(36+n*2,4); buf.write('WAVE',8); buf.write('fmt ',12);
  buf.writeUInt32LE(16,16); buf.writeUInt16LE(1,20); buf.writeUInt16LE(1,22); buf.writeUInt32LE(sr,24);
  buf.writeUInt32LE(sr*2,28); buf.writeUInt16LE(2,32); buf.writeUInt16LE(16,34); buf.write('data',36); buf.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++) buf.writeInt16LE(Math.round(Math.sin(2*Math.PI*freq*i/sr)*0.4*32767), 44+i*2);
  fs.writeFileSync(file, buf);
}

(async () => {
  const browser = await puppeteer.launch({ executablePath, headless:'new',
    args:['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--window-size=1440,1000'],
    defaultViewport:{width:1440,height:1000} });
  const page = await browser.newPage();
  const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.goto(FILE,{waitUntil:'load'});
  await new Promise(r=>setTimeout(r,2200));

  // diagnostics: pre-gate level, gate gain, analyser readings
  const diag = await page.evaluate(async () => {
    const S = window.__deck.S; const out = {};
    const b = S.gateBuf; S.gateAnalyser.getFloatTimeDomainData(b);
    let s=0; for(let i=0;i<b.length;i++) s+=b[i]*b[i];
    out.preDb = 20*Math.log10(Math.sqrt(s/b.length)+1e-7);
    out.gateGain = S.chain.gateGain.gain.value;
    out.micBusGain = S.micBus.gain.value;
    out.micGainNode = S.chain.micGainNode.gain.value;
    // sample over 1.5s to catch beeps
    let peak=-100; const t0=performance.now();
    while(performance.now()-t0<1500){ S.gateAnalyser.getFloatTimeDomainData(b); let q=0; for(let i=0;i<b.length;i++) q+=b[i]*b[i]; peak=Math.max(peak,20*Math.log10(Math.sqrt(q/b.length)+1e-7)); await new Promise(r=>setTimeout(r,30)); }
    out.peakPreDb = peak;
    return out;
  });
  console.log('DIAG', JSON.stringify(diag));

  // panel geometry
  const geo = await page.evaluate(() => {
    const r = {};
    document.querySelectorAll('.panel').forEach(p => { const b=p.getBoundingClientRect(); r[p.className.split(' ')[1]] = [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]; });
    r.doc = [document.documentElement.scrollWidth, document.documentElement.scrollHeight];
    r.micControls = document.querySelector('.controls').getBoundingClientRect().height;
    return r;
  });
  console.log('GEO', JSON.stringify(geo));

  // custom pad via upload
  writeWav(path.join(__dirname,'drop.wav'), 1, 880);
  await page.click('.pad[data-i="3"] .pad-edit');
  const input = await page.$('#padFile');
  await input.uploadFile(path.join(__dirname,'drop.wav'));
  await new Promise(r=>setTimeout(r,900));
  const padAfter = await page.evaluate(() => ({ name: window.__deck.S.pads[3].customName, hasBuf: !!window.__deck.S.pads[3].buffer, cls: document.querySelector('.pad[data-i="3"]').className, label: document.querySelector('.pad[data-i="3"] .pad-name').textContent }));
  console.log('PAD', JSON.stringify(padAfter));
  await page.click('.pad[data-i="3"]');
  await new Promise(r=>setTimeout(r,200));

  // mic-only record + pause/resume
  await page.select('#recSource','mic');
  await page.click('#recBtn');
  await new Promise(r=>setTimeout(r,900));
  await page.click('#pauseBtn');
  const t1 = await page.evaluate(()=>({s:window.__deck.S.recState, t:document.querySelector('#recTimer').textContent, btn:document.querySelector('#pauseBtn').textContent}));
  await new Promise(r=>setTimeout(r,700));
  const t2 = await page.evaluate(()=>document.querySelector('#recTimer').textContent);
  await page.click('#pauseBtn');
  await new Promise(r=>setTimeout(r,700));
  await page.click('#recBtn');
  await new Promise(r=>setTimeout(r,700));
  const rec2 = await page.evaluate(()=>{ const S=window.__deck.S; const r=S.recordings[0]; return {n:S.recordings.length, name:r&&r.name, size:r&&r.size, dur:r&&Math.round(r.dur), state:S.recState}; });
  console.log('PAUSED', JSON.stringify({t1,t2}));
  console.log('REC2', JSON.stringify(rec2));

  // auto-set gate
  await page.click('.mic-panel .controls > summary');
  await page.click('#gateAuto');
  await new Promise(r=>setTimeout(r,2100));
  const gateAuto = await page.evaluate(()=>({thr:document.querySelector('#gateThresh').value, out:document.querySelector('#gateThreshOut').textContent}));
  console.log('GATEAUTO', JSON.stringify(gateAuto));

  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})().catch(e=>{console.error('CRASH',e); process.exit(1);});
