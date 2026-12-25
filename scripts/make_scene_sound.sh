#!/bin/sh
# Makes the two sounds behind the first screen's sound switch, and copies three test clips for the page.
# Cafe noise uses the same recipe as scripts/make_clips.sh: four macOS voices at once plus pink noise.
# The voice is a macOS voice. No real person is recorded. Run: sh scripts/make_scene_sound.sh
set -eu
cd "$(dirname "$0")/.."
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p public/sound public/clips
say -v Fred -o "$TMP/b1.aiff" "I told her we should meet on Thursday but she said the weekend was better for everyone, so now we are looking at Sunday afternoon near the park."
say -v Kathy -o "$TMP/b2.aiff" "Could I get a large coffee with oat milk and one of those almond pastries, and maybe a glass of water as well, thank you so much."
say -v Ralph -o "$TMP/b3.aiff" "The game last night went to overtime and nobody could believe the final score, honestly it was the best match of the whole season."
say -v Albert -o "$TMP/b4.aiff" "My sister is moving to a new flat next month and she asked whether we could help carry the boxes up the stairs on Saturday morning."
ffmpeg -v error -y \
  -stream_loop 3 -i "$TMP/b1.aiff" -stream_loop 3 -i "$TMP/b2.aiff" \
  -stream_loop 3 -i "$TMP/b3.aiff" -stream_loop 3 -i "$TMP/b4.aiff" \
  -f lavfi -i "anoisesrc=color=pink:amplitude=0.25:seed=15" \
  -filter_complex "[1]adelay=700[b];[2]adelay=1500[c];[3]adelay=2300[d];[0][b][c][d][4]amix=inputs=5:duration=shortest:normalize=0,loudnorm=I=-26[n]" \
  -map "[n]" -t 20 -ar 22050 -ac 1 -c:a aac -b:a 48k public/sound/cafe.m4a
say -v Samantha -o "$TMP/v.aiff" "Room fifteen at nine fifty, and bring eighteen dollars."
ffmpeg -v error -y -i "$TMP/v.aiff" -af "loudnorm=I=-18" -ar 22050 -ac 1 -c:a aac -b:a 48k public/sound/voice.m4a
# The four clips shown on the page, made from the very files that were sent to the speech service.
rm -f public/clips/*.m4a
for clip in out/cafe/15 out/cafe/17 out-fresh/quiet/42 out-new/cafe/25; do
  name=$(echo "$clip" | sed 's|^[^/]*/||; s|/|-|')
  ffmpeg -v error -y -i "clips/$clip.wav" -ac 1 -c:a aac -b:a 48k "public/clips/$name.m4a"
done
ls -la public/sound public/clips
