# Test plans, written before each test

Every plan from plan 2 on was committed here before the runs it talks about. The git log shows the order. The counting is explained at the top of [scripts/scoreboard.mjs](../scripts/scoreboard.mjs).

## Plan 5, 2026-12-26: four signals together, on people no rule here has seen

Plan 4 ended badly. One line of code, "ask about any word under 0.85", caught 241 of 345 misheard words and my two-listener rule caught 193. So: a fifth rule that uses both, made with the clips of plans 1 to 4, and then tested once on new people in new rooms.

### Part 1. What the old clips showed

These clips are spent. Everything here is practice, not proof.
- **The two rules fail in different ways.** In 89 of the 134 false alarms of the one-line rule Whisper had heard the same word, so there was no reason to ask. And of the 101 of the two-listener rule, 35 were a spelling: "5AM" against "5 a.m.".
- **Whisper silent is a signal.** In 86 of the 780 clips nova-3 printed words and Whisper heard none. The caption was mostly wrong there. The old rule fell back to the score.
- **Words that vanish are a signal.** In 38 clips nova-3 printed nothing in the end. In 26 of those it had shown words while listening, and then dropped them. No rule said so.
- **Short pieces hurt.** Plan 4 gave Whisper the whole clip. The page gives it one finished piece at a time, about 3 seconds. I sent the 780 clips again the way the page does it, and Whisper got worse: the truth was on a button 27 times and not 46.

### The rule, frozen in lib/ask.ts

1. A number, a clock time, a unit, or can / can't: ask when Whisper did not hear the same. Spellings of the same time, age or date are the same.
2. Any other word: ask when Whisper did not hear it and nova-3 scored it under 0.8.
3. The caption has nothing where Whisper heard a number, a unit or a can't, or two or more other words: ask there.
4. Whisper heard no words at all: ask for that whole piece again.
5. nova-3 showed words while listening and then dropped every one of them: say that words were lost.

The noisy line flag stays. And Whisper now hears each piece together with the one before it, so it has more to go on. Every sound is sent to it at most twice.

| The 780 clips of plan 4, sent the way the page does it. **Used to make the rule** | Misheard, flagged | Heard right, flagged too | All words marked | Truth on a button |
|---|---|---|---|---|
| One line, under 0.85 | 241 of 345 | 134 of 576 | 38% | 12 |
| Two listeners, the rule before | 188 of 345 | 110 of 576 | 16% | 41 |
| Four signals | 267 of 345 | 87 of 576 | 24% | 40 |

Known before the test: point 5 also fires on people talking in the background. In 60 clips of a room with nobody speaking to the mic it asked in 12 clips where nothing was printed.

### Part 2. The test, once

**The people.** 300 lines, picked by the rule at the top of [scripts/unseen_clips.py](../scripts/unseen_clips.py) with a fixed seed, and not by hand. Nobody in them is in an earlier set.
- 60 from SLURP, all with a clock time, from speakers that were not in plan 4. SLURP's own list says who spoke.
- Up to 60 from EdAcc, only from the 37 speakers that were not in plan 4.
- The rest, 180 or more, from the AMI Meeting Corpus (CC BY 4.0), which I had not used before: people in real meetings, each with a headset mic.

**The rooms.** Four DEMAND recordings I had not used: a cafe terrace, a town square, a metro and a bus. The same three levels, -10, -3 and +3 dB. That makes 900 clips.

**Who listens.** nova-3 over the live socket and Whisper large, each clip once, cut into pieces as the page does it. The scoreboard then runs the page's own code over the answers (replay in lib/lines.ts).

**What is compared,** on the same captions: the one-line rule, the two-listener rule on the page now, and the new rule. The two-listener rule gets the same longer windows for Whisper, which it does not have on the page today, so it is not held back.

**It passes only if all five hold:**
1. It catches at least as many misheard words as the one-line rule.
2. It flags at least a fifth fewer of the words heard right than the one-line rule.
3. It marks fewer of all words than the one-line rule.
4. What was really said is on a button more often than with the one-line rule.
5. Caught less false alarms is at least 5 points above the two-listener rule.

If it passes, the page uses it. If not, the page keeps the rule it has, and says so. Nothing is changed after the run, and there is no second run.

**Reported whatever they say:** each noise level and each source; the count without point 5; the one-line rule with point 5 added, to see how much of the gain is that; answers from Whisper that took over 6 seconds; how often each rule asks when nobody is speaking, on 60 new clips of the four new rooms; and a second count by a script that shares no counting code.

**Budget:** under 1.60 dollars for this test.

### What came of it

**It passed, all five points, so the page uses it.** Caught less false alarms is 64, against 49 for the one-line rule and 43 for the two-listener rule. Nothing was changed after the run.

| 900 clips of new people in new rooms | Misheard, flagged | Heard right, flagged too | All words marked | Caught less false alarms | Truth on a button |
|---|---|---|---|---|---|
| One line, under 0.85 | 184 of 272 | 149 of 787 | 32% | 49 | 3 |
| Two listeners, the rule before | 161 of 272 | 126 of 787 | 12% | 43 | 34 |
| **Four signals** | **206 of 272** | **93 of 787** | **18%** | **64** | **34** |
| quiet, one line | 19 of 35 | 41 of 318 | 19% | 41 | 0 |
| quiet, four signals | 18 of 35 | 22 of 318 | 8% | 45 | 6 |
| busy, one line | 50 of 68 | 46 of 285 | 30% | 57 | 1 |
| busy, four signals | 55 of 68 | 30 of 285 | 16% | 70 | 15 |
| loud, one line | 115 of 169 | 62 of 184 | 50% | 34 | 2 |
| loud, four signals | 133 of 169 | 41 of 184 | 34% | 56 | 13 |
| AMI meetings, one line | 92 of 148 | 90 of 524 | 29% | 45 | 2 |
| AMI meetings, four signals | 115 of 148 | 46 of 524 | 15% | 69 | 27 |
| EdAcc accents, one line | 42 of 57 | 41 of 132 | 37% | 43 | 1 |
| EdAcc accents, four signals | 36 of 57 | 24 of 132 | 21% | 45 | 6 |
| SLURP requests, one line | 50 of 67 | 18 of 131 | 37% | 61 | 0 |
| SLURP requests, four signals | 55 of 67 | 23 of 131 | 27% | 65 | 1 |

- **Where the gain comes from.** The fewer false alarms come from Whisper: the page no longer asks about a word that scored low when Whisper heard it too. The extra catches come from the mark for lost words. Without it the rule catches 184, the same as the one-line rule, with 93 false alarms. Give the one-line rule that mark and it catches 205, still with 149.
- **It is not better everywhere.** On the accent lines from EdAcc it caught 36 of 57 and the one-line rule 42. On the SLURP requests it flagged 23 right words against 18.
- **181 of the 272 were never printed at all.**
- **"Can't" came out as "can"** or "cannot" as "can" 15 times. 5 were flagged.
- **Nobody speaking.** In 60 five-second clips of the four new rooms it asked in 17. nova-3 had printed words in 15 of them, and the one-line rule asked in those 15.
- **Late answers.** Whisper answered in 0.8 seconds in the middle case. 10 of 1,488 answers took more than 6 seconds and the slowest took 36. With those left out, as the page does, it is 205 of 272 and 92 of 787.
- **The second count** (`python3 -I scripts/second_count.py unseen`) gives 201 of 268 with 95 of 791 flagged, and 180 and 152 for the one-line rule. It sees 8 of the 1,059 items differently. I read all 8. The scoreboard was wrong twice ("CHF60" and "147" were right), so by hand it is 270 misheard and not 272.
- Drawing the 300 lines again by chance, the new rule scored between 8 and 23 points above the one-line rule in 95 of 100 draws.
- These sets are public, so nova-3 or Whisper may have trained on them. All three rules read the same replies, so that favours none of them.
- **The run was cut once.** Deepgram said "too many requests" after 113 clips of the Whisper part, and the script carried on from where it had stopped. No saved clip was sent again.
- **Cost.** nova-3 heard 82.7 minutes and Whisper 116.6, because it hears most sound twice. At $0.0048 a minute that is 96 cents, or about 1.2 cents for each minute of talk.

## Plan 4, 2026-12-25: does it hold up on real people in real noise?

Every number so far comes from computer voices over made-up noise. This plan uses recorded people and recorded rooms. The rule in lib/agree.ts does not change, before or after.

**The voices.** 260 clips, picked by a rule with a fixed seed and not by hand. The whole rule is at the top of [scripts/real_clips.py](../scripts/real_clips.py).
- 200 from EdAcc, the Edinburgh International Accents of English Corpus (CC BY-SA 4.0): real conversations between two people, written out by professional transcribers, with each speaker's accent and first language labelled. 55 lines with a number and a clock word, a price or a measure, 45 with can't or cannot, 65 with another number, 35 with can. The accents take turns, and no speaker has more than 4 clips.
- 60 from SLURP (words CC BY 4.0, sound CC BY-NC 4.0): people asking a home assistant for something, some close to the microphone and some across the room. All have a clock time, because people in EdAcc hardly ever say one. SLURP has no accent labels here.
- Lines with laughs or overlaps, with numbers the counting code cannot read, or with a risky word said twice in a row are left out by the rule.
- What this set is short of: prices, doses, and times like "nine fifty". People in these recordings rarely say them.

**The noise.** DEMAND (CC BY 4.0): recordings of a cafeteria, a restaurant, a busy street and a crowded station. The clips take the four rooms in turn, each from a random second.

**The levels.** Quiet, busy and loud, with the noise at -10, -3 and +3 dB against the voice. These are the levels of the fresh computer clips. Voice and noise are both set to the same loudness first. That makes 780 clips.

**Who listens.**
- The page's own pair, each clip once: Deepgram nova-3 over the live socket, and Whisper large as Deepgram runs it.
- Three open models as other second listeners, on a rented GPU: OpenAI Whisper large-v3, NVIDIA Parakeet TDT 0.6B v2 and NVIDIA Canary 1B v2. They get the same 780 clips and are never told what nova-3 heard. They also hear the 260 clips with no noise added.

**What counts.** The same as before, by scripts/scoreboard.mjs:
- **Misheard:** the caption words in the place of a number, unit, can or can't are not what was said, or nothing was printed.
- **Flagged:** a misheard one with an amber mark on it, or on the spot where it is missing.
- **Wrongly flagged:** one that was heard right and still has an amber mark.
- One thing is added to the count, and not to the rule: a number stuck to other letters, like "10AM", "10-minute" or "3D", counts as the number.

**What decides.**
1. The rule **holds up on real voices** if it meets the bar of plan 3 again: caught less false alarms at least 5 points above the one-line rule's, and at most 5 points more of the words marked. If not, the page says it did not hold up.
2. Another second listener **catches more** if its caught less false alarms is at least 5 points above the page's own pair, and it marks at most 5 points more of the words.

**Checks.**
- A second count by a separate script that shares no code with the first: it turns every number into spoken words and lines the words up. Every place the two counts differ is read by hand and listed.
- The written-out lines can be wrong too. Where all three open models hear the same other thing in the clip with no noise added, that item is called doubtful, and the counts are given without those as well.
- Counts are given by noise level, by accent and by first language (English or not), with how many clips each, whatever they say. A single accent has only a handful of clips, so those are counts and not rates to quote.
- These sets are public, so any of these models may have trained on them. I can not check that.

**Budget:** under 1 dollar for Deepgram, about 25 minutes of talk at three levels for two models at $0.0048 a minute each. If it would go over, the run stops.

### What came of it

**It did not hold up on real people.** By the bar above, two listeners had to be 5 points better than the one-line rule. They were 8 points worse: 38 against 47. No limit was changed after the run, and the rule on the page is still the same one.

| 780 clips of real people | Misheard, flagged | Heard right, flagged too | All words marked | Caught less false alarms | Truth on a button |
|---|---|---|---|---|---|
| One line, under 0.85 | 241 of 345 | 134 of 576 | 38% | 47 | 12 |
| **Two listeners, the page's own** | 193 of 345 | 101 of 576 | 16% | 38 | 46 |
| quiet, one line | 34 of 53 | 38 of 254 | 27% | 49 | 4 |
| quiet, two listeners | 28 of 53 | 32 of 254 | 9% | 40 | 12 |
| busy, one line | 75 of 95 | 54 of 212 | 38% | 53 | 5 |
| busy, two listeners | 61 of 95 | 37 of 212 | 16% | 47 | 17 |
| loud, one line | 132 of 197 | 42 of 110 | 55% | 29 | 3 |
| loud, two listeners | 104 of 197 | 32 of 110 | 30% | 24 | 17 |

- **Does the pair still catch wrong words?** Yes, more than half: 193 of 345. The one-line rule catches 241.
- **What the pair is still better at.** It marks 16% of all words against 38%, flags fewer right ones, and has the real answer on a button 46 times against 12.
- **236 of the 345 were never printed at all.** At the loud level the captions lost or misheard 197 of 307.
- **"Can't" came out as "can"** or "cannot" as "can" 9 times. The pair flagged 5.
- **One thing I found after the run.** nova-3 prints "5AM". Whisper mostly does too, but when it prints "5 a.m." the rule takes that for a disagreement. In 35 of the 101 wrong flags both models had heard the word right, and 23 of those are clock times. I haven't fixed it, because a changed rule needs fresh clips. It wouldn't have changed the result: with all 35 gone the pair would score 44, still under 47.

**Would another second listener catch more? No.** None of the three open models met the bar.

| Second listener | Misheard, flagged | Heard right, flagged too | All words marked | Caught less false alarms | Truth on a button |
|---|---|---|---|---|---|
| Whisper large, the page's own | 193 of 345 | 101 of 576 | 16% | 38 | 46 |
| Whisper large-v3 | 181 of 345 | 162 of 576 | 18% | 24 | 50 |
| Parakeet TDT 0.6B v2 | 171 of 345 | 130 of 576 | 14% | 27 | 49 |
| Canary 1B v2 | 189 of 345 | 199 of 576 | 17% | 20 | 34 |
| EdAcc clips only: Whisper large | 157 of 279 | 63 of 447 | 16% | 42 | 46 |
| EdAcc clips only: Whisper large-v3 | 143 of 279 | 70 of 447 | 18% | 36 | 43 |
| EdAcc clips only: Parakeet TDT 0.6B v2 | 136 of 279 | 51 of 447 | 13% | 37 | 43 |
| EdAcc clips only: Canary 1B v2 | 144 of 279 | 88 of 447 | 15% | 32 | 31 |

The open models mostly write "5 a.m.", so the same spelling trouble costs them more than it costs Whisper large. The EdAcc clips hardly have it, and none of the three does better there either.

**By accent, two listeners.** Three noise levels for each line. Most accents have a handful of lines, so these are counts and not rates to quote.

| Accent, as EdAcc labels it | People's lines | Clips | Misheard | Misheard, flagged | Heard right, flagged too |
|---|---|---|---|---|---|
| French | 2 | 6 | 0 of 6 | 0 of 0 | 0 of 6 |
| Dutch | 4 | 12 | 1 of 12 | 0 of 1 | 1 of 11 |
| European | 7 | 21 | 5 of 30 | 3 of 5 | 1 of 25 |
| Indian English | 10 | 30 | 7 of 39 | 5 of 7 | 4 of 32 |
| Brazilian | 4 | 12 | 3 of 15 | 2 of 3 | 0 of 12 |
| Japanese | 4 | 12 | 3 of 15 | 1 of 3 | 2 of 12 |
| Indonesian English | 4 | 12 | 4 of 15 | 3 of 4 | 0 of 11 |
| Egyptian | 7 | 21 | 6 of 21 | 3 of 6 | 1 of 15 |
| South African English | 7 | 21 | 8 of 27 | 6 of 8 | 6 of 19 |
| Italian | 11 | 33 | 10 of 33 | 5 of 10 | 3 of 23 |
| Mainstream US English | 9 | 27 | 12 of 39 | 9 of 12 | 3 of 27 |
| Spanish | 11 | 33 | 13 of 42 | 7 of 13 | 5 of 29 |
| Latin American | 7 | 21 | 12 of 36 | 4 of 12 | 0 of 24 |
| Romanian | 4 | 12 | 4 of 12 | 2 of 4 | 2 of 8 |
| Eastern European | 9 | 27 | 9 of 27 | 7 of 9 | 5 of 18 |
| Indonesian | 4 | 12 | 4 of 12 | 1 of 4 | 1 of 8 |
| Southern British English | 11 | 33 | 14 of 36 | 5 of 14 | 4 of 22 |
| Irish English | 10 | 30 | 12 of 30 | 8 of 12 | 1 of 18 |
| Chinese | 8 | 24 | 12 of 30 | 7 of 12 | 0 of 18 |
| Lithuanian | 8 | 24 | 10 of 24 | 4 of 10 | 2 of 14 |
| Nigerian English | 11 | 33 | 19 of 36 | 11 of 19 | 4 of 17 |
| Jamaican English | 11 | 33 | 24 of 45 | 10 of 24 | 4 of 21 |
| Scottish English | 8 | 24 | 16 of 30 | 10 of 16 | 3 of 14 |
| Bulgarian | 4 | 12 | 17 of 30 | 9 of 17 | 1 of 13 |
| Vietnamese | 8 | 24 | 14 of 24 | 9 of 14 | 4 of 10 |
| Kenyan English | 8 | 24 | 19 of 30 | 13 of 19 | 4 of 11 |
| Catalan | 4 | 12 | 8 of 12 | 6 of 8 | 2 of 4 |
| Ghanaian English | 1 | 3 | 2 of 3 | 2 of 2 | 0 of 1 |
| Israeli | 4 | 12 | 11 of 15 | 5 of 11 | 0 of 4 |
| SLURP, no label | 60 | 180 | 66 of 195 | 36 of 66 | 38 of 129 |
| **English is the first language** | 75 | 225 | 120 of 273 | 74 of 120 | 29 of 153 |
| **Another first language** | 125 | 375 | 159 of 453 | 83 of 159 | 34 of 294 |

It is far from even. Jamaican English had 24 of 45 misheard and Indian English 7 of 39. People whose first language is English were misheard more often in this set than people with another one. The clips differ in microphone, speed and topic too, so I can't say how much of that is the accent.

**The checks**
- The second count (`python3 -I scripts/second_count.py`) gives 340 misheard, 184 flagged, 105 of 581 right ones flagged, and 233 and 137 for the one-line rule. It sees 10 of the 921 items differently. I read all 10. In 5 only the flag was counted another way. In the other 5 the scoreboard was wrong twice ("COVID-nineteen", "20 six") and the second count three times, so by hand it is 343 misheard and not 345.
- Drawing the 260 lines again by chance, the pair scored between 17 and 1 points under the one-line rule in 95 of 100 draws.
- 9 of the 307 items are doubtful, because all three open models heard the same other thing with no noise added. Without them: 185 of 324 and 98 of 570 for the pair, 228 and 131 for the one-line rule.
- Whisper answered in 0.5 seconds in the middle case. 28 of the 780 answers took more than 6 seconds and the slowest took 2 minutes. The page would have used the one-line rule for those 28. Counted that way the pair catches 194 of 345 and flags 102 of 576.
- Both Deepgram models heard 75.9 minutes each. At $0.0048 a minute that is about 73 cents.

## Plan 3, 2026-12-24: does a second listener do better than one score?

The one-line rule asks one recogniser how sure it is. It cannot see a mistake the recogniser is sure of, like "can" for "can't" at 0.999. So: let a second, different recogniser listen to the same sound, and put a word in doubt when the two disagree.

### Part 1. Picking the second listener, on the first two sets only

- Candidates: Deepgram nova-2, Deepgram's older "enhanced" and "base" families, OpenAI's Whisper large as Deepgram runs it, and a Google Gemini model that takes sound. nova-3 stays the one that writes the caption.
- Each candidate hears the 120 clips of the first two sets once, and is never told what nova-3 heard. The fresh 60 are not sent to any of them in this part.
- Both readings are put into one spelling first (canon in lib/score.ts): number words become digits, "8:15" and "eight fifteen" become 8 and 15, "mg" becomes milligrams. Then they are lined up word for word, a number with a number where there is one.
- I pick the candidate that gives the best result below on the two sets together. The limits of the rule are tuned on the same two sets. The final rule, the candidate and the reason are written here and committed before the fresh clips are sent.

### What part 1 gave, written before the fresh clips were sent

**The pick: Whisper large**, as Deepgram runs it. On the first two sets nova-3 misheard 84 risky words.

| Second listener | Has the truth where nova-3 was wrong | Is wrong where nova-3 was right |
|---|---|---|
| **Whisper large** | **37 of 84** | **18 of 333** |
| Gemini Transcribe 1 | 19 of 84 | 35 of 333 |
| Deepgram nova-2 | 13 of 84 | 34 of 333 |
| Deepgram enhanced | 5 of 84 | 66 of 333 |
| Deepgram base | 3 of 84 | 75 of 333 |

It also adds no new company: the same Deepgram that hears the caption runs it, so the sound goes to nobody else.

**The rule** (lib/agree.ts). A caption word is in doubt when:
1. it is a number, a clock time, a unit, or can / can't, and Whisper did not hear the same, or
2. Whisper heard one of those where the caption has another word or no word, or
3. it is any other word, Whisper did not hear it, and it scored under 0.6.

When 3 or more words of a line, and at least half of it, are doubted by point 3, the line gets one flag. When Whisper hears nothing, the one-line rule is used. Numbers next to each other count as one, so "12 40", "12:40" and "1240" are the same. "9.30" is a time unless a unit follows.

**The choices on the card:** what the caption printed, what Whisper heard, then a sound-alike from the table.

| First two sets together, used for tuning | Misheard, flagged | Heard right, flagged too | All words marked | Truth on a button |
|---|---|---|---|---|
| One line, under 0.85 | 59 of 84 | 48 of 333 | 28% | 1 of 84 |
| Two listeners | 64 of 84 | 17 of 333 | 14% | 37 of 84 |

**Left out, before the fresh test:** showing Whisper's words when the caption printed nothing. On 16 clips of noise with nobody speaking Whisper wrote words for 9 of them, such as "Thank you for watching!", and on one test clip it wrote "I told you she was a bad person" three times. So an empty caption stays empty.

### Part 2. The comparison, on the fresh 60, once

- The rule from part 1 against the one-line rule, both scored on the caption nova-3 already gave for those 60 clips. The second listener hears each clip once.
- Three numbers: the share of misheard risky words caught, the share of rightly heard ones flagged, and the share of all caption words marked.
- **Better:** caught less false alarms is at least 5 points higher than the one-line rule's, and it marks at most 5 points more of the words. Anything else is not better, and the page keeps the one-line rule.
- Reported for quiet, busy and loud apart, whatever they say.
- Also reported: how often what was really said is one of the choices on a flagged card. It was 4 of 141. If the second reading is right often enough to raise that, both readings go on the card.
- If the rule is changed after seeing the fresh 60, they are spent. Then 60 new clips are made and run once, and only those count.
- Budget: under 2 dollars for everything.

### What came of it

**Two listeners won by the plan, so the page uses them.** Caught less false alarms is 18 against 7 for the one-line rule, and they mark 32% of the words against 46%. No limit was changed after the run.

| 60 fresh clips | Misheard, flagged | Heard right, flagged too | All words marked | Caught less false alarms | Truth on a button |
|---|---|---|---|---|---|
| One line, under 0.85 | 62 of 141 | 21 of 57 | 46% | 7 | 4 |
| **Two listeners** | **58 of 141** | **13 of 57** | **32%** | **18** | **19** |
| quiet, one line | 22 of 35 | 10 of 31 | 36% | 31 | 3 |
| quiet, two listeners | 24 of 35 | 8 of 31 | 22% | 43 | 14 |
| busy, one line | 24 of 44 | 8 of 22 | 48% | 18 | 1 |
| busy, two listeners | 21 of 44 | 3 of 22 | 30% | 34 | 4 |
| loud, one line | 16 of 62 | 3 of 4 | 91% | -49 | 0 |
| loud, two listeners | 13 of 62 | 2 of 4 | 89% | -29 | 1 |

- **It does not catch more.** 58 is 4 fewer than 62. What it does is ask less about words that were right, mark fewer words, and have the right answer ready far more often.
- 62 of the 83 it missed were never printed at all. In a hall that loud neither rule works.
- "can't" printed as "can" is still the worst thing left: nine times, two flagged, because Whisper mostly heard "can" too.
- Delay: Whisper answered in 1.2 seconds in the middle case over these 60 clips and 5.3 at worst. On the first two sets the worst was 19 seconds, so the page waits 6 seconds and then falls back to the one-line rule.
- Price: Deepgram lists Whisper large and nova-3 at $0.0048 a minute each, so a second listener doubles it to about one cent a minute. Whisper takes only a few requests at a time on one account, so many visitors at once would push some of them back to the one-line rule.
- Everything in plan 3 cost about 50 cents: 13 cents for Whisper and Gemini at today's list price, and the rest is my estimate for Deepgram's older models, which its price page no longer lists.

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
