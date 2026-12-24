#!/bin/sh
# Makes the synthetic test clips: macOS voices mixed with synthetic cafe noise.
# Output: clips/out/<level>/<id>.wav, 16 kHz mono 16-bit. Run: npm run clips
# The second set: npm run clips -- new      (clips/sentences-new.json -> clips/out-new)
# The third set:  npm run clips -- fresh    (clips/sentences-fresh.json -> clips/out-fresh, a different noise)
set -eu
cd "$(dirname "$0")/.."
SET=clips/sentences.json
OUT=clips/out
if [ "${1:-}" = new ]; then SET=clips/sentences-new.json; OUT=clips/out-new; fi
if [ "${1:-}" = fresh ]; then SET=clips/sentences-fresh.json; OUT=clips/out-fresh; fi
export SET
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

ECHO=anull
if [ "${1:-}" = fresh ]; then
# A tiled hall with nobody talking: a low rumble, a second of steam every three, a till that beeps, and an echo on the voice.
ECHO="aecho=0.8:0.85:37|61|97|143:0.45|0.35|0.25|0.18"
ffmpeg -v error -y \
  -f lavfi -i "anoisesrc=color=brown:amplitude=0.6:seed=41" \
  -f lavfi -i "anoisesrc=color=white:amplitude=0.5:seed=42" \
  -f lavfi -i "sine=frequency=1800" \
  -filter_complex "[1]highpass=f=1500,volume='if(lt(mod(t,3.1),1.1),0.5,0.02)':eval=frame[steam];[2]volume='if(lt(mod(t,1.7),0.12),0.6,0)':eval=frame[till];[0][steam][till]amix=inputs=3:duration=shortest:normalize=0,loudnorm=I=-20[n]" \
  -map "[n]" -t 30 -ar 16000 -ac 1 "$TMP/noise.wav"
else
# Cafe noise: four voices talking over each other, plus pink noise for the room.
say -v Fred -o "$TMP/b1.aiff" "I told her we should meet on Thursday but she said the weekend was better for everyone, so now we are looking at Sunday afternoon near the park."
say -v Kathy -o "$TMP/b2.aiff" "Could I get a large coffee with oat milk and one of those almond pastries, and maybe a glass of water as well, thank you so much."
say -v Ralph -o "$TMP/b3.aiff" "The game last night went to overtime and nobody could believe the final score, honestly it was the best match of the whole season."
say -v Albert -o "$TMP/b4.aiff" "My sister is moving to a new flat next month and she asked whether we could help carry the boxes up the stairs on Saturday morning."
ffmpeg -v error -y \
  -stream_loop 3 -i "$TMP/b1.aiff" -stream_loop 3 -i "$TMP/b2.aiff" \
  -stream_loop 3 -i "$TMP/b3.aiff" -stream_loop 3 -i "$TMP/b4.aiff" \
  -f lavfi -i "anoisesrc=color=pink:amplitude=0.25:seed=15" \
  -filter_complex "[1]adelay=700[b];[2]adelay=1500[c];[3]adelay=2300[d];[0][b][c][d][4]amix=inputs=5:duration=shortest:normalize=0,loudnorm=I=-20[n]" \
  -map "[n]" -t 20 -ar 16000 -ac 1 "$TMP/noise.wav"
fi

node -e '
const s = JSON.parse(require("fs").readFileSync(process.env.SET, "utf8"));
for (const c of s.clips) console.log([c.id, c.voice, c.text].join("\t"));
' > "$TMP/list.tsv"
LEVELS=$(node -e '
const s = JSON.parse(require("fs").readFileSync(process.env.SET, "utf8"));
console.log(Object.entries(s.levels).map(([k, v]) => k + ":" + v).join(" "));
')

while IFS="$(printf '\t')" read -r id voice text; do
  say -v "$voice" -o "$TMP/$id.aiff" "$text"
  ffmpeg -v error -y -i "$TMP/$id.aiff" -af "$ECHO,loudnorm=I=-20,apad=pad_dur=0.6" -ar 16000 -ac 1 "$TMP/$id.wav" </dev/null
  # In the third set each clip starts somewhere else in the noise, so the steam does not always hit the same word.
  SKIP=0; if [ "${1:-}" = fresh ]; then SKIP=$((id % 7)); fi
  for pair in $LEVELS; do
    level=${pair%%:*}
    gain=${pair##*:}
    mkdir -p "$OUT/$level"
    # gain is the noise level in dB relative to the voice
    ffmpeg -v error -y -i "$TMP/$id.wav" -ss "$SKIP" -i "$TMP/noise.wav" \
      -filter_complex "[1]volume=${gain}dB[n];[0][n]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[o]" \
      -map "[o]" -ar 16000 -ac 1 -c:a pcm_s16le "$OUT/$level/$id.wav" </dev/null
  done
done < "$TMP/list.tsv"
echo "made $(find "$OUT" -name '*.wav' | wc -l | tr -d ' ') clips in $OUT"
