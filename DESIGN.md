# Design

World: The counter where a number gets said once over noise: a pharmacy pick-up window or a cafe till, a phone held between two people and then turned round to face the other one. The papers and screens around it: a prescription label where the strength and the time are the only words that matter; the FDA and ISMP tall man lists, where the part of a drug name that differs is printed in capitals (DOBUTamine / DOPamine, vinBLAStine / vinCRIStine); the TeleCaption decoder, a black, silver and gold set-top box from about 1989 that put white type in black boxes over a TV picture; the live caption strip on a phone that prints every word in the same white with the same confidence; radio number rules where the speaker is the one who changes how a digit is said ("fife", "niner") so it cannot be misheard; the CMU pronouncing dictionary rows the build already uses (79 words, 38 partner pairs); Atkinson Hyperlegible, the Braille Institute typeface drawn so B and 8, O and 0, 1 and I and l cannot be confused. Sounds: one voice, cafe clatter under it, then nothing, because the answer is tapped and never has to be heard.

## Direction
The first screen is the phone on the counter already turned round to face you: flat counter teal edge to edge, two amber slabs filling it with the numerals 1 5 and 5 0 as tall as the slabs allow, and every sentence set as white monospace type in solid black caption boxes. Along the far edge the deaf reader's own caption line runs upside down, because it belongs to the person on the other side, with a slot waiting where the number goes. Nothing else is drawn: no phone frame, no counter texture, no icons, just teal, black boxes, white type, amber for the word in doubt and one flat green block when the speaker has confirmed it.

## Signature
The turn. The whole viewport rotates 180 degrees, the way the phone is turned round on a counter, and the visitor is the speaker.

Beat 1, alive on arrival (no input): black caption boxes type the build's demo sentence upright at mid screen, one word per beat: take, then an amber block reading 15 / 50?, then milligrams at nine. Under the amber block two rows of CMU sound tiles from the table line up and the one tile that differs stands twice as tall. After 1.6 seconds the entire scene swings 180 degrees in 700ms with a 5 degree overshoot and a 200ms settle. The caption is now small and upside down on the far edge and the two amber slabs face the visitor under the boxes "Did you say". While idle, every 5 seconds the scene nudges 2 degrees toward the visitor and settles, like a phone pushed across a counter.

Beat 2, first touch: tap a slab. It presses down 6px in 90ms. The other slab unhooks, tips about 8 degrees and falls off the bottom edge under gravity in 450ms. The scene swings back 180 degrees in 650ms. The chosen slab shrinks, flies into the slot in the caption line, drops the last 3px and turns into a green block with a small tag: confirmed by speaker. Whatever the visitor tapped is the truth, because the speaker is the authority. No right answer is faked.

Beat 3, payoff: two more real pairs from the table arrive and turn the same way (9:15 / 9:50, then 18 / 80 or milligrams / micrograms once the ordering fix is in). After the third, the caption line stands upright and whole with their three green words in it, and a caption box prints their own result, timed in the browser: "You settled 3 words in N seconds. Nobody had to say it twice." Under it, only numbers that exist: 38 sound-alike pairs, 27 flags in 20,733 words of a play, and the 40 clip scoreboard from the results file or the words "No results yet".

Sound, behind a visible switch that starts off: the build's own synthetic cafe noise file loops, the test clip voice says the sentence at each turn, and the noise cuts to silence at the instant the word goes green. The scene is complete with sound off.

If there is time: when the phone lies flat on a table (device tilt under about 15 degrees, asked for after a tap), the card draws facing the far side so a friend across the table taps it.

Build notes: the turn is one CSS rotate on a full-viewport wrapper, the fall is a CSS keyframe or matter-js, all pairs come from the existing table, so it runs with no key and no mic. Reduced motion gets a hard cut instead of the swing. This makes the untested amber, card, green path the first screen, so click test it on a phone before anything else. A plain-caption misprint is shown only once it comes from a recorded run.

Judging: Innovation is 45% of the marks and the new act here is the caption handing its doubt to the speaker, so the judge performs that act inside ten seconds instead of reading about it. The sound tiles and counts speak to Technical Implementation, and the scene needing no mic or login serves Functionality.

## Mascot
NONE. The subject is deafness and medicine doses, and a cute character reacting to a misheard dose would make light of both. The page's voice is the caption itself: white type in black boxes speaking in the first person for the deaf reader. The only thing that behaves like a character is the amber pair, which stands taller than the words around it.

## Hook
Did you say 15 or 50?

Line under it, in a caption box: I am deaf. My captions flag the numbers they may have misheard. Tap the one you said.

Also offered: Fifteen and fifty are one sound apart. (Check against the CMU rows that npm run table prints before using it.) | 27 flags in 20,733 words of a play.

## Tokens
- Paper #0E7C7B counter teal, flat, fills the screen. Caption boxes are #0B1416 with #FFFFFF type. One supporting flat: confirmed green #7CE38B, used only as the block behind a word the speaker has tapped.
- Ink #0B1416
- Accent #FFB81C. Its one job: Amber means this word is in doubt, and nothing else. It is the block behind 15 / 50?, the two slabs, and the one sound tile that differs. It leaves the screen the moment the speaker taps.
- Display type: Atkinson Hyperlegible Next (@fontsource-variable/atkinson-hyperlegible-next, weights 200 to 800), weight 800, for the slab numerals and the result count. Digits are letterspaced as the build has them: 1 5 and 5 0.
- Text type: Atkinson Hyperlegible Mono (@fontsource-variable/atkinson-hyperlegible-mono, weights 200 to 800), weight 700 in the caption boxes and sound tiles, 500 for small tags such as confirmed by speaker and the sound switch.

## First screen
Phone, after the opening turn, biggest first: (1) two amber slabs stacked, each the full width less a 12px teal gutter and about 34% of the height, numerals 1 5 and 5 0 in ink filling each slab; (2) above them two black caption boxes: "Did you say", then "I am deaf. My captions flag the numbers they may have misheard. Tap the one you said."; (3) along the top edge, upside down and small, the reader's caption line "take ___ milligrams at nine" with an amber slot where the number goes; (4) between the slabs, one thin row of sound tiles for fifteen over fifty with the differing tile tall and amber; (5) at the bottom edge in small mono: a switch reading "Cafe sound: off" and two plain links, "Play a test clip" and "Use my mic", which jump to the working tool below.

Laptop: the same scene with the slabs side by side, each about 44% of the width and 60% of the height, numerals around 30vh tall. The sound tiles sit in the gutter between them, the caption boxes sit top left inside the scene above the slabs, and the upside-down caption line runs across the full top edge. No nav bar, no logo block. The name is the question.

Below the first screen, kept from the build: the split screen with the plain caption on the left and the flagged caption on the right, the three sample clips, the mic, the "Not connected" box while there is no key, and the scoreboard that reads "No results yet" until the results file exists. Restyle these in the same caption boxes on teal. The typed-text test box keeps its label "Test tool: typed text, not speech".

## Avoid
- Showing the plain caption printing 50, or any caught and missed counts, before a recorded Deepgram run has produced them. Until then the scene uses only the sound-alike table.
- Amber anywhere except a word in doubt: no amber links, rules, switch or scoreboard. No LED dot lettering, which would put it next to two-fouls.
- A drawn phone, hand, counter texture, cafe illustration, ear icon or waveform decoration. The scene is flat teal, boxes, slabs and type.
- Sound that starts by itself, or a scene that needs sound to make sense. This is a page for deaf and hard of hearing people.
- Any wording that the product prevents medication errors or is for clinical use. It flags, asks and records the speaker's tap, and says it is not a medical device.

## References (study, never copy)
- [FDA Name Differentiation Project (tall man lettering)](https://www.fda.gov/drugs/medication-errors-related-cder-regulated-drug-products/fda-name-differentiation-project). Take: Mark only the part that differs and leave the rest alone. The pairs are always printed side by side: DOBUTamine / DOPamine. Do the same for sounds: under the amber pair show the CMU rows with the one differing sound standing taller than the others. Leave: The capitals themselves and any claim that marking prevents errors. The evidence for tall man lettering is mixed, so the page says what was flagged and confirmed, never that harm was prevented.
- [TeleCaption 4000 closed caption decoder, about 1989, The Henry Ford](https://www.thehenryford.org/collections/explore/artifact/389132). Take: Captions are white type in solid black boxes sitting on top of whatever is behind them. Every sentence on the page is set that way, on flat colour, so the page speaks in the caption's own voice. Leave: The box itself, the wood-and-silver nostalgia, scan lines, any retro TV frame.
- [Atkinson Hyperlegible, Braille Institute](https://www.brailleinstitute.org/freefont/). Take: A typeface whose whole brief is telling look-alike characters apart (it names B8, O0, 1Iil). Use it for the numerals so the 1, 5 and 0 on the two buttons are as unlike each other as type can make them. Leave: The specimen-sheet layout with character pairs in a grid.
- [ICAO spelling alphabet, digits table (fife, niner)](https://en.wikipedia.org/wiki/ICAO_spelling_alphabet). Take: The fix for a misheard number has always sat with the speaker, not the listener. That is the page's argument, so the first screen addresses the visitor as the speaker. Leave: Aviation dress: call signs, cockpit dials, radio static.
- [Sound, Bartosz Ciechanowski](https://ciechanow.ski/sound/). Take: A playable thing sits near the very top (a small keyboard you can press with fingers on a touchscreen) before any theory, and each demo has one control that changes one thing. Leave: The long single column of article text, sliders as the main control, and sound that starts with no visible switch.
- [Circles Sines and Signals: Sound, Jack Schaedler](https://jackschaedler.github.io/circles-sines-signals/sound.html). Take: Sound only after a press on a clearly labelled Play Sound button, and every figure still makes its point silent. Our scene must read fully with sound off. Leave: Numbered figures between paragraphs and footnotes. Ours is one scene, not an essay.

Pictures of them: 1-fda-name-differentiation-proje-a.jpg, 1-fda-name-differentiation-proje-b.jpg, 2-telecaption-4000-closed-captio-a.jpg, 2-telecaption-4000-closed-captio-b.jpg, 3-atkinson-hyperlegible-braille--a.jpg, 3-atkinson-hyperlegible-braille--b.jpg, 4-icao-spelling-alphabet-digits--a.jpg, 4-icao-spelling-alphabet-digits--b.jpg, 5-sound-bartosz-ciechanowski-a.jpg, 5-sound-bartosz-ciechanowski-b.jpg, 6-circles-sines-and-signals-soun-a.jpg, 6-circles-sines-and-signals-soun-b.jpg
