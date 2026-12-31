const puppeteer = require('puppeteer-core');
const path = require('path');

const FILE = 'file://' + path.resolve(__dirname, 'index.html');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: [
      '--no-sandbox', '--disable-setuid-sandbox',
      '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
      '--window-size=1440,1000'
    ],
    defaultViewport: { width: 1440, height: 1000 }
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  page.on('requestfailed', r => { if (!r.url().startsWith('https://fonts')) errors.push('REQFAIL: ' + r.url() + ' ' + (r.failure() && r.failure().errorText)); });

  await page.goto(FILE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 2500));

  const s1 = await page.evaluate(() => {
    const S = window.__deck.S;
    return {
      micReady: S.micReady,
      ctxState: S.ctx && S.ctx.state,
      devices: document.querySelectorAll('#micSelect option').length,
      micMsg: document.querySelector('#micMsg').textContent,
      pads: document.querySelectorAll('.pad').length,
      micState: document.querySelector('#micState').textContent,
      gateLed: document.querySelector('#gateLed').textContent,
      micDb: document.querySelector('#micDb').textContent
    };
  });
  console.log('STATE1', JSON.stringify(s1));

  // trigger a pad
  await page.click('.pad[data-i="0"]');
  await new Promise(r => setTimeout(r, 300));
  // keyboard pad
  await page.keyboard.press('2');
  await new Promise(r => setTimeout(r, 200));
  // mute toggle
  await page.keyboard.press('m');
  await new Promise(r => setTimeout(r, 150));
  const muted = await page.evaluate(() => window.__deck.S.muted);
  await page.keyboard.press('m');

  // add a generated wav song, play it
  const songRes = await page.evaluate(async () => {
    function wav(seconds, freq) {
      const sr = 44100, n = sr * seconds;
      const buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
      const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
      ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
      dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
      ws(36, 'data'); dv.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.sin(2 * Math.PI * freq * i / sr) * 0.3 * 32767, true);
      return new File([buf], 'test-song.wav', { type: 'audio/wav' });
    }
    const added = window.__deck.addSongs([wav(3, 440), wav(2, 660)]);
    window.__deck.playPause();
    await new Promise(r => setTimeout(r, 1300));
    const S = window.__deck.S;
    return { added, queue: S.queue.length, current: S.current, playing: S.playing, t: S.audioEl.currentTime, dur: S.queue[0].duration, title: document.querySelector('#npTitle').textContent };
  });
  console.log('SONG', JSON.stringify(songRes));

  // record 1.8s of the mix
  await page.click('#recBtn');
  await new Promise(r => setTimeout(r, 1800));
  const recMid = await page.evaluate(() => ({ state: window.__deck.S.recState, timer: document.querySelector('#recTimer').textContent, pill: document.querySelector('#onAirPill').textContent.trim() }));
  await page.click('#recBtn');
  await new Promise(r => setTimeout(r, 800));
  const recRes = await page.evaluate(() => {
    const S = window.__deck.S;
    const r = S.recordings[0];
    return {
      count: S.recordings.length,
      name: r && r.name, size: r && r.size, dur: r && r.dur, mime: r && r.mime,
      listHtml: document.querySelector('#recList').children.length,
      dl: document.querySelector('#recList a[download]') ? document.querySelector('#recList a[download]').getAttribute('download') : null,
      state: S.recState
    };
  });
  console.log('RECMID', JSON.stringify(recMid));
  console.log('REC', JSON.stringify(recRes));

  // skip track / next
  await page.click('#nextBtn');
  await new Promise(r => setTimeout(r, 400));
  const afterNext = await page.evaluate(() => ({ current: window.__deck.S.current, title: document.querySelector('#npTitle').textContent }));

  // pause via space
  await page.keyboard.press('Space');
  await new Promise(r => setTimeout(r, 200));
  const paused = await page.evaluate(() => ({ playing: window.__deck.S.playing }));

  // layout checks
  async function layout(w, h) {
    await page.setViewport({ width: w, height: h });
    await new Promise(r => setTimeout(r, 250));
    return await page.evaluate(() => {
      const de = document.documentElement;
      const over = [];
      document.querySelectorAll('.panel').forEach((p, i) => {
        if (p.scrollWidth > p.clientWidth + 1) over.push('panel' + i + ' ' + p.scrollWidth + '>' + p.clientWidth);
      });
      return { vw: innerWidth, sw: de.scrollWidth, sh: de.scrollHeight, overflowX: de.scrollWidth > innerWidth + 1, over };
    });
  }
  const l1440 = await layout(1440, 1000);
  await page.screenshot({ path: path.join(__dirname, 'smoke-1440.png'), fullPage: true });
  const l1024 = await layout(1024, 900);
  const l390 = await layout(390, 844);
  console.log('LAYOUT', JSON.stringify({ l1440, l1024, l390 }));

  console.log('ERRORS', JSON.stringify(errors));
  await browser.close();
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
