# Architecture

![Architecture](architecture.png)

## Call flow

1. A caller dials the Twilio number. Twilio sends `POST /twiml` with the caller's number.
2. The server checks the `X-Twilio-Signature`, hashes the number with a salt, loads that caller's memory and builds a personal greeting.
3. It answers with TwiML: `<Connect><ConversationRelay>` pointing at `wss://HOST/relay`, with the greeting as `welcomeGreeting`, Google text to speech, `interruptible="any"` and DTMF on. The hashed key rides along as a `<Parameter>`, so the WebSocket never sees the phone number.
4. ConversationRelay opens the WebSocket and sends `setup`. The server creates a `Session`.
5. Each final `prompt` (the caller's transcribed words) goes to the character brain with Brindle's persona and the caller's memory in the system prompt. The reply streams back; every speakable piece is forwarded at once as a `text` message, and `last: true` closes the turn.
6. After the `@@` marker the reply carries one line of JSON. The server applies it to memory (trust, name, quest stage, relic, facts) and pushes a board event to any page watching `/api/live`.
7. If the caller talks over Brindle, ConversationRelay sends `interrupt` with `utteranceUntilInterrupt`. The server aborts the stream and trims Brindle's last line in the history to what the caller heard.
8. Keypad: 1 repeats the current clue, 0 lists the caller's relics.
9. When the caller says goodbye, the reply sets `end_call`; the server sends `end` and Twilio hangs up through the `<Connect action>` URL. The visit count goes up for next time.

## Browser line

The page opens the same `/relay` WebSocket with `?mode=browser` and speaks the same messages: `setup`, `prompt`, `interrupt`. Speech in uses the browser's speech recognition and speech out uses the browser's own voices, so testing costs nothing. Talking over Brindle cancels her speech and sends `interrupt` with the sentences she finished.

## Why ConversationRelay

Twilio handles speech recognition, text to speech and turn-taking on the live call, so the server only deals in text. That keeps the whole brain in about 600 lines of plain Node with one dependency (`ws`), and it lets the browser line reuse the exact same session code.

## Limits

- Caller memory lives in a JSON file. Render's free tier has no persistent disk, so memory resets when the service restarts. A small database would fix that.
- The free server sleeps after idle time. Twilio's webhook can time out on a cold start, so the live number should run on an always-on instance.
