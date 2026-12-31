# Radio Deck

Private recording studio at [radio.common-joe.com](https://radio.common-joe.com). The owner signs in before the server delivers the console. Chrome or Edge on desktop is recommended. The standalone `index.html` can still run the mixer offline. Never serve it as a public static site.

## Run it locally

Use Node 20 or newer. The call relay uses the ws package.

```sh
npm install
npm run setup
npm start
```

Save the generated password, then open [the local studio](http://127.0.0.1:4782). Setup writes only a salted scrypt hash to `~/.radio-deck/owner.json`. Set `DECK_HOME` to choose a different private configuration directory. To reset the password, run `node account.js --replace` and restart the service. An optional `intro.txt` in that directory supplies your initial personal script. Do not store credentials or personal scripts in this public repository.

## Run a show

1. Select your microphone and calibrate the gate in a quiet room. Mic monitoring is off by default. Use headphones before enabling Monitor. The full mix still records your mic.
2. The prompter is on the Studio page beside the mixer. Edit **My script** or pick news topics. Refresh previews a rundown. Numbered buttons jump to stories. Open the linked originals and check the wording before going on air. The seven desks use The Guardian, BBC News, Ars Technica, NPR and NASA feeds with a five-minute server cache and a 48-hour publication window. Missing feeds are skipped. The headlines version reads publisher text and prepared questions. For broadcast use, check permissions and adapt it in your own words.
3. **Start show** requests the latest set and rolls it without starting a recording. Review edits using Roll instead of Start show, which replaces the news draft. Voice trigger arms browser speech recognition for the words “Start show”. Browser support varies. Speech may go to the browser provider and listening stops on mute, timeout or command. Your personal script and news copy stay separate. General news edits last for this page session. The separate Edit take control saves by story.
4. For optional AI-written news copy, open **AI writing settings** in News desk. Use a session API key or set OPENAI_API_KEY on the studio server. A session key stays in server memory for that sign-in. Forget it from the same panel or sign out. AI-written briefs send selected public stories to the Responses API and incur separate usage charges. Check the copy before reading it.
5. Under **Callers**, copy the public link and press **Open lines** when ready. Only one signed-in studio tab can manage the lines. Read the names and topics, then **Take live** or **Pass**. Wear headphones. Taking a call immediately connects the guest to your unmuted mic, music and pads. The caller fader changes their volume in your headphones and the mix. Press **Hang up** or C to end a call. **Close lines** ends the call and releases everyone waiting.
6. Select full mix or mic only, then press R. Stop to save the take. Full mix includes the active caller, pads and music. Mic only excludes them and bypasses master volume. Mute cuts the mic in both the mix and the caller feed. Pausing or stopping the recorder does not disconnect the caller. Add markers with F. You can play, download or delete takes and export marker times in Recordings.

## Show format

The first run uses AI, Technology and Politics. Pick a different mix in News desk and the browser remembers your selection. Politics focuses on the US. The ranking favors fresh stories relevant to builders and creators. Related headlines are filtered across desks. Missing topics are flagged. **Search Reddit** opens a search for the headline in a new tab. Check any claims against the reporting before using them.

- **In the News** has sourced leads. The number beside each link cues the corresponding story.
- **Hot Takes** offers short opinion lines and open questions for callers. Serious stories use restrained copy and stay out of the debate when other stories are available.
- **Funny Stories** gives you two sourced setups with a beat, a punchline and a question for callers. Check the links and dates in News desk. Use **Swap** to replace one bit while keeping the rest of the script. If you already edited that bit, use **Edit** instead. Choose **Roll** to keep a preview you have customized. **Start show** builds a new rundown.
- The comedy selection combines handpicked scripts with a seven-day search of UPI Odd News and Sky News Strange News. The feeds share the news cache. Topic and sensitivity filters narrow the selection but can miss context. Older handpicked items are introduced as throwbacks. The comedy segment works without a writer key.
- **Joe’s Personal Take** features one editable draft. Select **Edit take** to choose a different story, reset the draft or save your rewrite with **Use this take**. The last twelve custom takes are stored locally by article URL. Jump between sections from the prompter, including in focus mode.

Without a writer key, editorial.js matches original, reusable commentary to story themes. With AI writing selected, the writer can draft new copy using the supplied reporting. These drafts do not establish the host’s actual views. Review copy before recording. Private takes and listener comments are not sent to the writer.

## Camera, OBS and the show page

Share [The Hot Hour](https://radio.common-joe.com/call). **Copy caller link** goes straight to [the listener line](https://radio.common-joe.com/call#lines). The default station button plays the station’s programming. The show page loads the YouTube player only when a viewer chooses **Watch live**. All camera controls are in the private studio above the prompter.

1. Open **Camera & OBS**. Choose **Preview camera**. For a local video take select **Camera + mix** in the recorder. The regular audio modes still work. At the target bitrate, allow about 1.2 GB per hour. Download the take from Recordings and keep an OBS backup for long broadcasts.
2. On the same computer, add an [OBS Browser Source](https://obsproject.com/kb/browser-source) at 1280 × 720. Choose **Copy private URL** in Radio Deck and paste it into that source. Check **Control audio via OBS**. The URL is a private pairing link for this browser profile. Use **Setup → Replace private URL** if exposed. Keep this link out of posts and screenshots.
3. With the source off air, select **Camera + full mix** or **Full mix only** and press **Send to OBS**. Check the picture and meters. Mute any duplicate desktop and microphone audio in OBS. The mix includes callers taken live, music and pads. If OBS handles the camera, send only the mix. To record the OBS scene in the studio, start [OBS Virtual Camera](https://obsproject.com/kb/virtual-camera-guide) and select it for preview. Sending that picture back into the same scene causes feedback.
4. Set up the enabled outputs in your OBS multistream tool. Keep Twitch, YouTube, TikTok, Facebook and station stream keys there. Use only destinations where the platform has granted access. Confirm the station’s ingest arrangements with ReactivVibeAI. A public viewer URL cannot receive an OBS output.
5. Start the streams in OBS. Under **Live player & channels**, enter an embeddable public YouTube video link and any other public viewing links. Confirm publication. The listing stays up while this studio tab renews it. If renewal stops, it expires in two minutes. YouTube may require viewers to open the direct link.
6. **Pause** and **Stop** affect only local recording. **Cut OBS feed** disconnects Radio Deck from OBS. **Hide live player** removes the public listing. Stop streaming separately in OBS. Wrap up calls and turn off the camera.
7. After the recording is hosted on ReactivVibeAI, add its title and public episode link under **ReactivVibeAI replays**. The latest recording gets a shortcut below the hero buttons. Unlisting a link leaves the original recording at the station.

The paired OBS source establishes a direct WebRTC connection without an external relay. The server carries connection setup only. The source stays blank without a paired studio. Try a local rehearsal if your browser, firewall or OBS build restricts WebRTC. Public playback depends on the external provider and has a delay. Choosing to join the call queue closes the embedded player.

## Show schedule

In Callers, open **Schedule** to add, edit or unlist a show. Enter dates in the studio computer’s local time zone. Listeners see their own local time at [Show schedule](https://radio.common-joe.com/call#schedule). Call-in windows are optional. A listing never opens a microphone, starts an OBS feed or accepts calls. The host controls the lines. Expired shows disappear automatically. With no upcoming shows the page says **Dates coming soon**. Keep the private schedule.json file with the other service data.

## Listener line

Share [the public page](https://radio.common-joe.com/call). This is a browser audio call with Joe. Callers connect through their browsers. Joe may record or broadcast accepted calls. Use a current browser over HTTPS, headphones and a stable connection. Keep the tab visible and the device awake. The page checks for open lines every eight seconds. Visitors can submit a display name and topic after consenting to possible recording and broadcast. The local mic check runs while they wait. Audio only flows once Joe selects a guest.

The line starts closed. The queue holds up to 12 connections including one active caller, with a 30-minute wait limit. Only the studio gets names and topics. Waiting callers see their place. The server relays 24 kHz mono PCM over secure WebSockets without storing the conversation. Allow about 400 kbps in each direction per connected participant. The studio may record locally. Disconnecting or signing out of the controlling studio closes the lines.

## Music

Add files or drag them onto Music. Wait for **Saved here** before reloading. The audio, queue order and selected track return in the same browser profile. Playback starts paused at the beginning of the selected track. Removing a track deletes its saved copy from that queue. Keep your original files. If storage is unavailable, the queue still works for the current session.

The **loop button** in the Music transport repeats the current track when it ends (repeat-one), so a music bed keeps playing under the show. The setting is saved per browser (`radiodeck.loop`). Manual Next still skips to the next track.

## Sample pads

All twelve keys play short audio clips bundled with the studio. No outside sound host is needed. Hover over a pad for its duration. The line under the name counts down during playback. You can layer pads or stop them all with Esc. Custom uploads take priority over the defaults and survive a reload. Right-click a custom pad to restore the bundled clip.

See [sample credits and durations](SAMPLES.md). Run `npm run test:pads` to check offline decoding, live output, recording, stopping and saved overrides.

## On this device

Queued music, finished takes and custom pads live in IndexedDB for this browser profile and origin. Download important takes. Clearing site data, private browsing or storage eviction can remove them. Unfinished recordings stay in memory. Sessions and browser storage are independent. Anyone who controls the local browser profile may be able to read its files. News edits reset on reload. Recordings are WebM/Opus or a browser-supported fallback. No broadcast stream goes public.

Press 1 through = for pads, Esc to cut pads, Space to play or pause a track, M to mute, R to record or stop, P to pause or resume a recording, F to mark, C to hang up the active caller and T to toggle the prompter. Drop a file on a pad to replace it, right-click to reset it, or drop multiple songs onto Music.

## Service and tests

- `server.js` serves the login and gated app, checks origin and host, limits login attempts and expires sessions after 12 hours. It listens on loopback. `DECK_ORIGIN` must match the public HTTPS origin behind nginx. The proxy must set Host and overwrite X-Real-IP. Restarting invalidates existing sessions.
- News feeds and optional structured AI copy live in news.js. Use DECK_WRITER to override the model. The VPS user service optionally loads ~/.radio-deck/studio.env with mode 600.
- The call relay lives in lines.js. The two browsers share call-audio.js and line-worklet.js. Configure nginx to forward WebSocket upgrades for /line/ and overwrite X-Real-IP. The anonymous status endpoint /api/lines only reports whether lines are open or full.
- See [deployment notes](AGENT-SSH.md). Keep personal configuration outside the repository.
- Set CHROME_PATH if Chrome is outside the standard locations. Run npm test, npm run test:audio, npm run test:studio, npm run test:loop, npm run test:pads, npm run test:calls and npm run test:video. The video suite uses two independent Chrome processes for the private OBS connection, synthetic camera and audio, and a stubbed public video player. Tests use synthetic mics. The studio suite fetches live feeds and simulates a final browser speech result. The call suite uses separate studio and guest browser contexts and verifies the recorded audio. There are no paid model calls.
