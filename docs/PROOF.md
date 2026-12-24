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
