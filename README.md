# Fifteen or Fifty

For deaf and hard of hearing people: captions that flag the risky numbers and let the speaker tap the right one.

This file describes only what runs today.

## What runs today

- **The sound-alike table.** `npm run table` builds it from the public CMU pronouncing dictionary. It holds 79 words (numbers, dose units, negations) and 38 sound-alike pairs, such as fifteen and fifty, or eight, eighteen and eighty.
- **The rule tagger.** `lib/risk.ts` marks numbers that have a sound-alike, any number before a dose unit, clock times, and milligrams versus micrograms. It marks can and can't only when the speech score is low. It uses fixed rules and makes no model call.
- **The tests.** `npm test` runs 12 tests. One of them reads a public-domain play of 20,733 words and checks that under 10% of words are flagged. The measured share is 0.13%.
- **One screen.** `npm run dev` opens a page with plain captions on the left and flagged captions on the right. Tap an amber word and the page becomes a card with big buttons. The speaker taps what they said and the word turns green, marked as confirmed by speaker.
- **Synthetic test clips.** `npm run clips` makes 10 sentences at three noise levels with macOS voices. The cafe noise is also synthetic: four other macOS voices talking at once, plus pink noise. No real person is recorded.

## What does not run yet

- **Live captions.** The page is not connected to a speech service. It says so on screen. The text you see is typed in a box that is labelled as a test tool.
- **The speech spike.** `npm run spike` is written to send the test clips to Deepgram and print each word with its score. It has not run, because no key is set. Without a key it prints one line and exits with an error.
- **The scoreboard.** There are no test results yet, so the page shows none.
- **Names.** Words you type in ahead of time are not flagged yet.
- **A noise warning.** The page does not yet say when a room is too loud to trust.

## Data

- CMU pronouncing dictionary, from https://github.com/cmusphinx/cmudict. Its licence is in `data/cmudict/LICENSE`.
- The Importance of Being Earnest, from Project Gutenberg, https://www.gutenberg.org/ebooks/844. It is used only to measure how many words get a flag in ordinary talk. A play is not the same as live talk.
