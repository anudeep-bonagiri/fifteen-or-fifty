# Fifteen or Fifty

For deaf and hard of hearing people: captions that flag the risky numbers and let the speaker tap the right one.

Live page: https://anudeepb.tech/hackathon/ai-for-humanity

![The caption prints eight fifty, the page flags it, and the speaker taps 8:15](docs/media/wrong-time.gif)

This is an educational prototype. It is not a medical device. This file describes only what runs today.

## What runs today

- **The first screen.** Two big slabs, 15 and 50. Tap one and it lands in a sample caption as confirmed by speaker. Two more questions follow. It needs no key and no mic.
- **Test clips.** "Play a test clip" plays a synthetic voice over synthetic cafe noise and shows the captions that came back in a recorded run, plain and flagged. There are three: a wrong time, a lost number, and one that was all heard right.
- **Live captions from a mic.** With a speech key on the server, press "Use my mic" on the page. The sound goes from the browser to Deepgram (model nova-3) and the words come back live. Plain captions show on one side and flagged captions on the other. Only final words are flagged. The mic stops on Stop, after 60 seconds, when the page is hidden, and on any error. The page keeps nothing. The code is in [app/useMic.ts](app/useMic.ts).
- **The key stays on the server.** [app/api/token/route.ts](app/api/token/route.ts) mints a short-lived token. The browser opens the socket with that token as a "bearer" subprotocol. With no key on the server the page hides the mic section.
- **The tap card.** Tap an amber word and the page becomes a card with big buttons. The speaker taps what they said and the word turns green, marked as confirmed by speaker. When there is no sound-alike to offer, or none is right, the speaker types it.
- **The sound-alike table.** `npm run table` builds it from the public CMU pronouncing dictionary. It holds 81 words (numbers, dose units, negations) and 40 sound-alike pairs, such as fifteen and fifty, or eight, eighteen and eighty. It gives the second guess, because the speech service does not.
- **The flag rule.** [lib/risk.ts](lib/risk.ts) reads the score Deepgram gives each word and decides what to ask about. It is plain code and makes no model call. The rule is below.
- **The tests.** `npm test` runs 29 tests. One of them reads a public-domain play of 20,733 words, typed, with no scores, and checks that under 10% of words are flagged. The measured share is 0.13%.
- **Synthetic test clips.** `npm run clips` makes 20 sentences at three noise levels, 60 clips, with macOS voices. `npm run clips -- new` makes the second set of 60. The cafe noise is also synthetic: four other macOS voices talking at once, plus pink noise. No real person is recorded.
- **The mic walk.** `npm run mic-walk` drives the page in Chrome with a fake microphone that plays a test clip. It checks that words arrive, a number is marked, the tap card opens, the tap turns the word green, and Stop releases the mic. It also checks a refused mic, no mic, and a token error. It never opens the real microphone.

## The flag rule

1. A number, a clock time or a dose unit is flagged when its score is under 0.95. "Eight fifty" after "at" is one time, 8:50, and takes the lower score of its two words.
2. At 0.95 or more it gets a thin line instead of a flag. It can still be tapped.
3. A plain word under 0.85 is flagged when it stands where a number belongs, like after "room" or "at", or before "hours" or "dollars".
4. Any other word is flagged when its score is under 0.6.
5. can and can't are flagged under 0.7.
6. When 3 or more words of a line, and at least a third of it, are under 0.6, the whole line gets one flag: too noisy.

Typed text has no scores. There, a number is flagged when it has a sound-alike, stands before a dose unit, or is a clock time.

I also tried to use the gaps between word timings, and dropped the idea. When Deepgram loses a word it stretches its neighbours over the hole, so there is no gap to find.

## How often is it wrong?

The first rule ignored the score for numbers. On the first 60 clips the captions misheard 32 of 213 risky words (numbers, clock times, dose units, can and can't). That rule flagged 5 of the 32, and also flagged 119 of the 181 that were heard right.

I tuned the new rule on those same clips, so its result there is practice, not proof. Then I wrote down the rule and what would count as better or worse, made 20 new sentences with ten other voices and other doses and times, and sent those 60 clips through Deepgram once. Both rules were scored on the same words.

| | Misheard, flagged | Heard right, flagged too | Caption words marked |
|---|---|---|---|
| First rule, first 60 clips | 5 of 32 | 119 of 181 | 20% |
| New rule, same clips, tuned on them | 25 of 32 | 34 of 181 | 15% |
| **First rule, 60 new clips** | 8 of 52 | 95 of 152 | 14% |
| **New rule, 60 new clips** | **34 of 52** | **53 of 152** | 30% |

| New rule on the new clips | Misheard, flagged | Heard right, flagged too | Caption words marked |
|---|---|---|---|
| quiet, noise at -18 dB | 1 of 3 | 12 of 65 | 9% |
| cafe, -8 dB | 4 of 10 | 23 of 58 | 23% |
| loud, -2 dB | 29 of 39 | 18 of 29 | 63% |

- **It is better on both counts.** It flags more of the wrong words and fewer of the right ones than the first rule.
- **It did not reach the bar I set.** I wanted at least half of the misheard words flagged (it got 65%) and at most 30% of the right ones (it got 35%).
- **Most of the gain is in the loud clips.** In the quiet and cafe clips it caught 5 of 13 and the first rule caught 3.
- **21 of the 34 were caught by the noisy line flag.** That flag covers every word of a line, which is why more words are marked in all.
- **No threshold was changed after the run.** I fixed one coding mistake that made two flags overlap in one clip. It added one flag and changed nothing in the two middle columns.

What it still misses: 18 of the 52. Eight of them are in two loud clips where Deepgram sent back no words at all, so there is nothing to flag. Others were printed wrong with a high score, like "can" for "can't" at 0.999.

The order can be checked in the git log: the rule, then the new sentences, then the run. The captions, scores and timings are saved in [data/heard-first.json](data/heard-first.json) and [data/heard-new.json](data/heard-new.json), so `npm run scoreboard` gives these numbers again with no key. How a word is counted, and the plan written before the run, are at the top of [scripts/scoreboard.mjs](scripts/scoreboard.mjs). [docs/PROOF.md](docs/PROOF.md) has the records of the earlier runs.

## What does not run yet

- **The mic without a key.** Live captions need `DEEPGRAM_API_KEY` on the server. Without it the mic section is hidden, and the first screen, the test clips and the typed box still work.
- **A clip with no words.** When the room is so loud that nothing comes back, the page shows nothing and cannot warn. It does not measure the sound itself.
- **Names.** Words you type in ahead of time are not flagged yet.
- **Confident mistakes.** A word that is wrong with a high score gets no flag. The thin line under a number means it scored high, not that it is right.
- **Real voices.** Every test clip is a synthetic voice. The mic has been tested with a fake microphone playing those clips, not in a real room.
- **Real readers.** It has not been tested with a deaf or hard of hearing reader.

## Responsible AI

- **Limits.** A flag is a question, not a fix. A flagged word is right only after the speaker taps. A word with no flag can still be wrong: 18 of 52 were. It works for English numbers and units only.
- **Bias.** It does not treat every voice the same. Among the ten voices of the new clips, one had 2 of 18 risky words misheard and another 11 of 24, and false alarms ran from 3 of 20 right words to 7 of 14. These are synthetic voices with a few clips each, so they do not measure real accents. A speaker the service hears badly will be asked to repeat more often, and that is a real cost.
- **Privacy.** With the mic on, the sound goes to Deepgram to be turned into words, and the page says so before the press. The page stores no sound and no transcript. Typed text never leaves the browser. What Deepgram keeps is set by its own terms, not by this page. The voice belongs to the person you are talking to, so ask them before you turn the mic on.
- **Ethics.** The risk is trusting it too much. A caption with no amber looks checked, so the page prints what it misses beside what it catches. It is not for clinical use, and it does not replace an interpreter or a written note.

## How it was made

I built this alone. I used the AI coding assistant Claude Code to help write the code. The idea, the choices and the checks are mine. The speech model is Deepgram nova-3.

## Data

- CMU pronouncing dictionary, from https://github.com/cmusphinx/cmudict. Its licence is in `data/cmudict/LICENSE`.
- The Importance of Being Earnest, from Project Gutenberg, https://www.gutenberg.org/ebooks/844. It is used only to measure how many words get a flag in ordinary talk. A play is not the same as live talk.
