<p align="center"><img src="docs/hero.png" alt="Captain Brindle on Lantern Rock, the floating Lost and Found office" width="100%"></p>

<h1 align="center">Brindle's Lost & Found Hotline</h1>

<p align="center"><b>Call a retired sky-pirate who helps you find what you lost, and remembers you the next time you ring.</b><br>
A voice-first character built on Twilio ConversationRelay, for the Twilio Voice AI Hackathon, Track 2: The Voice-First NPC.</p>

<p align="center">
<a href="https://brindle-hotline.onrender.com">Play in the browser</a> ·
<a href="docs/ARCHITECTURE.md">Architecture</a> ·
<a href="LICENSE">MIT licence</a>
</p>

## What it is

Captain Brindle runs the Lost & Found office on Lantern Rock, a floating island above a night harbor. You call her and tell her what you lost: your keys, your nerve, a song you can't remember, a friend you drifted from. She treats every loss as worth finding and turns it into a three-stage hunt. Each stage she gives you one clue and one small thing to do. When you call back and report in, she moves the hunt forward and hands you a relic, a small named trinket for your pockets.

She remembers you. Your name, what you lost, where the hunt stands, which relics you hold and how much she trusts you all carry over to the next call, so the greeting changes the second time you ring. At trust 80 she finally tells you about the ship she lost herself.

While you talk, the web page shows the scene live: Brindle's mood, the trust meter, the quest log and the relic shelf update on every turn, and three crew members light up as each part of the system works.

| Crew member | What it stands for |
| --- | --- |
| **Ears**, the owl radio operator | Twilio ConversationRelay: live speech recognition, turn-taking and barge-in on the call |
| **Quill**, the lantern sprite | The character brain that writes Brindle's next line, streamed token by token |
| **Ledger**, the parrot | Caller memory: name, hunt stage, relics and trust, keyed by a salted hash of the phone number |
| **Captain Brindle** | The voice the caller hears, spoken by Twilio's Google text to speech voice |

## Try it

- **Browser line (works now):** open https://brindle-hotline.onrender.com in Chrome or Edge, press **Ring Brindle** and talk, or type in the box. The free server sleeps when idle, so the first load can take about a minute.
- **Phone line:** the phone number goes here once the Twilio number is live. The browser line runs the exact same server code and WebSocket protocol as the phone call.
- **Watch a phone call live:** open the page with `?live` (or tick *Show live phone calls*) and the scene follows any call in progress.

## How it works

```
Caller's phone
   │  PSTN
   ▼
Twilio number ──POST /twiml──▶ Brindle server (Node)
   │                               │ looks up caller memory, returns TwiML:
   │                               │ <Connect><ConversationRelay url="wss://…/relay"
   │                               │   welcomeGreeting="(personal greeting)" ttsProvider="Google"
   │                               │   interruptible="any" dtmfDetection="true"/>
   ▼                               ▼
ConversationRelay ◀──WebSocket /relay──▶ Session
 speech to text                        │ prompt → character brain (streamed)
 text to speech                        │ interrupt → stop and trim history to what was heard
 barge-in, DTMF                        │ dtmf 1 → repeat clue, 0 → list relics
                                       ├──▶ caller memory (trust, quest, relics, facts)
                                       └──▶ live board (Server-Sent Events) ──▶ game page
```

- **Streaming:** the brain streams its reply and the server forwards speakable text to ConversationRelay as it arrives, so Twilio starts speaking before the whole line is written. In local tests the first words reached the socket in about 0.3 to 0.7 seconds.
- **Interruptions:** when the caller talks over Brindle, ConversationRelay sends `interrupt` with the part the caller actually heard. The server cancels the reply in flight and rewrites Brindle's last line in the history to only that part, so she never assumes the caller heard the rest.
- **Game state without breaking the voice:** each reply is the spoken line, then a `@@` marker and one line of JSON (mood, trust change, quest stage, relic, facts to remember). A small splitter speaks everything before the marker and never lets the JSON reach the caller.
- **Memory and privacy:** phone numbers are never stored. Each caller is a salted SHA-256 key. Trust changes are clamped to plus or minus five per turn.
- **Safety:** if a loss sounds serious, such as grief, health or safety, Brindle drops the game and points the caller to a real person who can help.
- **Fallbacks:** the brain tries the configured model providers in order and only falls through when nothing has been spoken yet. If every provider fails, Brindle says the line crackled and asks the caller to repeat.
- **Security:** `/twiml` checks the `X-Twilio-Signature` header when `TWILIO_AUTH_TOKEN` is set. The outbound call trigger and the browser line are rate limited, with a daily turn cap.

## Run it yourself

```bash
git clone https://github.com/ALENZACODES/brindle-hotline
cd brindle-hotline
npm install
cp .env.example .env   # add at least one model key
npm test               # unit tests
npm start              # http://localhost:8080
node scripts/simulate-call.js ws://localhost:8080/relay   # replay a scripted call over the ConversationRelay protocol
```

To put it on a phone number:

1. Deploy the server somewhere with a public HTTPS URL (the repo includes `render.yaml` for Render's free tier).
2. In the Twilio Console, upgrade the account (ConversationRelay is not on trial accounts; the hackathon offers a promo code for this), buy or keep a number, and set its **A call comes in** webhook to `https://YOUR-HOST/twiml` (HTTP POST).
3. Set `TWILIO_AUTH_TOKEN` so webhooks are verified. Add `TWILIO_ACCOUNT_SID` and `TWILIO_NUMBER` to turn on the **Call me** button for outbound calls.

## Configuration

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | First choice for the character brain (default `gemini-flash-lite-latest`) |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Second choice |
| `COHERE_API_KEY` | Third choice |
| `TTS_PROVIDER`, `TTS_VOICE` | ConversationRelay voice (default Google `en-GB-Chirp3-HD-Aoede`) |
| `TWILIO_AUTH_TOKEN` | Verifies webhook signatures |
| `TWILIO_ACCOUNT_SID`, `TWILIO_NUMBER` | Enables the outbound **Call me** trigger |
| `MEMORY_FILE`, `MEMORY_SALT` | Where caller memory is saved, and the hash salt |
| `DAILY_TURN_CAP` | Turns allowed per day across all callers (default 600) |

## Project layout

```
src/server.js      HTTP routes, TwiML, WebSocket upgrade, live board, outbound calls
src/session.js     one conversation over the ConversationRelay protocol
src/brain.js       streaming model providers and the reply splitter
src/character.js   Captain Brindle's persona, rules and greetings
src/memory.js      caller memory with hashed keys
public/            the game scene (canvas, no frameworks) and the browser line
scripts/           call simulator
test/              unit tests (node --test)
```

## Credits

Made by John K in Toronto, Ontario. All art is drawn in code for this project. MIT licence.
