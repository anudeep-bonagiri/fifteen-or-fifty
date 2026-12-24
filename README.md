# Fifteen or Fifty

For deaf and hard of hearing people who read live captions at a desk, a gate or a till. It marks the words the captions may have got wrong, and the person who said them confirms or corrects them on your screen, so nobody has to hear the answer.

Live page: https://anudeepb.tech/hackathon/ai-for-humanity

![The caption prints gate 13, the page asks, and the speaker taps 30](docs/media/wrong-gate.gif)

This is an educational prototype. It is not a medical device. This file describes only what runs today.

## What runs today

- **The first screen.** Two big slabs, 15 and 50. Tap one and it lands in a sample caption as confirmed by speaker. Two more questions follow, and any answer can be tapped again to change it. It needs no key and no mic.
- **Test clips.** Three saved runs with a computer voice over made-up cafe noise: a wrong gate, a line that is too noisy, and one the page misses.
- **The card.** Tap a marked word and the page shows the sentence with a blank in it, like "from gate ___ and you", so the speaker knows which word is meant.
  - With sound-alikes to offer, there are big buttons, up to three, and "Something else".
  - With none, it asks "Did you say 63?" with "Yes, 63" and "No, I said something else". That opens a keypad for numbers and a text box for words.
  - Back, Escape and the phone's Back button close it. Every green answer can be changed or undone.
- **A noisy line.** The speaker sees "Too noisy. Please say that again." The mic keeps listening, the card shows what it hears, and the repeat goes on a new line. In a saved clip nobody can repeat, and the card says so. Typing is the second choice.
- **Live captions from a mic.** With a speech key on the server, press "Use my mic". The sound goes from the browser to Deepgram (model nova-3) and the words come back live. Only final words are flagged. Once a card has been opened on a line, the line is frozen: later words start a new one, so an answer can never cover words it was not about. The code is in [lib/lines.ts](lib/lines.ts) and [app/useMic.ts](app/useMic.ts).
- **Five minutes at a time.** Near the end the page offers "Keep listening". Starting again keeps every line and answer. The mic also stops on Stop, when the page is hidden, and on any error.
- **The key stays on the server.** [app/api/token/route.ts](app/api/token/route.ts) mints a short-lived token for each start and each five minutes more: at most 5 in ten minutes and 12 in a day for one visitor. The count is kept in memory by each server copy, and the browser is what ends the five minutes, so a spending cap on the key is still the real limit. With no key the page hides the mic section.
- **The sound-alike table.** `npm run table` builds it from the public CMU pronouncing dictionary. It holds 81 words. Compared sound by sound they make 21 number pairs like fifteen and fifty, 13 pairs like can and can't, and 6 pairs of units.
- **The tests.** `npm test` runs 44 tests. `npm run stream-walk` drives the live captions at phone size with a fake speech service and no key: words that arrive while a card is open, sound sent again after an answer, a repeat, a restart. `npm run mic-walk` does the live path with a fake microphone and the real service.
- **Synthetic test clips.** `npm run clips` makes the first 60, `-- new` the next 60 and `-- fresh` the last 60, with macOS voices and made-up noise. No real person is recorded.

## The flag rule

**Flag any word that scored under 0.85.** Deepgram gives every word a score. That is the whole rule in [lib/risk.ts](lib/risk.ts), with two details: a number of several words, like "eight fifty", takes its lowest score, and when 3 or more words of a line and at least a third of it are under 0.6, the line gets one flag in place of many.

A number that scored high gets a thin line. It is not flagged, but it can be tapped.

Typed text has no scores. There, a number is flagged when it has a sound-alike, stands before a dose unit, or is a clock time. On a public-domain play of 20,733 words that is 27 flags on 0.18% of the words.

## How often is it wrong?

A one-line rule beat mine, so the page uses it.

My first rule flagged a number for what it is and ignored its score. My second had six limits, tuned on the first 60 clips. Then a review of this project pointed out that one line, any word under 0.85, did better than my second rule on the next 60 clips. But 0.85 was picked after looking at those. So I wrote down both rules and what would count as better, committed that, made 60 fresh clips with other sentences, voices and noise, and sent them once.

| Clips | Rule | Misheard, flagged | Heard right, flagged too | All words marked |
|---|---|---|---|---|
| First 60. The second rule was tuned on them. | First: what the word is | 5 of 32 | 119 of 181 | 20% |
| | Second: six limits | 25 of 32 | 34 of 181 | 15% |
| | One line: under 0.85 | 22 of 32 | 19 of 181 | 17% |
| Next 60. The 0.85 was picked after seeing them. | First: what the word is | 8 of 52 | 95 of 152 | 14% |
| | Second: six limits | 34 of 52 | 53 of 152 | 30% |
| | One line: under 0.85 | 37 of 52 | 29 of 152 | 37% |
| **Fresh 60. No rule had seen them.** | First: what the word is | 26 of 141 | 47 of 57 | 16% |
| | Second: six limits | 60 of 141 | 29 of 57 | 38% |
| | **One line: under 0.85** | **62 of 141** | **21 of 57** | **46%** |

The measure, set before the run, is the share of misheard words flagged less the share of right ones flagged: 7 for the one line, -8 for my second rule.

- **The fresh clips are much harder.** The captions misheard 141 of 198 risky words, against 32 of 213 and 52 of 204 before. At the loudest level 62 of 66 were misheard, so that level says little about any rule.
- **It marks a lot.** 46% of all words in the fresh clips carried a flag, 37% and 17% in the other two sets. That is a lot to read, and only real readers can say if it is too much.
- **58 of the 79 it missed were never printed**, so there was nothing to flag.
- **"Can't" came out as "can" nine times**, and two were flagged. The others scored 0.93 or more. No rule that reads the score can catch that.
- **A real sound-alike swap often scores high.** "Nine fifty" printed as 9:15 scored 0.92. The gate clip on the page was flagged in the saved run, and when I played the same clip into a fake mic, 13 came back scoring 0.85 or more and got only a thin line.
- **The word that was really said is rarely on a button:** 4 of 141, 0 of 52 and 1 of 32. If every thin-lined number is tapped too, 6, 3 and 5. That is why the card has a keypad.

The plans, with the exact rules and voices, are in [docs/TEST_PLAN.md](docs/TEST_PLAN.md), committed before the clips were made. One thing did change after a test: lib/risk.ts was edited after the second set was run, to fix a mistake that let two flags overlap. No limit changed, and the file says what the fix did to the counts. The captions, scores and timings of every clip are saved in [data](data), so `npm run scoreboard` gives these numbers again with no key. [docs/PROOF.md](docs/PROOF.md) has the records of the live runs.

I also tried to use the gaps between word timings, and dropped the idea. When Deepgram loses a word it stretches its neighbours over the hole, so there is no gap to find.

## What does not run yet

- **The mic without a key.** Live captions need `DEEPGRAM_API_KEY` on the server. Without it the mic section is hidden, and the first screen, the test clips and the typed box still work.
- **A room with no words.** When it is so loud that nothing comes back, the page shows nothing and cannot warn.
- **Names.** Words you type in ahead of time are not flagged yet.
- **Real voices.** Every test clip is a computer voice. The mic has been tested with a fake microphone playing those clips, not in a real room.
- **Real readers.** No deaf or hard of hearing person has tried it yet.

## Responsible AI

- **Limits.** A flag is a question, not a fix, and a word with no flag can still be wrong. It works for English numbers and units only.
- **Bias.** It does not treat every voice the same. In the fresh clips one voice had 6 of 18 risky words misheard and another 41 of 42. These are computer voices with a few clips each, so they do not measure real accents. A speaker the service hears badly will be asked to repeat more often, and that is a real cost.
- **Privacy.** With the mic on, the sound goes to Deepgram to be turned into words, and the page says so before the press. The page saves no sound and no transcript. Typed text never leaves the browser. What Deepgram keeps is set by its own terms, not by this page. The voice belongs to the person you are talking to, so ask them before you turn the mic on.
- **Ethics.** The risk is trusting it too much. A caption with no amber looks checked, so the page prints what it misses beside what it catches. It is not for clinical use, and it does not replace an interpreter or a written note.

## How it was made

I built this alone. I used the AI coding assistant Claude Code to help write the code. The idea, the choices and the checks are mine. The speech model is Deepgram nova-3.

## Data

- CMU pronouncing dictionary, from https://github.com/cmusphinx/cmudict. Its licence is in `data/cmudict/LICENSE`.
- The Importance of Being Earnest, from Project Gutenberg, https://www.gutenberg.org/ebooks/844. It is used only to measure how many words get a flag in ordinary talk. A play is not the same as live talk.
