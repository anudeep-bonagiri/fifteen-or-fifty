# Proof it runs live

Newest last. Each entry is a real run of the sponsor's tech in this project.
- `hack prove -- <command>` runs the command with .env.local loaded and records what it printed.
- `hack prove --saw "what you saw"` records a run only a person can do: a camera on your face, a phone, a device.

## 2026-12-23 22:18 FAIL command: `npm run -s spike`
Commit: b18698f
Exit 1 in 1 s
```
Noise level: cafe (noise -8 dB against the voice). Clips are synthetic.
--- stderr
Deepgram refused the key (403). The key needs Member permission to mint tokens.
```

## 2026-12-23 22:36 PASS command: `npm run -s spike`
Commit: b18698f
Exit 0 in 61 s
```
Noise level: cafe (noise -8 dB against the voice). Clips are synthetic.
Clip 01 said:  Take fifteen milligrams at nine thirty, and you can't skip a dose.
        heard: Take fifteen milligrams at nine thirty, and you can't skip a dose.
        Take=0.98 fifteen=0.96* milligrams=0.98* at=1.00 nine=0.99* thirty,=0.99* and=1.00 you=1.00 can't=1.00 skip=1.00 a=0.99 dose.=0.99
Clip 02 said:  Take fifty milligrams at eight fifteen, and you can eat first.
        heard: Take fifty milligrams at eight fifty, and you can eat first.
        Take=0.96 fifty=0.77* milligrams=1.00* at=1.00 eight=1.00* fifty,=0.80* and=1.00 you=1.00 can=1.00 eat=1.00 first.=0.99
Clip 03 said:  The bus leaves at seven thirteen from gate thirty, and you can't bring a bike.
[4 lines left out]
        You=1.00 owe=1.00 $18=1.00* by=1.00 four=1.00* fifty,=0.99* and=1.00 you=1.00 can=1.00 pay=1.00 by=1.00 card.=1.00
Clip 05 said:  Give eighty units of insulin at six forty, and she can't have sugar.
        heard: Give eighty units of insulin at 06:40, and she can't have sugar.
        Give=0.99 eighty=1.00* units=1.00 of=1.00 insulin=0.99 at=1.00 06:40,=0.99* and=1.00 she=1.00 can't=1.00 have=1.00 sugar.=0.98
Clip 06 said:  Room fourteen opens at ten fifteen, and you can wait inside.
        heard: Room 14 opens at 10:15, and you can wait inside.
        Room=0.92 14=1.00* opens=1.00 at=1.00 10:15,=1.00* and=1.00 you=1.00 can=1.00 wait=1.00 inside.=1.00
Clip 07 said:  Your appointment is in forty minutes, at two thirty, and you can't be late.
        heard: Your appointment is in forty minutes at 02:30, and you can't be late.
        Your=1.00 appointment=1.00 is=1.00 in=1.00 forty=1.00* minutes=1.00 at=0.97 02:30,=0.98* and=1.00 you=1.00 can't=1.00 be=1.00 late.=0.98
Clip 08 said:  Take sixteen micrograms at five fifty, and you can drive after.
        heard: Take sixteen micrograms at five fifty, and you can drive after.
        Take=0.99 sixteen=0.98* micrograms=1.00* at=1.00 five=1.00 fifty,=0.99* and=1.00 you=1.00 can=1.00 drive=0.95 after.=0.99
Clip 09 said:  The train is on platform nineteen at three fourteen, and you can't change seats.
        heard: The train is on Platform 19 at 03:14, and you can't change seats.
        The=0.99 train=1.00 is=1.00 on=1.00 Platform=0.99 19=1.00* at=1.00 03:14,=0.98* and=1.00 you=1.00 can't=0.93 change=1.00 seats.=0.99
Clip 10 said:  Set the oven to seventy degrees until one thirteen, and you can open the door.
        heard: Set the oven to 70 degrees until 01:13, and you can open the door.
        Set=1.00 the=1.00 oven=0.34 to=1.00 70=1.00* degrees=1.00 until=1.00 01:13,=0.98* and=1.00 you=1.00 can=1.00 open=1.00 the=1.00 door.=0.94
--- Answers ---
Browser-style socket (no Authorization header) opened with subprotocol: "bearer", <minted token>
Start to first real words: 5.1 s
Caption lag behind the audio: median -11 ms, worst 364 ms, over 50 updates
Fields on each word: word, start, end, confidence, punctuated_word
Per-word sound-alike from Deepgram: no. Transcript alternatives per result: 1
Number form with smart_format on: see the clips above. With it off, clip 01: take fifteen milligrams at nine thirty and you can't skip a dose
Planted numbers heard right: 6 of 20
Number words that were right: 6, mean score 0.99
Number words that were wrong: 5, mean score 0.99, flagged 5
can / can't heard right: 10 of 10
Words flagged: 27 of 122 (22.1%). These clips are packed with numbers, so this is not the ordinary-talk share.
PASS: the socket opened without a header and words came back with scores.
```

## 2026-12-24 02:06 PASS command: `node scripts/scoreboard.mjs`
Commit: 8d23902
Exit 0 in 339 s
```
20 sentences at 3 noise levels. Voices and noise are synthetic. Model nova-3.
== quiet: noise -18 dB against the voice ==
01 said:  Take fifteen milligrams at nine thirty, and you can't skip a dose.
   heard: Take fifteen milligrams at nine thirty, and you can't skip a dose.
   all items heard right
02 said:  Take fifty milligrams at eight fifteen, and you can eat first.
   heard: Take fifty milligrams at eight fifteen. And you can eat first.
   all items heard right
[157 lines left out]
   MISHEARD "can" as "a", NOT flagged
15 said:  Your total is thirteen dollars, due by three fifty, and you can't pay in cash.
   heard: Totaling $38.250 and up the
   MISHEARD "thirteen" as "(nothing)", NOT flagged; MISHEARD "three fifty" as "Totaling $38.250", NOT flagged; MISHEARD "can't" as "(nothing)", NOT flagged
16 said:  Take forty five micrograms at eight forty, and you can have water.
   heard: Take forty five micrograms. It takes forty, and you can add water.
   MISHEARD "eight forty" as "takes forty,", flagged
17 said:  Bus sixteen leaves at twelve fifteen, and you can't stand at the front.
   heard: (nothing)
   MISHEARD "sixteen" as "(nothing)", NOT flagged; MISHEARD "twelve fifteen" as "(nothing)", NOT flagged; MISHEARD "can't" as "(nothing)", NOT flagged
18 said:  Weigh out nineteen grams at five thirty, and you can add ice.
   heard: Way of 19 family five first quarter in Nevada.
   MISHEARD "grams" as "(nothing)", NOT flagged; MISHEARD "five thirty" as "five", NOT flagged; MISHEARD "can" as "quarter", NOT flagged
19 said:  The class is in room eighty at eleven fourteen, and you can't bring food.
   heard: The classes in for the last four years and has granted
   MISHEARD "eighty" as "the", NOT flagged; MISHEARD "eleven fourteen" as "four years", flagged; MISHEARD "can't" as "(nothing)", NOT flagged
20 said:  Give thirty milliliters every eight hours, starting at two fifty, and she can eat.
   heard: Give thirty minutes, and then we'll take hours, not seeing the two people
   MISHEARD "milliliters" as "(nothing)", NOT flagged; MISHEARD "eight" as "and", NOT flagged; MISHEARD "two fifty" as "hours, not", NOT flagged; MISHEARD "can" as "two", NOT flagged
--- Scoreboard ---
quiet: 20 clips, 71 risky items, 4 misheard (0 flagged, 4 not flagged), 43 of 67 right ones flagged too, 1 flags on other words, 47 of 244 words flagged (19.3%)
cafe: 20 clips, 71 risky items, 7 misheard (0 flagged, 7 not flagged), 43 of 64 right ones flagged too, 1 flags on other words, 49 of 242 words flagged (20.2%)
loud: 20 clips, 71 risky items, 23 misheard (5 flagged, 18 not flagged), 33 of 48 right ones flagged too, 2 flags on other words, 45 of 220 words flagged (20.5%)
total: 60 clips, 213 risky items, 34 misheard (5 flagged, 29 not flagged), 119 of 179 right ones flagged too, 4 flags on other words, 141 of 706 words flagged (20.0%)
dose: 30 items, 0 misheard (0 flagged, 0 not flagged), 27 right ones flagged too
unit: 30 items, 4 misheard (0 flagged, 4 not flagged), 18 right ones flagged too
time: 60 items, 11 misheard (4 flagged, 7 not flagged), 49 right ones flagged too
negation: 60 items, 10 misheard (0 flagged, 10 not flagged), 1 right ones flagged too
number: 33 items, 9 misheard (1 flagged, 8 not flagged), 24 right ones flagged too
Speech score of numbers, times and doses: 103 heard right, mean 0.946; 14 misheard, mean 0.66
Caption lag behind the audio: median -3 ms, worst 1828 ms, over 294 updates
PASS: every clip went through the live socket once. Wrote data/results.json.
```

## 2026-12-24 02:14 PASS command: `node scripts/scoreboard.mjs`
Commit: 62b437c
Exit 0 in 336 s
```
20 sentences at 3 noise levels. Voices and noise are synthetic. Model nova-3.
== quiet: noise -18 dB against the voice ==
01 said:  Take fifteen milligrams at nine thirty, and you can't skip a dose.
   heard: Take fifteen milligrams at nine thirty, and you can't skip a dose.
   all items heard right
02 said:  Take fifty milligrams at eight fifteen, and you can eat first.
   heard: Take fifty milligrams at eight fifteen. And you can eat first.
   all items heard right
[158 lines left out]
15 said:  Your total is thirteen dollars, due by three fifty, and you can't pay in cash.
   heard: Totaling $38.250 and up the
   MISHEARD "thirteen" as "(nothing)", NOT flagged; MISHEARD "three fifty" as "$38.250", NOT flagged; MISHEARD "can't" as "(nothing)", NOT flagged
16 said:  Take forty five micrograms at eight forty, and you can have water.
   heard: Take forty five micrograms. It takes forty, and you can add water.
   MISHEARD "eight forty" as "takes forty,", flagged
17 said:  Bus sixteen leaves at twelve fifteen, and you can't stand at the front.
   heard: (nothing)
   MISHEARD "sixteen" as "(nothing)", NOT flagged; MISHEARD "twelve fifteen" as "(nothing)", NOT flagged; MISHEARD "can't" as "(nothing)", NOT flagged
18 said:  Weigh out nineteen grams at five thirty, and you can add ice.
   heard: Way of 19 family five first quarter in Nevada.
   MISHEARD "grams" as "(nothing)", NOT flagged; MISHEARD "five thirty" as "five", NOT flagged; MISHEARD "can" as "quarter", NOT flagged
19 said:  The class is in room eighty at eleven fourteen, and you can't bring food.
   heard: The classes in for the last four years and has granted
   MISHEARD "eighty" as "(nothing)", NOT flagged; MISHEARD "eleven fourteen" as "last four", flagged; MISHEARD "can't" as "and", NOT flagged
20 said:  Give thirty milliliters every eight hours, starting at two fifty, and she can eat.
   heard: Give thirty minutes, and then we'll take hours, not seeing the two people
   MISHEARD "milliliters" as "then", NOT flagged; MISHEARD "eight" as "take", NOT flagged; MISHEARD "two fifty" as "two", NOT flagged; MISHEARD "can" as "(nothing)", NOT flagged
--- Scoreboard ---
quiet: 20 clips, 71 risky items, 2 misheard (0 flagged, 2 not flagged), 43 of 69 right ones flagged too, 1 flags on other words, 47 of 244 words flagged (19.3%)
cafe: 20 clips, 71 risky items, 7 misheard (0 flagged, 7 not flagged), 43 of 64 right ones flagged too, 1 flags on other words, 49 of 242 words flagged (20.2%)
loud: 20 clips, 71 risky items, 23 misheard (5 flagged, 18 not flagged), 33 of 48 right ones flagged too, 2 flags on other words, 45 of 220 words flagged (20.5%)
total: 60 clips, 213 risky items, 32 misheard (5 flagged, 27 not flagged), 119 of 181 right ones flagged too, 4 flags on other words, 141 of 706 words flagged (20.0%)
Of the 32 misheard: 11 printed as another number (5 flagged), 21 dropped or printed as a plain word (0 flagged)
dose: 30 items, 0 misheard (0 flagged, 0 not flagged), 27 right ones flagged too
unit: 30 items, 4 misheard (0 flagged, 4 not flagged), 18 right ones flagged too
time: 60 items, 9 misheard (4 flagged, 5 not flagged), 49 right ones flagged too
negation: 60 items, 10 misheard (0 flagged, 10 not flagged), 1 right ones flagged too
number: 33 items, 9 misheard (1 flagged, 8 not flagged), 24 right ones flagged too
Speech score of numbers, times and doses: 105 heard right, mean 0.944; 12 misheard, mean 0.613
Caption lag behind the audio: median -18 ms, worst 1836 ms, over 294 updates
PASS: every clip went through the live socket once. Wrote data/results.json.
```

## 2026-12-24 02:21 PASS command: `node scripts/mic-walk.mjs`
Commit: 32e75ac
Exit 0 in 119 s
```
ok   1280px clip 02: the page says where the sound goes before the press
ok   1280px clip 02: "Listening" shows, with a Stop button
     clip said "eight fifteen". caption: Take fifty milligrams at eight fifty, and you can eat first.
     flags: 50 / 15?  milligrams / kilograms?  8 / 80?  50 / 15?
ok   1280px clip 02: caption words arrived
ok   1280px clip 02: at least one number is flagged
ok   1280px clip 02: no sideways scroll
ok   1280px clip 02: the tap card opens
[42 lines left out]
ok   390px clip 02: the mic is still on while listening
ok   390px clip 02: Stop releases the mic track
ok   390px clip 02: the page says it stopped and keeps the words
ok   390px clip 02: no page errors 
ok   390px clip 06: the page says where the sound goes before the press
ok   390px clip 06: "Listening" shows, with a Stop button
     clip said "ten fifteen". caption: Room 14 opens at 10:15, and you can wait inside.
     flags: 14 / 40?  10:15 / 10:50?
ok   390px clip 06: caption words arrived
ok   390px clip 06: at least one number is flagged
ok   390px clip 06: no sideways scroll
ok   390px clip 06: the tap card opens
ok   390px clip 06: the tap turns it green: 14 ✓ confirmed by speaker
ok   390px clip 06: the mic is still on while listening
ok   390px clip 06: Stop releases the mic track
ok   390px clip 06: the page says it stopped and keeps the words
ok   390px clip 06: no page errors 
ok   390px page hidden: the mic turns off and the page says so
ok   390px mic refused: the page says "Mic refused"
ok   390px mic refused: the typed box still flags, nothing claims to listen
ok   390px no mic: the page says "No mic"
ok   390px token route answers 503: the page says "No token"
ok   390px token route answers 503: the mic is released
ok   390px token route answers 503: the typed box still flags
ok   390px token route answers 502: the page says "No token"
ok   390px token route answers 502: the mic is released
ok   390px token route answers 502: the typed box still flags
ok   390px token route answers 429: the page says "Limit reached"
ok   390px token route answers 429: the mic is released
ok   390px token route answers 429: the typed box still flags
ok   390px no key on the server: "Not connected", and the mic button is off
PASS: live captions from a fake mic, the tap card, Stop, the mic turning itself off, and every refused state, at 1280 and 390 px.
```

## 2026-12-24 02:27 PASS command: `node scripts/mic-walk.mjs`
Commit: d884ac4
Exit 0 in 118 s
```
ok   1280px clip 02: the page says where the sound goes before the press
ok   1280px clip 02: "Listening" shows, with a Stop button
     clip said "eight fifteen". caption: Take fifty milligrams at eight fifty, and you can eat first.
     flags: 50 / 15?  milligrams / kilograms?  8 / 80?  50 / 15?
ok   1280px clip 02: caption words arrived
ok   1280px clip 02: at least one number is flagged
ok   1280px clip 02: no sideways scroll
ok   1280px clip 02: the tap card opens
[42 lines left out]
ok   390px clip 02: the mic is still on while listening
ok   390px clip 02: Stop releases the mic track
ok   390px clip 02: the page says it stopped and keeps the words
ok   390px clip 02: no page errors 
ok   390px clip 06: the page says where the sound goes before the press
ok   390px clip 06: "Listening" shows, with a Stop button
     clip said "ten fifteen". caption: Room 14 opens at 10:15, and you can wait inside.
     flags: 14 / 40?  10:15 / 10:50?
ok   390px clip 06: caption words arrived
ok   390px clip 06: at least one number is flagged
ok   390px clip 06: no sideways scroll
ok   390px clip 06: the tap card opens
ok   390px clip 06: the tap turns it green: 14 ✓ confirmed by speaker
ok   390px clip 06: the mic is still on while listening
ok   390px clip 06: Stop releases the mic track
ok   390px clip 06: the page says it stopped and keeps the words
ok   390px clip 06: no page errors 
ok   390px page hidden: the mic turns off and the page says so
ok   390px mic refused: the page says "Mic refused"
ok   390px mic refused: the typed box still flags, nothing claims to listen
ok   390px no mic: the page says "No mic"
ok   390px token route answers 503: the page says "No token"
ok   390px token route answers 503: the mic is released
ok   390px token route answers 503: the typed box still flags
ok   390px token route answers 502: the page says "No token"
ok   390px token route answers 502: the mic is released
ok   390px token route answers 502: the typed box still flags
ok   390px token route answers 429: the page says "Limit reached"
ok   390px token route answers 429: the mic is released
ok   390px token route answers 429: the typed box still flags
ok   390px no key on the server: "Not connected", and the mic button is off
PASS: live captions from a fake mic, the tap card, Stop, the mic turning itself off, and every refused state, at 1280 and 390 px.
```

## 2026-12-24 14:16 FAIL command: `node scripts/mic-walk.mjs`
Commit: d31c165
Exit 1 in 123 s
```
ok   1280px clip 02: the page says where the sound goes before the press
ok   1280px clip 02: "Listening" shows, with a Stop button
     clip said "eight fifteen". caption: Take fifty milligrams at eight fifty, and you can eat first.
     flags: 50 / 15?  8:50 / 8:15?. thin lines: milligrams
ok   1280px clip 02: caption words arrived
ok   1280px clip 02: at least one number is marked
ok   1280px clip 02: no sideways scroll
ok   1280px clip 02: the tap card opens
ok   1280px clip 02: the tap turns it green: 50 ✓ confirmed by speaker
ok   1280px clip 02: the mic is still on while listening
ok   1280px clip 02: Stop releases the mic track
ok   1280px clip 02: the page says it stopped and keeps the words
ok   1280px clip 02: no page errors 
ok   1280px clip 06: the page says where the sound goes before the press
ok   1280px clip 06: "Listening" shows, with a Stop button
     clip said "ten fifteen". caption: Room 14 opens at 10:15, and you can wait inside.
     flags: none. thin lines: 14  10:15,
ok   1280px clip 06: caption words arrived
ok   1280px clip 06: at least one number is marked
ok   1280px clip 06: no sideways scroll
ok   1280px clip 06: the tap card opens
ok   1280px clip 06: the tap turns it green: 14 ✓ confirmed by speaker
ok   1280px clip 06: the mic is still on while listening
ok   1280px clip 06: Stop releases the mic track
ok   1280px clip 06: the page says it stopped and keeps the words
ok   1280px clip 06: no page errors 
ok   1280px page hidden: the mic turns off and the page says so
ok   1280px left alone: the mic turns itself off after 61 s
ok   1280px mic refused: the page says "Mic refused"
ok   1280px mic refused: the typed box still flags, nothing claims to listen
ok   1280px no mic: the page says "No mic"
ok   1280px token route answers 503: the page says "No token"
ok   1280px token route answers 503: the mic is released
ok   1280px token route answers 503: the typed box still flags
ok   1280px token route answers 502: the page says "No token"
ok   1280px token route answers 502: the mic is released
ok   1280px token route answers 502: the typed box still flags
ok   1280px token route answers 429: the page says "Limit reached"
ok   1280px token route answers 429: the mic is released
ok   1280px token route answers 429: the typed box still flags
--- stderr
    '    - retrying scroll into view action',
    '      - waiting 100ms',
    '    58 × waiting for element to be stable',
    '       - element is not visible',
    '     - retrying scroll into view action',
    '       - waiting 500ms'
  ],
  name: 'TimeoutError'
}
Node.js v24.22.2
```

## 2026-12-24 14:18 PASS command: `node scripts/mic-walk.mjs`
Commit: d31c165
Exit 0 in 122 s
```
ok   1280px clip 02: the page says where the sound goes before the press
ok   1280px clip 02: "Listening" shows, with a Stop button
     clip said "eight fifteen". caption: Take fifty milligrams at eight fifty, and you can eat first.
     flags: 50 / 15?  8:50 / 8:15?. thin lines: milligrams
ok   1280px clip 02: caption words arrived
ok   1280px clip 02: at least one number is marked
ok   1280px clip 02: no sideways scroll
ok   1280px clip 02: the tap card opens
[42 lines left out]
ok   390px clip 02: the mic is still on while listening
ok   390px clip 02: Stop releases the mic track
ok   390px clip 02: the page says it stopped and keeps the words
ok   390px clip 02: no page errors 
ok   390px clip 06: the page says where the sound goes before the press
ok   390px clip 06: "Listening" shows, with a Stop button
     clip said "ten fifteen". caption: Room 14 opens at 10:15, and you can wait inside.
     flags: none. thin lines: 14  10:15,
ok   390px clip 06: caption words arrived
ok   390px clip 06: at least one number is marked
ok   390px clip 06: no sideways scroll
ok   390px clip 06: the tap card opens
ok   390px clip 06: the tap turns it green: 14 ✓ confirmed by speaker
ok   390px clip 06: the mic is still on while listening
ok   390px clip 06: Stop releases the mic track
ok   390px clip 06: the page says it stopped and keeps the words
ok   390px clip 06: no page errors 
ok   390px page hidden: the mic turns off and the page says so
ok   390px mic refused: the page says "Mic refused"
ok   390px mic refused: the typed box still flags, nothing claims to listen
ok   390px no mic: the page says "No mic"
ok   390px token route answers 503: the page says "No token"
ok   390px token route answers 503: the mic is released
ok   390px token route answers 503: the typed box still flags
ok   390px token route answers 502: the page says "No token"
ok   390px token route answers 502: the mic is released
ok   390px token route answers 502: the typed box still flags
ok   390px token route answers 429: the page says "Limit reached"
ok   390px token route answers 429: the mic is released
ok   390px token route answers 429: the typed box still flags
ok   390px no key on the server: the mic section is hidden
PASS: live captions from a fake mic, the tap card, Stop, the mic turning itself off, and every refused state, at 1280 and 390 px.
```

## 2026-12-24 14:20 PASS command: `node scripts/scoreboard.mjs`
Commit: d31c165
Exit 0 in 0 s
```
== The 60 clips the new rule was tuned on (2026-12-24, nova-3) ==
quiet -18 dB: 20 clips, 71 risky items, 2 misheard, 69 heard right
   first rule: caught 0 of 2 (0 on the word, 0 beside a missing word, 0 by a noisy line), missed 2. Flagged 43 of 69 right ones (62%). 47 of 47 flags false. 19.7% of words flagged
   new rule  : caught 2 of 2 (1 on the word, 1 beside a missing word, 0 by a noisy line), missed 0. Flagged 10 of 69 right ones (14%). 11 of 14 flags false. 7.8% of words flagged
cafe -8 dB: 20 clips, 71 risky items, 7 misheard, 64 heard right
   first rule: caught 0 of 7 (0 on the word, 0 beside a missing word, 0 by a noisy line), missed 7. Flagged 43 of 64 right ones (67%). 49 of 49 flags false. 20.7% of words flagged
   new rule  : caught 6 of 7 (5 on the word, 0 beside a missing word, 1 by a noisy line), missed 1. Flagged 12 of 64 right ones (19%). 13 of 20 flags false. 12.4% of words flagged
loud -2 dB: 20 clips, 71 risky items, 23 misheard, 48 heard right
[29 lines left out]
   new rule  : caught 29 of 39 (9 on the word, 2 beside a missing word, 18 by a noisy line), missed 10. Flagged 18 of 29 right ones (62%). 15 of 48 flags false. 62.8% of words flagged
total: 60 clips, 204 risky items, 52 misheard, 152 heard right
   first rule: caught 8 of 52 (7 on the word, 1 beside a missing word, 0 by a noisy line), missed 44. Flagged 95 of 152 right ones (63%). 105 of 121 flags false. 14.4% of words flagged
   new rule  : caught 34 of 52 (11 on the word, 2 beside a missing word, 21 by a noisy line), missed 18. Flagged 53 of 152 right ones (35%). 59 of 109 flags false. 30.4% of words flagged
dose: 24 items, 3 misheard, caught 0 by the first rule and 1 by the new one; 17 and 4 of 21 right ones flagged
unit: 24 items, 8 misheard, caught 0 by the first rule and 5 by the new one; 7 and 6 of 16 right ones flagged
time: 60 items, 16 misheard, caught 6 by the first rule and 10 by the new one; 42 and 26 of 44 right ones flagged
negation: 60 items, 18 misheard, caught 1 by the first rule and 12 by the new one; 0 and 2 of 42 right ones flagged
number: 36 items, 7 misheard, caught 1 by the first rule and 6 by the new one; 29 and 15 of 29 right ones flagged
Printed as another number: 15. Nothing printed: 13. Printed as a plain word: 24.
Score of numbers, times and doses: 94 heard right, mean 0.907; 19 misheard, mean 0.613
Caption lag behind the audio: median 20 ms, worst 2009 ms, over 407 updates
missed by the new rule: quiet 32 "fifty" printed as "quickly", score 0.6621
missed by the new rule: quiet 40 "can't" printed as "can", score 0.999
missed by the new rule: cafe 23 "milliliters" printed as "millimeters", score 0.957
missed by the new rule: cafe 29 "five fifteen" printed as "05/15,", score 0.9917
missed by the new rule: cafe 36 "three forty" printed as "three forties.", score 0.7268
missed by the new rule: cafe 37 "nine fourteen" printed as "line 14.", score 0.7729
missed by the new rule: cafe 38 "can" printed as "a", score 0.604
missed by the new rule: cafe 40 "can't" printed as "and", score 0.8906
missed by the new rule: loud 24 "six fifty" printed as "6", score 0.9634
missed by the new rule: loud 25 "can't" printed as "come", score 0.8164
missed by the new rule: loud 28 "twelve" printed as "nothing"
missed by the new rule: loud 28 "units" printed as "nothing"
missed by the new rule: loud 28 "twelve forty" printed as "nothing"
missed by the new rule: loud 28 "can" printed as "nothing"
missed by the new rule: loud 38 "seventy five" printed as "nothing"
missed by the new rule: loud 38 "grams" printed as "nothing"
missed by the new rule: loud 38 "four thirteen" printed as "nothing"
missed by the new rule: loud 38 "can" printed as "nothing"
Verdict on the new clips, by the plan written before the run: better, but it did not hold up.
Wrote data/results.json.
```

## 2026-12-24 15:30 PASS command: `node scripts/mic-walk.mjs`
Commit: b677a20
Exit 0 in 60 s
```
ok   1280px clip loud/03: the page says where the sound goes before the press
ok   1280px clip loud/03: "Listening" shows, with a Stop button
     clip said "gate thirty". caption: The bus leaves at 07:13 and day? 13, and we? have green five?
     flags: and day?  we?  five?. thin lines: 07:13  13,
ok   1280px clip loud/03: caption words arrived
ok   1280px clip loud/03: at least one number is marked
ok   1280px clip loud/03: no sideways scroll
ok   1280px clip loud/03: the tap card opens
[41 lines left out]
ok   390px clip loud/03: the mic is still on while listening
ok   390px clip loud/03: Stop releases the mic track
ok   390px clip loud/03: the page says it stopped and keeps the words
ok   390px clip loud/03: no page errors 
ok   390px clip cafe/06: the page says where the sound goes before the press
ok   390px clip cafe/06: "Listening" shows, with a Stop button
     clip said "ten fifteen". caption: Room 14 opens at 10:15, and you can wait inside.
     flags: none. thin lines: 14  10:15,
ok   390px clip cafe/06: caption words arrived
ok   390px clip cafe/06: at least one number is marked
ok   390px clip cafe/06: no sideways scroll
ok   390px clip cafe/06: the tap card opens
ok   390px clip cafe/06: the tap turns it green: 10:50 ✓ confirmed by speaker
ok   390px clip cafe/06: the mic is still on while listening
ok   390px clip cafe/06: Stop releases the mic track
ok   390px clip cafe/06: the page says it stopped and keeps the words
ok   390px clip cafe/06: no page errors 
ok   390px page hidden: the mic turns off and the page says so
ok   390px mic refused: the page says "Mic refused"
ok   390px mic refused: the typed box still flags, nothing claims to listen
ok   390px no mic: the page says "No mic"
ok   390px token route answers 503: the page says "No token"
ok   390px token route answers 503: the mic is released
ok   390px token route answers 503: the typed box still flags
ok   390px token route answers 502: the page says "No token"
ok   390px token route answers 502: the mic is released
ok   390px token route answers 502: the typed box still flags
ok   390px token route answers 429: the page says "Limit reached"
ok   390px token route answers 429: the mic is released
ok   390px token route answers 429: the typed box still flags
ok   390px no key on the server: the mic section is hidden
PASS: live captions from a fake mic, the tap card, Stop, the mic turning itself off, and every refused state, at 1280 and 390 px.
```

## 2026-12-24 15:31 PASS command: `node scripts/stream-walk.mjs`
Commit: b677a20
Exit 0 in 8 s
```
ok   the mic runs for five minutes
ok   the card shows the sentence with a blank in it
ok   the sentence is big enough to read turned round (30.744 px)
ok   Tab stays inside the card
ok   Shift+Tab stays inside the card
ok   the card closes on the answer
ok   words heard while the card was open are on their own line: ["Go to room 50 ✓ confirmed by speaker on the left","and never after nine"]
ok   an answer survives the same sound being sent again
ok   a green answer can be tapped and changed
ok   undo puts the question back
ok   Back closes the card and leaves the page alone
ok   one choice is a yes or no, not a lone button
ok   the keypad answer lands in the caption
ok   a noisy line asks the speaker to say it again, with no typing box
ok   the card shows the repeat as it is heard
ok   the repeat is on a new line under the noisy one
ok   the next words are not hidden under anything
ok   near the end one press gives five more minutes on the same mic
ok   left alone it stops after five minutes
ok   starting again keeps every line and answer
ok   when the limit per visitor is reached the page says so
ok   the lines go only when asked
ok   no sideways scroll
ok   no page errors 
Taps from amber to green: 2 for a number on a button, 5 for 16 on the keypad, 2 for a noisy line said again.
PASS: live captions with a fake speech service, at 390 px.
```

## 2026-12-24 15:32 PASS command: `node scripts/scoreboard.mjs`
Commit: b677a20
Exit 0 in 0 s
```
== First 60 clips: the second rule was tuned on them (2026-12-24, nova-3) ==
quiet -18 dB: 20 clips, 71 risky items, 2 misheard, 69 heard right, the truth on a card for 1
   first rule : caught 0 of 2 (0 on the word, 0 beside a missing word, 0 by a noisy line), offered 0. False alarms 43 of 69 (62%). 47 flags on 20% of words. Net -62.3
   second rule: caught 2 of 2 (1 on the word, 1 beside a missing word, 0 by a noisy line), offered 1. False alarms 10 of 69 (14%). 14 flags on 8% of words. Net 85.5
   under 0.85 : caught 1 of 2 (0 on the word, 1 beside a missing word, 0 by a noisy line), offered 0. False alarms 3 of 69 (4%). 13 flags on 6% of words. Net 45.7
cafe -8 dB: 20 clips, 71 risky items, 7 misheard, 64 heard right, the truth on a card for 1
   first rule : caught 0 of 7 (0 on the word, 0 beside a missing word, 0 by a noisy line), offered 0. False alarms 43 of 64 (67%). 49 flags on 21% of words. Net -67.2
   second rule: caught 6 of 7 (5 on the word, 0 beside a missing word, 1 by a noisy line), offered 1. False alarms 12 of 64 (19%). 20 flags on 12% of words. Net 67.0
[148 lines left out]
missed by the 0.85 rule: loud 49 "can't" printed as "nothing"
missed by the 0.85 rule: loud 50 "thirteen" printed as "nothing"
missed by the 0.85 rule: loud 50 "two thirteen" printed as "nothing"
missed by the 0.85 rule: loud 50 "can" printed as "nothing"
missed by the 0.85 rule: loud 51 "eighty" printed as "nothing"
missed by the 0.85 rule: loud 51 "one fifty" printed as "nothing"
missed by the 0.85 rule: loud 51 "can't" printed as "nothing"
missed by the 0.85 rule: loud 52 "nineteen" printed as "nothing"
missed by the 0.85 rule: loud 52 "four forty" printed as "nothing"
missed by the 0.85 rule: loud 52 "can" printed as "nothing"
missed by the 0.85 rule: loud 54 "can" printed as "nothing"
missed by the 0.85 rule: loud 55 "fifteen" printed as "nothing"
missed by the 0.85 rule: loud 55 "milliliters" printed as "nothing"
missed by the 0.85 rule: loud 55 "six thirty" printed as "nothing"
missed by the 0.85 rule: loud 55 "can't" printed as "nothing"
missed by the 0.85 rule: loud 56 "twenty" printed as "nothing"
missed by the 0.85 rule: loud 56 "grams" printed as "nothing"
missed by the 0.85 rule: loud 56 "ten fifty" printed as "nothing"
missed by the 0.85 rule: loud 56 "can" printed as "nothing"
missed by the 0.85 rule: loud 57 "eighty" printed as "nothing"
missed by the 0.85 rule: loud 57 "milligrams" printed as "nothing"
missed by the 0.85 rule: loud 57 "one fourteen" printed as "nothing"
missed by the 0.85 rule: loud 57 "can't" printed as "nothing"
missed by the 0.85 rule: loud 58 "seventeen" printed as "nothing"
missed by the 0.85 rule: loud 58 "units" printed as "nothing"
missed by the 0.85 rule: loud 58 "can" printed as "nothing"
missed by the 0.85 rule: loud 60 "sixty" printed as "nothing"
missed by the 0.85 rule: loud 60 "grams" printed as "nothing"
missed by the 0.85 rule: loud 60 "five thirteen" printed as "nothing"
missed by the 0.85 rule: loud 60 "can" printed as "nothing"
On the fresh clips: net -8.3 for the second rule, 7.1 for the 0.85 rule. By the plan the page uses: simple.
Wrote data/results.json.
```

## 2026-12-24 20:08 PASS command: `node scripts/mic-walk.mjs`
Commit: bc504bc
Exit 0 in 82 s
```
ok   1280px clip cafe/15: the page says where the sound goes before the press
ok   1280px clip cafe/15: "Listening" shows, with a Stop button
     clip said "thirteen dollars". caption: My / Your? total is 13 / $38? almost / use? 06/03/1950 / $3.50? and you can't pay in cash.
     flags: My / Your?  13 / $38?  almost / use?  06/03/1950 / $3.50?. thin lines: none
ok   1280px clip cafe/15: caption words arrived
ok   1280px clip cafe/15: at least one number is marked
ok   1280px clip cafe/15: no sideways scroll
ok   1280px clip cafe/15: the tap card opens
[42 lines left out]
ok   390px clip cafe/15: Stop releases the mic track
ok   390px clip cafe/15: the page says it stopped and keeps the words
ok   390px clip cafe/15: no page errors 
ok   390px clip cafe/06: the page says where the sound goes before the press
ok   390px clip cafe/06: "Listening" shows, with a Stop button
     clip said "ten fifteen". caption: Room 14 opens at 10:15, and you can wait inside.
     flags: none. thin lines: 14  10:15,
ok   390px clip cafe/06: caption words arrived
ok   390px clip cafe/06: at least one number is marked
ok   390px clip cafe/06: no sideways scroll
ok   390px clip cafe/06: the tap card opens
ok   390px clip cafe/06: the tap turns it green: 10:50 ✓ confirmed by speaker
ok   390px clip cafe/06: the mic is still on while listening
ok   390px clip cafe/06: Stop releases the mic track
ok   390px clip cafe/06: the page says it stopped and keeps the words
ok   390px clip cafe/06: no page errors 
ok   390px page hidden: the mic turns off and the page says so
ok   390px mic refused: the page says "Mic refused"
ok   390px mic refused: the typed box still flags, nothing claims to listen
ok   390px no mic: the page says "No mic"
ok   390px token route answers 503: the page says "No token"
ok   390px token route answers 503: the mic is released
ok   390px token route answers 503: the typed box still flags
ok   390px token route answers 502: the page says "No token"
ok   390px token route answers 502: the mic is released
ok   390px token route answers 502: the typed box still flags
ok   390px token route answers 429: the page says "Limit reached"
ok   390px token route answers 429: the mic is released
ok   390px token route answers 429: the typed box still flags
ok   390px no key on the server: the mic section is hidden
ok   the second listener answered 6 of 6 pieces, 1387 ms in the middle case, 2535 ms at worst
PASS: live captions from a fake mic, the tap card, Stop, the mic turning itself off, and every refused state, at 1280 and 390 px.
```
