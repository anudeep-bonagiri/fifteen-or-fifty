# Fifteen or Fifty

For deaf and hard of hearing people: captions that flag the risky numbers and let the speaker tap the right one.

This is an educational prototype. It is not a medical device. This file describes only what runs today.

## What runs today

- **The first screen.** Two big slabs, 15 and 50. Tap one and it lands in a sample caption as confirmed by speaker. Two more questions follow. It needs no key and no mic.
- **Test clips.** "Play a test clip" plays a synthetic voice over synthetic cafe noise and shows the captions that came back in a recorded run, plain and flagged.
- **Live captions from a mic.** With a speech key on the server, press "Use my mic" on the page. The sound goes from the browser to Deepgram (model nova-3) and the words come back live. Plain captions show on one side and flagged captions on the other. Only final words are flagged. The mic stops on Stop, after 60 seconds, when the page is hidden, and on any error. The page keeps nothing. The code is in [app/useMic.ts](app/useMic.ts).
- **The key stays on the server.** [app/api/token/route.ts](app/api/token/route.ts) mints a short-lived token. The browser opens the socket with that token as a "bearer" subprotocol. With no key on the server the page hides the mic section.
- **The tap card.** Tap an amber word and the page becomes a card with big buttons. The speaker taps what they said and the word turns green, marked as confirmed by speaker.
- **The sound-alike table.** `npm run table` builds it from the public CMU pronouncing dictionary. It holds 79 words (numbers, dose units, negations) and 38 sound-alike pairs, such as fifteen and fifty, or eight, eighteen and eighty.
- **The rule tagger.** [lib/risk.ts](lib/risk.ts) marks numbers that have a sound-alike, any number before a dose unit (2.5 mg and 1,500 units too), clock times, and milligrams against kilograms and micrograms. It marks can and can't only when the speech score is low. It uses fixed rules and makes no model call.
- **The tests.** `npm test` runs 26 tests. One of them reads a public-domain play of 20,733 words and checks that under 10% of words are flagged. The measured share is 0.13%.
- **Synthetic test clips.** `npm run clips` makes 20 sentences at three noise levels, 60 clips, with macOS voices. The cafe noise is also synthetic: four other macOS voices talking at once, plus pink noise. No real person is recorded.
- **The mic walk.** `npm run mic-walk` drives the page in Chrome with a fake microphone that plays a test clip. It checks that words arrive, a number is flagged, the tap card opens, the tap turns the word green, and Stop releases the mic. It also checks a refused mic, no mic, and a token error. It never opens the real microphone.

## The scoreboard

`npm run scoreboard` sends all 60 clips once through Deepgram's live socket and writes [data/results.json](data/results.json). The page reads that file. How a word is counted is written at the top of [scripts/scoreboard.mjs](scripts/scoreboard.mjs), and it was written before the run. The run of 2026-12-24 is recorded in [docs/PROOF.md](docs/PROOF.md).

The 60 clips hold 213 risky words: numbers, clock times, dose units, can and can't.

| Noise against the voice | Risky words | Misheard | Flagged | Missed | Heard right, flagged too |
|---|---|---|---|---|---|
| quiet, -18 dB | 71 | 2 | 0 | 2 | 43 of 69 |
| cafe, -8 dB | 71 | 7 | 0 | 7 | 43 of 64 |
| loud, -2 dB | 71 | 23 | 5 | 18 | 33 of 48 |
| all | 213 | 32 | 5 | 27 | 119 of 181 |

- The captions misheard 32 risky words. The rules flagged 5 of them and missed 27.
- 21 of the 32 were dropped or printed as a plain word, like "the" for "eighty". None of those got a flag. A flag can only sit on a word the caption prints.
- 11 were printed as another number. 5 of those were flagged.
- All 10 misheard can and can't were missed.
- 141 of 706 caption words carried a flag (20.0%). The test sentences are packed with numbers, so this is not the share in ordinary talk.
- The voices and the noise are synthetic. These counts say nothing yet about real rooms or real voices.

The first full run showed two bugs in the counting: a price written for a time ("$4.50" for "four fifty") was counted as a mishearing, and a caption number was lined up against the wrong word. Both were fixed with tests, the flag rules were left alone, and the numbers above come from a fresh run. Both runs are in docs/PROOF.md.

## What does not run yet

- **The mic without a key.** Live captions need `DEEPGRAM_API_KEY` on the server. Without it the mic section is hidden, and the first screen, the test clips and the typed box still work.
- **Lost words.** When noise removes a word or turns a number into a plain word, nothing is flagged. That was 21 of the 32 mishearings.
- **Numbers spoken with "point".** "Two point five milligrams" written as words is flagged as 5, not 2.5. Written as "2.5" it is flagged right.
- **Names.** Words you type in ahead of time are not flagged yet.
- **A noise warning.** The page does not yet say when a room is too loud to trust.
- **Real voices.** Every test clip is a synthetic voice. The mic has been tested with a fake microphone playing those clips, not in a real room.
- **Real readers.** It has not been tested with a deaf or hard of hearing reader.

## Privacy and limits

- With the mic on, the sound goes to Deepgram to be turned into words. The page stores no sound and no transcript. Typed text never leaves the browser.
- The rules are for English numbers and units only. Synthetic voices do not stand for all accents, and the test says nothing about which voices are misheard more.
- A flag is a question, not a fix. A flagged word is right only after the speaker taps.

## How it was made

I built this alone. I used the AI coding assistant Claude Code to help write the code. The idea, the choices and the checks are mine. The speech model is Deepgram nova-3.

## Data

- CMU pronouncing dictionary, from https://github.com/cmusphinx/cmudict. Its licence is in `data/cmudict/LICENSE`.
- The Importance of Being Earnest, from Project Gutenberg, https://www.gutenberg.org/ebooks/844. It is used only to measure how many words get a flag in ordinary talk. A play is not the same as live talk.
