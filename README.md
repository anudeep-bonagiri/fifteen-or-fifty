# Fifteen or Fifty

For deaf and hard of hearing people who read live captions at a desk, a gate or a till. Two speech models listen to the same person. Where a word is in doubt, that person confirms or corrects it on your screen, so nobody has to hear the answer.

**Tested on 900 noisy clips of real people it was never tuned on: it flags 206 of the 272 misheard words, and asks about 93 of the 787 right ones.** The simple rule, ask about any word with a low score, flags 184 and asks about 149. The pass mark was committed before the run. [The numbers](#how-well-does-it-work)

Live page: https://anudeepb.tech/hackathon/ai-for-humanity

![The caption prints $38, the page asks, and the speaker taps $13](docs/media/wrong-price.gif)

This is an educational prototype. It is not a medical device. This file describes only what runs today.

An earlier test, with an earlier rule, on computer voices in a very loud hall:

![Computer voices in a loud room: plain captions marked 0 of 141 wrong words. Fifteen or Fifty marked 58](docs/media/ours-vs-theirs.png)

## Run it

Node 24. The first screen and the test clips need no key.

```sh
git clone https://github.com/anudeep-bonagiri/fifteen-or-fifty && cd fifteen-or-fifty
npm install
npm run dev      # the page, at http://localhost:3000
npm test         # 75 tests
```

For the live mic, put `DEEPGRAM_API_KEY=` and your own key in `.env.local`. Without it the page hides the mic.

## What runs today

- **The first screen.** Two big slabs, 15 and 50. Tap one and it lands in a sample caption as confirmed by speaker. Two more questions follow, and any answer can be tapped again to change it. It needs no key and no mic.
- **Test clips.** Four saved runs with a computer voice over made-up noise, shown with the saved replies of both models: a wrong price, lost words, a line that is too noisy, and one the page misses.
- **The card.** Tap a marked word and the page shows the sentence with a blank in it, like "Your total is ___", so the speaker knows which word is meant.
  - Big buttons, up to three: what the caption printed, what the second model heard, and a sound-alike. And "Something else".
  - With only one to offer, it asks "Did you say 63?" with "Yes, 63" and "No, I said something else". That opens a keypad for numbers and a text box for words.
  - Back, Escape and the phone's Back button close it. Every green answer can be changed or undone.
- **A noisy line.** The speaker sees "Too noisy. Please say that again." The mic keeps listening, the card shows what it hears, and the repeat goes on a new line. When the second model made something of the line, that is one tap away. In a saved clip nobody can repeat, and the card says so. Typing is the second choice.
- **Live captions from a mic.** With a speech key on the server, press "Use my mic". The sound goes from the browser to Deepgram (model nova-3) and the words come back live. Each finished piece also goes through [app/api/second/route.ts](app/api/second/route.ts) to Whisper large, which Deepgram runs too, together with the piece before it, because Whisper hears better with more to go on. The words never wait for it: they show at once and turn amber when it answers. After 6 seconds without an answer the score alone decides. Once a card has been opened on a line, the line is frozen: later words start a new one, so an answer can never cover words it was not about. The code is in [lib/lines.ts](lib/lines.ts) and [app/useMic.ts](app/useMic.ts).
- **Lost words.** When nova-3 shows words while it listens and then drops them all, the page says "Lost words. Say it again?" and asks for a repeat.
- **Five minutes at a time.** Near the end the page offers "Keep listening". Starting again keeps every line and answer. The mic also stops on Stop, when the page is hidden, and on any error.
- **The key stays on the server.** [app/api/token/route.ts](app/api/token/route.ts) mints a short-lived token for each start and each five minutes more: at most 5 in ten minutes and 12 in a day for one visitor. The count is kept in memory by each server copy, and the browser is what ends the five minutes, so a spending cap on the key is still the real limit. The second listener takes pieces of at most 15 seconds, 150 in ten minutes and 600 in a day. With no key the page hides the mic section.
- **The sound-alike table.** `npm run table` builds it from the public CMU pronouncing dictionary. It holds 81 words. Compared sound by sound they make 21 number pairs like fifteen and fifty, 13 pairs like can and can't, and 6 pairs of units. It gives the third choice on the card.
- **The tests.** `npm test` runs 75 tests. `npm run stream-walk` drives the live captions at phone size with fake speech models and no key: words that arrive while a card is open, sound sent again after an answer, a repeat, a restart, words that vanish, a second model that answers late, hears nothing or does not answer at all. `npm run mic-walk` does the live path with a fake microphone and the real service.
- **Synthetic test clips.** `npm run clips` makes the first 60, `-- new` the next 60 and `-- fresh` the last 60, with macOS voices and made-up noise. No real person is recorded in those.
- **Real test clips.** [scripts/real_clips.py](scripts/real_clips.py) picks 260 lines of recorded people from two public sets, by a rule and a fixed seed, and mixes in recorded rooms. [scripts/unseen_clips.py](scripts/unseen_clips.py) picks 300 more, from other people, with other rooms. The sound stays out of this repo.

## Which words does it ask about?

**It puts four signals together.** Two models hear the same sound. nova-3 writes the caption and scores every word. Whisper large is never told what nova-3 heard. The rule is in [lib/ask.ts](lib/ask.ts):

1. **A number, a clock time, a unit, or can / can't:** ask when Whisper did not hear the same.
2. **Any other word:** ask when Whisper did not hear it and nova-3 scored it under 0.8.
3. **More than the caption shows:** ask where Whisper heard a number, a unit or a can't, or two or more other words, and the caption has nothing.
4. **Silence:** when Whisper heard no words at all, ask for that piece again.
5. **Words that vanish:** when nova-3 showed words and then dropped every one of them, say so.

Both readings are put into one spelling first, so "5AM", "5 a.m." and "05:00AM" are the same, and so are "12 40", "12:40" and "1240". When at least half of a line, and 3 words or more, are in doubt by point 2 with a score under 0.6, the line gets one flag. Other numbers get a thin line. They are not in doubt, but they can be tapped.

When Whisper gives no answer, a simpler rule stands in: any word that scored under 0.85. Typed text has no sound, so there a number is flagged when it has a sound-alike, stands before a dose unit, or is a clock time.

Whisper never writes in the caption, because it makes words up. On 16 clips of noise with nobody speaking to it, it wrote words for 9, such as "Thank you for watching!".

## How well does it work?

### On new people, in new rooms

300 lines at three noise levels, so 900 clips of 118 people. None of them, and none of the rooms, were in an earlier test. The rule was frozen, and the pass mark committed, before a single clip was fetched. Then every clip was sent once, cut into pieces the way the page does it.

| 900 clips of new people | Misheard, flagged | Heard right, flagged too | All words marked | Truth on a button |
|---|---|---|---|---|
| One line: under 0.85 | 184 of 272 | 149 of 787 | 32% | 3 |
| The rule before: two listeners disagree | 161 of 272 | 126 of 787 | 12% | 34 |
| **Four signals, what the page uses** | **206 of 272** | **93 of 787** | **18%** | **34** |

| By noise | One line: misheard / right flagged | The page: misheard / right flagged |
|---|---|---|
| quiet, noise at -10 dB, 300 clips | 19 of 35 / 41 of 318 | 18 of 35 / 22 of 318 |
| busy, -3 dB, 300 clips | 50 of 68 / 46 of 285 | 55 of 68 / 30 of 285 |
| loud, +3 dB, 300 clips | 115 of 169 / 62 of 184 | 133 of 169 / 41 of 184 |

- **It passed.** It had to catch at least as many as the one-line rule, flag at least a fifth fewer right words, mark fewer words, have the truth on a button more often, and beat the rule before it by 5 points. All five held.
- **Where the gain comes from.** Whisper takes away the false alarms. The mark for lost words adds the extra catches: without it the rule catches 184, the same as one line.
- **It isn't better everywhere.** On the lines with labelled accents it caught 36 of 57 and the one-line rule 42.
- **A room with nobody speaking to the mic** still sets it off, because people talk in the background: 17 of 60 five-second clips, against 15 for the one-line rule.
- **What it misses.** 66 of the 272. "Can't" printed as "can", or "cannot" as "can", happened 15 times and 5 were flagged.

A second script that shares no counting code sees 8 of the 1,059 words differently. By hand, 2 of those were the first count's mistake.

### The test before it, on real people

260 other lines, 780 clips, in a real cafeteria, restaurant, street and station. The two-listener rule did not pass that one: it caught fewer words than one line of code. So these clips were used to make the rule above, and its numbers here are practice, not proof.

| 780 clips of real people | Misheard, flagged | Heard right, flagged too | All words marked | Truth on a button |
|---|---|---|---|---|
| One line: under 0.85 | 241 of 345 | 134 of 576 | 38% | 12 |
| Two listeners disagree, the rule before | 193 of 345 | 101 of 576 | 16% | 46 |
| Four signals, made with these clips | 275 of 345 | 76 of 576 | 24% | 45 |

- **Most of what goes wrong is silent.** 236 of the 345 were never printed at all.
- **It's uneven.** Jamaican English speakers had 24 of 45 risky words misheard and Indian English speakers 7 of 39, from 11 and 10 lines each. All 29 accents are in [the test plan](docs/TEST_PLAN.md). The groups are small, so read them as counts.
- **Another second listener wouldn't help.** I tried Whisper large-v3, NVIDIA Parakeet and NVIDIA Canary on the same clips, with the two-listener rule. All three did worse than the one the page uses.
- **What's thin in both sets.** Hardly any prices, doses or times like "nine fifty". People in these recordings rarely say them.

### On computer voices, in made-up noise

This is how the fourth rule, two listeners, was made. The first flagged a number for what it is. The second had six limits I tuned by hand. A review pointed out that one line, any word under 0.85, might beat it, and it did. Another review said that was still weak, so I tried a second listener. For the last three I wrote down what would count as better and committed it before the run.

| Clips | Rule | Misheard, flagged | Heard right, flagged too | All words marked |
|---|---|---|---|---|
| First 60. Used to tune the second rule and the two listeners. | First: what the word is | 5 of 32 | 119 of 181 | 20% |
| | Second: six limits | 25 of 32 | 34 of 181 | 15% |
| | One line: under 0.85 | 22 of 32 | 19 of 181 | 17% |
| | Two listeners disagree | 25 of 32 | 5 of 181 | 9% |
| Next 60. Used to pick 0.85 and to tune the two listeners. | First: what the word is | 8 of 52 | 95 of 152 | 14% |
| | Second: six limits | 34 of 52 | 53 of 152 | 30% |
| | One line: under 0.85 | 37 of 52 | 29 of 152 | 37% |
| | Two listeners disagree | 39 of 52 | 12 of 152 | 18% |
| **Fresh 60. No rule was tuned on them.** | First: what the word is | 26 of 141 | 47 of 57 | 16% |
| | Second: six limits | 60 of 141 | 29 of 57 | 38% |
| | One line: under 0.85 | 62 of 141 | 21 of 57 | 46% |
| | **Two listeners disagree** | **58 of 141** | **13 of 57** | **32%** |

| Fresh clips, by noise | One listener: misheard / right flagged | Two listeners: misheard / right flagged |
|---|---|---|
| quiet, noise at -10 dB | 22 of 35 / 10 of 31 | 24 of 35 / 8 of 31 |
| busy, -3 dB | 24 of 44 / 8 of 22 | 21 of 44 / 3 of 22 |
| loud, +3 dB | 16 of 62 / 3 of 4 | 13 of 62 / 2 of 4 |

- **On the fresh clips the two-listener rule does not catch more.** It catches 4 fewer than the one-line rule. It asks less about words that were right, 13 times against 21, and marks a third of the words instead of almost half.
- **The answer is on a button far more often:** 19 of the 141 against 4 on the fresh clips, and 37 of 84 against 1 on the first two sets.
- **The fresh clips are much harder.** The captions misheard 141 of 198 risky words, against 32 of 213 and 52 of 204 before. 62 of the 83 it missed were never printed at all. In a hall that loud it does not work.
- **"Can't" came out as "can" nine times**, and two were flagged. Mostly both models heard "can".
- **Both can be wrong the same way.** "Nine fifty" came out as 9:15 from both. That clip is on the page as "A miss".
- **Delay.** On the fresh clips Whisper answered in 1.2 seconds in the middle case and 5.3 at worst. On the 900 clips of new people it was 0.8 seconds in the middle case, 10 of 1,488 answers took over 6 seconds, and the slowest took 36. Live, with a clip played into a fake mic, 1.4 and 2.5. Only the amber waits for it, never the words.
- **Cost.** Deepgram lists nova-3 and Whisper large at $0.0048 a minute each, and Whisper hears most sound twice. On the 900 clips both together came to about 1.2 cents for a minute of talk. Whisper takes only a few requests at a time on one account, so with many visitors at once some pieces would fall back to the score alone.

Whisper was picked from five candidates on the first two sets. Where nova-3 was wrong, Whisper had the truth for 37 of 84 words, Google's Gemini Transcribe 1 for 19, and Deepgram nova-2, enhanced and base for 13, 5 and 3.

The plans, with the exact rules, voices and noise, are in [docs/TEST_PLAN.md](docs/TEST_PLAN.md). The git log shows each one before its run. One thing did change after a test: the second rule's file was edited after its run, to fix a mistake that let two flags overlap. No limit changed, and the plan says what the fix did to the counts. Everything the models heard is saved in [data](data), so `npm run scoreboard` gives these numbers again with no key, and `python3 -I scripts/second_count.py unseen` counts the new clips the other way. [docs/PROOF.md](docs/PROOF.md) has the records of the live runs.

## What does not run yet

- **The mic without a key.** Live captions need `DEEPGRAM_API_KEY` on the server. Without it the mic section is hidden, and the first screen, the test clips and the typed box still work.
- **A room with no words.** When it is so loud that nova-3 never shows a word, the page shows nothing and cannot warn. When words showed and vanished, it does.
- **Names.** Words you type in ahead of time are not flagged yet.
- **A real room.** The real voices in the test are recordings with noise mixed in. The mic itself has only been tested with a fake microphone playing computer voices.
- **Real readers.** No deaf or hard of hearing person has tried it yet.

## Responsible AI

- **Limits.** A flag is a question, not a fix, and a word with no flag can still be wrong. It works for English numbers and units only.
- **Bias.** It does not treat every voice the same. With real people, Kenyan English speakers had 19 of 30 risky words misheard and Indian English speakers 7 of 39. That's 8 and 10 lines, too few to rank accents, and the microphones differ too. A speaker the service hears badly will be asked to repeat more often, and that is a real cost.
- **Privacy.** With the mic on, the sound goes to Deepgram, which runs both models, and the page says so before the press. No second company gets it. The page saves no sound and no transcript. Typed text never leaves the browser. What Deepgram keeps is set by its own terms, not by this page. The voice belongs to the person you are talking to, so ask them before you turn the mic on.
- **Ethics.** One of the two models makes words up when nobody speaks, so it may only raise doubt and never write. The larger risk is trusting the page too much. A caption with no amber looks checked, so the page prints what it misses beside what it catches. It is not for clinical use, and it does not replace an interpreter or a written note.

## How it was made

I built this alone. I used the AI coding assistant Claude Code to help write the code. The idea, the choices and the checks are mine. The speech models are Deepgram nova-3 and OpenAI's Whisper large, as Deepgram runs it.

## Data

- EdAcc, the Edinburgh International Accents of English Corpus, by Sanabria and others, https://groups.inf.ed.ac.uk/edacc/. CC BY-SA 4.0. 200 of the first 260 real lines and 54 of the 300 new ones. `clips/sentences-real.json` and `clips/sentences-unseen.json` hold the words and labels, the `real`, `pieces` and `unseen` files in `data` hold what the models heard, and all of these are shared under the same licence.
- AMI Meeting Corpus, by Carletta and others, https://groups.inf.ed.ac.uk/ami/corpus/. CC BY 4.0. 186 of the 300 new lines.
- SLURP, by Bastianelli and others, https://github.com/pswietojanski/slurp. Words CC BY 4.0, sound CC BY-NC 4.0. 60 lines in each set.
- DEMAND, by Thiemann, Ito and Vincent, https://zenodo.org/records/1227121. CC BY 4.0. The real background noise.
- CMU pronouncing dictionary, from https://github.com/cmusphinx/cmudict. Its licence is in `data/cmudict/LICENSE`.
- The Importance of Being Earnest, from Project Gutenberg, https://www.gutenberg.org/ebooks/844. It is used only to measure how many words get a flag in ordinary talk. A play is not the same as live talk.
