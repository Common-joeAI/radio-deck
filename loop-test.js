// Verifies the LOOP button: a short track repeats when it ends, and stops at the end when loop is off.
const puppeteer = require('puppeteer-core');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { FILE, executablePath } = require('./browser-test');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Build a small 16-bit mono PCM WAV (base64) so the test needs no external audio file.
function makeWav(seconds, hz, rate) {
  const n = Math.floor(seconds * rate);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * hz * i / rate) * 0.3 * 32767), 44 + i * 2);
  return buf.toString('base64');
}

(async () => {
  const wav = makeWav(1.0, 440, 8000); // 1-second 440 Hz test tone
  const browser = await puppeteer.launch({
    executablePath, headless: 'new',
    args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
           '--autoplay-policy=no-user-gesture-required', '--window-size=1440,1000'],
    defaultViewport: { width: 1440, height: 1000 },
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });
  await page.goto(FILE, { waitUntil: 'load' });
  await sleep(900);

  // add a 1.0s test track to the queue
  await page.evaluate(async b64 => {
    const bin = atob(b64); const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const f = new File([u8], 'bed-test.wav', { type: 'audio/wav' });
    window.__deck.addSongs([f]);
  }, wav);
  await sleep(600);

  const before = await page.evaluate(() => ({ q: window.__deck.S.queue.length, cur: window.__deck.S.current, loop: window.__deck.S.loop }));
  console.log('queued', JSON.stringify(before));

  // turn LOOP on and start playback
  await page.click('#loopBtn');
  await page.click('#playBtn');
  const t0 = Date.now();
  await sleep(3200); // track is 1.0s, so it must have looped at least twice
  const on = await page.evaluate(() => {
    const S = window.__deck.S;
    return { loop: S.loop, playing: S.playing, current: S.current, paused: S.audioEl.paused,
      t: +S.audioEl.currentTime.toFixed(2), pressed: document.querySelector('#loopBtn').getAttribute('aria-pressed'),
      meta: document.querySelector('#npMeta').textContent, stored: localStorage.getItem('radiodeck.loop') };
  });
  console.log('loop ON after', Date.now() - t0, 'ms:', JSON.stringify(on));

  // turn LOOP off: let it end and confirm it stops
  await page.click('#loopBtn');
  await sleep(1800);
  const off = await page.evaluate(() => {
    const S = window.__deck.S;
    return { loop: S.loop, playing: S.playing, paused: S.audioEl.paused, t: +S.audioEl.currentTime.toFixed(2),
      pressed: document.querySelector('#loopBtn').getAttribute('aria-pressed'), stored: localStorage.getItem('radiodeck.loop') };
  });
  console.log('loop OFF after end:', JSON.stringify(off));

  const pass = before.q === 1 && on.loop === true && on.playing === true && on.paused === false && on.current === 0 &&
               on.t < 0.95 && on.pressed === 'true' && /LOOP/.test(on.meta) && on.stored === '1' &&
               off.loop === false && off.playing === false && off.paused === true && off.pressed === 'false' && off.stored === '0' && errors.length === 0;
  const waitSaved=()=>page.waitForFunction(()=>document.querySelector('#queueSave').textContent==='Saved here');
  const queue=()=>page.evaluate(()=>{
    const {queue,current,audioEl,loop}=window.__deck.S;
    return {names:queue.map(item=>item.name),current,paused:audioEl.paused,loop};
  });
  const restore=async()=>{
    await waitSaved();
    await page.reload();
    await waitSaved();
    await page.waitForFunction(()=>window.__deck.S.audioEl.readyState>=1);
  };

  // File picker imports must work after the original file disappears.
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'radio-queue-'));
  const files=['intro.wav','outro.wav'].map(name=>path.join(folder,name));
  try{
    for(const f of files)fs.writeFileSync(f,Buffer.from(wav,'base64'));
    await (await page.$('#songInput')).uploadFile(...files);
    await page.waitForFunction(()=>window.__deck.S.queue.length===3);
    await waitSaved();
    // Release any live file handles before removing the source files.
    await page.goto('about:blank');
  }finally{
    for(const f of files)if(fs.existsSync(f))fs.unlinkSync(f);
    fs.rmdirSync(folder);
  }
  await page.goto(FILE);
  await waitSaved();
  await page.click('#loopBtn');
  await page.click('.q-item[data-idx="2"] [data-act=up]');
  await page.click('.q-item[data-idx="1"] .q-title');
  await restore();
  assert.deepEqual(await queue(),{names:['bed-test','outro','intro'],current:1,paused:true,loop:true});
  await page.click('#playBtn');
  await page.waitForFunction(()=>window.__deck.S.playing&&window.__deck.S.audioEl.currentTime>.12);
  await page.click('#playBtn');
  await page.click('.q-item[data-idx="0"] [data-act=rm]');
  await restore();
  assert.deepEqual(await queue(),{names:['outro','intro'],current:0,paused:true,loop:true});
  await page.click('.q-item[data-idx="0"] [data-act=rm]');
  await restore();
  assert.deepEqual(await queue(),{names:['intro'],current:0,paused:true,loop:true});
  await page.click('.q-item[data-idx="0"] [data-act=rm]');
  await page.waitForFunction(()=>!document.querySelector('#queueSave').textContent);
  await page.reload();
  await page.waitForFunction(()=>!document.querySelector('#queueSave').textContent);
  assert.deepEqual(await queue(),{names:[],current:-1,paused:true,loop:true});
  console.log('Track audio, order, selection, paused restore, repeat and removal survived reloads.');

  assert.deepEqual(errors,[]);
  console.log('errors', JSON.stringify(errors));
  console.log(pass ? 'LOOP TEST PASS' : 'LOOP TEST FAIL');
  await browser.close();
  process.exit(pass ? 0 : 1);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
