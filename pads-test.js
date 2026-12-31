'use strict';
const assert = require('node:assert/strict');
const puppeteer = require('puppeteer-core');
const { FILE, executablePath } = require('./browser-test');

async function run() {
  const browser = await puppeteer.launch({
    executablePath, headless: true,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required']
  });
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', err => errors.push(err.message));
    p.on('request', req => { if (/^https?:/.test(req.url())) errors.push('External load '+req.url()); });
    p.setDefaultTimeout(8000);
    const ready = () => p.waitForFunction(() => {
      const S=window.__deck?.S;
      return S?.micReady && S.pads.length===12 && S.pads.every(pad => pad.stock?.length);
    });
    await p.goto(FILE);await ready();
    const samples = await p.evaluate(() => window.__deck.S.pads.map(pad => {
      const {buffer,stock,key,name,customName}=pad;
      const data=stock.getChannelData(0);
      const onset=data.findIndex(v => Math.abs(v)>.012)/stock.sampleRate;
      const peak=data.reduce((max,v)=>Math.max(max,Math.abs(v)),0);
      return {name,key,seconds:stock.duration,peak,onset,standard:buffer===stock&&customName===null};
    }));
    assert.equal(samples.map(s=>s.key).join(''),'1234567890-=');
    assert.equal(new Set(samples.map(s=>s.seconds)).size,12);
    for (const s of samples) {
      assert(s.standard && s.seconds>.3 && s.seconds<7 && s.peak>.1 && s.peak<.97 &&
        s.onset>=0 && s.onset<.1, JSON.stringify(s));
    }
    console.log('12 stock clips decoded offline, hotkeys intact, onsets under 100 ms.');
    await p.click('#muteBtn');
    await p.click('#recBtn');
    const levels = await p.evaluate(async () => {
      const {S}=window.__deck;
      const wait=t=>new Promise(r=>setTimeout(r,t));
      const peaks=[];
      await wait(250); // get past the recorder's encoder preroll
      for (let i=0;i<S.pads.length;i++){
        let peak=0;
        if(i%2)window.dispatchEvent(new KeyboardEvent('keydown',{key:S.pads[i].key}));
        else S.padEls[i].click();
        for (let j=0;j<14;j++){
          await wait(20);
          S.masterAnalyser.getFloatTimeDomainData(S.masterBuf);
          for(const value of S.masterBuf)peak=Math.max(peak,Math.abs(value));
        }
        peaks.push(peak);
        document.querySelector('#stopPads').click();
        await wait(240); // separate hits in the encoded mix beyond the release ramp
        S.masterAnalyser.getFloatTimeDomainData(S.masterBuf);
        if(S.masterBuf.some(v=>Math.abs(v)>.001))throw Error('Stuck sound '+i);
      }
      return peaks;
    });
    levels.forEach((peak,i)=>assert(peak>.02 && peak<1,'Pad '+i+' level '+peak));
    await p.click('#recBtn');
    await p.waitForFunction(()=>window.__deck.S.recordings[0]?.saved);
    const audible = await p.evaluate(async()=>{
      const {S}=window.__deck;
      const b=await S.ctx.decodeAudioData(await S.recordings[0].blob.arrayBuffer());
      const x=b.getChannelData(0);
      const step=Math.floor(.02*b.sampleRate);
      let last=-100,count=0;
      for(let i=0;i<x.length;i+=step){
        if(x.subarray(i,i+step).some(v=>Math.abs(v)>.01)){
          if(i-last>.095*b.sampleRate||!count)count++;
          last=i;
        }
      }
      return count;
    });
    assert(audible>=12,'Expected every pad in the recorded audio, got '+audible+' bursts');
    await p.evaluate(async()=>{
      const {S}=window.__deck;
      const buf=new Uint8Array(4844), v=new DataView(buf.buffer);
      for(const [pos,tag] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])buf.set(new TextEncoder().encode(tag),pos);
      for(const [pos,n] of [[4,4836],[16,16],[24,24000],[28,48000],[40,4800]])v.setUint32(pos,n,true);
      for(const [pos,n] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(pos,n,true);
      await S.loadPad(0,new File([buf],'custom.wav',{type:'audio/wav'}));
      await new Promise((resolve,reject)=>{
        const r=indexedDB.open('radiodeck',1);
        r.onsuccess=()=>{
          const q=r.result.transaction('pads').objectStore('pads').get('pad-0');
          q.onsuccess=()=>{r.result.close();q.result?resolve():reject(Error('Override missing'));};
        };
      });
    });
    await p.reload();await ready();
    await p.waitForFunction(()=>window.__deck.S.pads[0].customName==='custom');
    await p.click('.pad[data-i="0"]',{button:'right'});
    await p.waitForFunction(()=>window.__deck.S.pads.every(p=>p.buffer===p.stock&&p.customName===null));
    assert(await p.evaluate(()=>new Promise(resolve=>{
      const request=indexedDB.open('radiodeck',1);
      request.onsuccess=()=>{
        const q=request.result.transaction('pads').objectStore('pads').get('pad-0');
        q.onsuccess=()=>{request.result.close();resolve(q.result===undefined);};
      };
    })));
    await p.reload();await ready();
    await p.waitForFunction(()=>window.__deck.S.pads.every(p=>p.customName===null));
    assert.deepEqual(errors,[]);
    console.log('All 12 returned audio in the mix. Stop all, persisted upload and stock reset passed.');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
