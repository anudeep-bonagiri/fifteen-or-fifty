# Test plans, written before each test

Every plan was committed before the runs it talks about. The git log shows the order. The counting is explained at the top of [scripts/scoreboard.mjs](../scripts/scoreboard.mjs).

## Plan 3, 2026-12-24: does a second listener do better than one score?

The one-line rule asks one recogniser how sure it is. It cannot see a mistake the recogniser is sure of, like "can" for "can't" at 0.999. So: let a second, different recogniser listen to the same sound, and put a word in doubt when the two disagree.

### Part 1. Picking the second listener, on the first two sets only

- Candidates: Deepgram nova-2, Deepgram's older "enhanced" and "base" families, OpenAI's Whisper large as Deepgram runs it, and a Google Gemini model that takes sound. nova-3 stays the one that writes the caption.
- Each candidate hears the 120 clips of the first two sets once, and is never told what nova-3 heard. The fresh 60 are not sent to any of them in this part.
- Both readings are put into one spelling first (canon in lib/score.ts): number words become digits, "8:15" and "eight fifteen" become 8 and 15, "mg" becomes milligrams. Then they are lined up word for word, a number with a number where there is one.
- I pick the candidate that gives the best result below on the two sets together. The limits of the rule are tuned on the same two sets. The final rule, the candidate and the reason are written here and committed before the fresh clips are sent.

### Part 2. The comparison, on the fresh 60, once

- The rule from part 1 against the one-line rule, both scored on the caption nova-3 already gave for those 60 clips. The second listener hears each clip once.
- Three numbers: the share of misheard risky words caught, the share of rightly heard ones flagged, and the share of all caption words marked.
- **Better:** caught less false alarms is at least 5 points higher than the one-line rule's, and it marks at most 5 points more of the words. Anything else is not better, and the page keeps the one-line rule.
- Reported for quiet, busy and loud apart, whatever they say.
- Also reported: how often what was really said is one of the choices on a flagged card. It was 4 of 141. If the second reading is right often enough to raise that, both readings go on the card.
- If the rule is changed after seeing the fresh 60, they are spent. Then 60 new clips are made and run once, and only those count.
- Budget: under 2 dollars for everything.

## Plan 2, 2026-12-24: is my rule better than one line of code?

After the first test a review of the project pointed out that one line, "flag any word that scored under 0.85", did better than my second rule on the same 60 clips: 35 of 52 misheard words caught with 23 false alarms, against 34 with 53. But 0.85 was picked after looking at those clips, so that is a hint and not a result. This settles it.

**Rule A, the second rule.** Unchanged, in lib/second-rule.ts. Its own limit for each kind of word: 0.95 for numbers, times and units, 0.85 for a plain word where a number belongs, 0.7 for can and can't, 0.6 for the rest. A line with 3 or more words under 0.6, making up at least a third of it, is one flag.

**Rule B, the one-line rule.** In lib/risk.ts. Any word under 0.85 is flagged. A number of several words, like "eight fifty", takes its lowest score. The sound-alike table only gives the other choices on the card. The noisy line flag stays, exactly as in rule A. I say that now, knowing it costs rule B: on the second set of clips it adds 2 catches and 6 false alarms. It stays because it turns 274 separate flags into 178, and because the page needs it to ask for a repeat.

**What counts as better.** One number: the share of misheard risky words caught, less the share of rightly heard risky words flagged. The higher number wins. If they are within 5 points of each other, the shorter rule wins, because it is easier to explain and to check. The share of all caption words marked is reported next to it and does not decide.

**The page ships whichever wins**, also if that is the one-line rule. Fewer than 10 misheard words means the test is too small to say, and then the page keeps the shorter rule and says so.

**The clips.** 20 new sentences at three noise levels, 60 clips, sent once. Nothing is tuned afterwards.
- Voices: Fred, Kathy, Ralph and Albert read 16 of them. They have never read a test sentence before. They were part of the background chatter in the first two sets, so they are not in the noise this time. macOS has no other plain English voice left. Junior and Rocko (US) read the other 4. They are no accent twin of a voice rule A was tuned on, but they did read in the second set, which 0.85 was picked on. That could not be avoided without using joke voices.
- Noise: a different recipe. The first two sets had four people talking over each other and pink noise. This one is a tiled hall with nobody talking: an echo on the voice, a low rumble, bursts of steam and a till that beeps. Levels against the voice: -10, -3 and +3 dB.
- Numbers go up to 99, because the counting code reads no hundreds.

**What came of it:** the one-line rule won, so the page uses it. No limit was changed after the run.

| 60 fresh clips | Misheard, flagged | Heard right, flagged too | All words marked | Caught less false alarms |
|---|---|---|---|---|
| First rule | 26 of 141 | 47 of 57 | 16% | -64 |
| Rule A, the second rule | 60 of 141 | 29 of 57 | 38% | -8 |
| **Rule B, under 0.85** | **62 of 141** | **21 of 57** | 46% | **7** |

- This set turned out far harder than the first two: 141 of 198 risky words were misheard, against 52 of 204 and 32 of 213. The old computer voices, the echo and the louder noise all play a part, and I can not say how much each one does.
- The +3 dB level was too loud to test a flag rule. 62 of its 66 risky words were misheard, and 14 clips in the set came back with no words at all.
- 58 of the 79 words rule B missed were never printed, so there was nothing to flag.
- Without the +3 dB clips rule B caught 46 of 79 with 18 false alarms in 53, and rule A 44 with 25. Same winner.
- What was really said was one of the choices on a flagged card for only 4 of the 141, and 6 if every number with a thin line is tapped too.
- "can't" was printed as "can" nine times. Rule B flagged two of them. The rest scored 0.93 or more.

## Plan 1, 2026-12-24: does the second rule beat the first?

- The second rule was tuned only on the first 60 clips. Those numbers are practice, not proof.
- 20 new sentences at the same three noise levels, made the same way, with voices, doses and times that the first 60 do not have. Each clip is sent once. Both rules are scored on the same words. The rule is not changed afterwards.
- Better: on the new clips the second rule catches more of the misheard words than the first AND flags fewer of the words heard right. Mixed: only one of the two. Worse: neither.
- Held up: better, and it also catches at least half of the misheard words while flagging at most 30% of the right ones.
- Fewer than 10 misheard words: too small to say.

**What came of it:** better, but it did not hold up. 34 of 52 caught against 8, and 53 of 152 right ones flagged against 95. That is 35%, over the 30% line. No limit was changed after. lib/risk.ts did change after the run, for one coding mistake: a run of unclear words could cross a full stop into the next line, so two flags overlapped in one clip. The fix added one flag on one word and changed nothing that was caught, missed or a false alarm.
