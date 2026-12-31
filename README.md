# Radio Deck

A single-file browser broadcast console: microphone with noise cleanup, a soundboard, a song queue, and a recorder. No build step, no backend, no dependencies at runtime. Everything runs locally in the browser; audio never leaves the machine.

**Live:** https://radio.common-joe.com

## Where it is hosted

| Piece | Where |
| --- | --- |
| Live site | `https://radio.common-joe.com` (static file, HTTPS) |
| Webroot | `/var/www/common-joe.com/radio/index.html` on the VPS (`cjoe@67.38.45.238`) |
| nginx vhost | `/etc/nginx/sites-enabled/radio.common-joe.com` (serves the webroot, `Cache-Control: no-cache`) |
| TLS | Let's Encrypt via `certbot --nginx`, auto-renew |
| DNS | `A radio.common-joe.com -> 67.38.45.238`, Cloudflare zone `common-joe.com`, DNS-only |
| Repo checkout on VPS | `/home/cjoe/radio-deck` (clone of this repo) |

The whole app is `index.html` (HTML + CSS + JS inline, ~75 KB). Nothing else is served.

## Deploying a change

Edit `index.html`, push to `main`, then on the VPS:

```bash
cd ~/radio-deck && ./deploy.sh
```

`deploy.sh` does `git pull --ff-only` and copies `index.html` into `/var/www/common-joe.com/radio/`. No nginx reload or restart is needed. To deploy the local copy without pulling: `./deploy.sh --no-pull`.

Manual one-liner from anywhere with SSH access to the VPS:

```bash
scp index.html cjoe@67.38.45.238:/var/www/common-joe.com/radio/index.html
```

## Running locally

Open `index.html` in Chrome (double-click works; `file://` is a secure context for `getUserMedia`). Allow the microphone when prompted. Headphones recommended so the mic does not pick up the speakers.

## Tests

Headless Chrome with a fake microphone (beeps), no real hardware needed:

```bash
npm install
npm test            # smoke test: mic init, pads, queue playback, recording, layout overflow at 3 widths
npm run test:audio  # deeper checks: gate/duck levels, custom pad upload, pause/resume, auto-set gate
```

The scripts use `/usr/bin/google-chrome` via `puppeteer-core` and load `index.html` over `file://`. Change `executablePath` in the test files if Chrome lives elsewhere. Screenshots are written next to the tests.

## What it does

- **Mic channel** (`#micSelect`, `#muteBtn`, `#hpf`, `#gateThresh`, `#gateAuto`, `#eqLow/Mid/High`, `#micGain`, toggles `#nsToggle #ecToggle #agcToggle #gateToggle #compToggle`)
  - Browser noise suppression, echo cancellation, auto gain (restarts `getUserMedia` with those constraints).
  - Web Audio chain: high-pass (20-300 Hz) -> low shelf (200 Hz) -> peaking (1.5 kHz) -> high shelf (6 kHz) -> noise gate -> compressor -> mic gain -> mic bus.
  - Gate is analyser-driven: RMS of the pre-gate signal is compared to the threshold every animation frame; `gateGain` opens in ~5 ms and closes in ~120 ms. "Auto-set from room" samples 1.6 s of room tone and sets the threshold 6 dB above the median.
  - Live level meter, dB readout, waveform scope, gate LED, mute (button or `M`).
- **Soundboard** (12 pads, keys `1`-`0`, `-`, `=`): all built-in sounds are synthesized with Web Audio (airhorn, rimshot, tada, ding, buzzer, applause, drumroll, scratch, sad trombone, whoosh, news sting, boing). Pencil on a pad loads a custom audio file (decoded to an `AudioBuffer`, saved in IndexedDB store `radiodeck` / `pads`, restored on load). Right-click resets to built-in.
- **Song queue**: `+ ADD SONGS` adds local audio files (object URLs). Play/pause (`Space`), next/prev, seek by clicking the progress bar, reorder, remove, auto-advance, volume. Music plays through an `<audio>` element routed via `createMediaElementSource` into the mix bus. "Duck under mic" lowers the music to 22% while the mic level is above -36 dB.
- **Recorder**: `MediaRecorder` on either the full mix (master bus -> `MediaStreamAudioDestinationNode`) or mic-only (mic bus -> second destination). Records `audio/webm;codecs=opus` (falls back to `audio/webm` / `audio/mp4`), 128 kbps, pause/resume, timer, playback preview, download, delete. Recordings live in memory for the session only.
- **Master / faders**: master volume, soundboard volume, music volume, mic gain.
- **Show name**: persisted in `localStorage` under `radiodeck.showName`.

## Audio graph

```
mic stream -> hp -> low -> mid -> high -> gateAnalyser -> gateGain -> comp -> micGain -> micBus -+-> master -> destination (speakers)
                                                                                                 |        +-> mixDest  (recorder: full mix)
                                                                                                 +-> micDest (recorder: mic only)
                                                                                                 +-> micAnalyser (meter, scope, duck key)

pads (synths / buffers) -> sfxBus -----------------------------------------> master
<audio> -> musicGain -> duckGain -----------------------------------------> master
master -> masterAnalyser (master meter)
```

## Code map (all inside `index.html`)

| Section | What |
| --- | --- |
| `:root` CSS + panels | Dark console UI: topbar, grid areas `mic rec / pads queue`, responsive under 1060px |
| `initAudio()` | Builds buses, destinations, mic chain, analysers, the `<audio>` element |
| `startMic()` / `refreshDevices()` / `micFailed()` | `getUserMedia` with constraints, device list, retry on click of the MIC LED |
| `loop()` | `requestAnimationFrame`: gate, meters, ducking, scope, progress bar |
| `synth*()` + `BUILTIN_PADS` | Web Audio sound generators and pad table |
| `triggerPad()`, `renderPads()`, `loadPadPresets()` | Soundboard logic and IndexedDB persistence |
| `addSongs()`, `setCurrent()`, `playPause()`, `nextTrack()`, `prevTrack()`, `moveItem()`, `removeItem()` | Queue |
| `startRec()`, `stopRec()`, `togglePauseRec()`, `finishRec()` | Recorder |
| `wire()` | All DOM event listeners and keyboard shortcuts |

Debug hook: `window.__deck` exposes `{ S, triggerPad, addSongs, startRec, stopRec, toggleMute, playPause, setCurrent, startMic, applyComp }` (used by the tests).

## Keyboard shortcuts

`1`-`0`, `-`, `=` fire pads; `M` mutes the mic; `Space` plays/pauses the queue. Shortcuts are ignored while typing in an input.

## Notes and limits

- Built for Chrome/Edge (Chromium). Safari and Firefox support the core API but `MediaRecorder` mime types differ.
- Recording format is WebM/Opus; convert with ffmpeg if you need WAV/MP3 (`ffmpeg -i file.webm out.wav`).
- Custom pads persist in IndexedDB per browser; the queue and recordings are per session.
- Browser noise suppression depends on the device/driver; the gate, high-pass, EQ and compressor run in Web Audio regardless.
