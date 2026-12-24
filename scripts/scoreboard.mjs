// The scoreboard: every synthetic test clip, once, live through Deepgram. Writes data/results.json.
// Run: npm run scoreboard      Needs DEEPGRAM_API_KEY and the clips from `npm run clips`.
//
// HOW A WORD IS COUNTED. Written before the run, and not changed after seeing a result.
// 1. Each clip has a known script. clips/sentences.json lists its risky items: every number,
//    clock time, dose unit and can or can't in the sentence. A clock time ("eight fifteen") is one item.
//    A dose unit is a unit in the sound-alike table (milligrams, micrograms, grams, milliliters, units).
// 2. The script and the caption are both put into one spelling (lib/score.ts, canon): number words become
//    digits, "8:15" and "08:15" become 8 and 15, "forty five" becomes 45, "mg" becomes milligrams.
//    So "8:15" for "eight fifteen" is formatting, not a mishearing.
// 3. The two are lined up word for word by edit distance (a number lines up with a number when there is one). An item is HEARD RIGHT when the caption
//    words in its place, joined, equal the script's. Anything else is MISHEARD, a dropped word too.
// 4. An item is FLAGGED when lib/risk.ts puts a flag on a caption word standing in its place.
//    A dropped word has no caption word, so it counts as misheard and not flagged.
// 5. Reported per noise level and in total: items, misheard, misheard and flagged (caught),
//    misheard and not flagged (missed), heard right but flagged anyway, flags on words that are
//    no item, and the share of all caption words that carry a flag.
//    Also: a misheard item is "as another number" when a caption word in its place is a number,
//    and "lost" when it was dropped or became a plain word. Flags can only ever sit on words the caption printed.
// 6. Only final words are counted, with smart_format on, the same socket call as spike/spike.mjs.
//    Each clip is sent once at the speed of speech. No clip is run again or left out.
//
// RUN HISTORY. The first full run (2026-12-24, in docs/PROOF.md) showed two bugs in the counting, not in the flag rules:
// "$4.50" for "four fifty" was counted as a mishearing though it is formatting, and "Mania 1114" for
// "room eighty at eleven fourteen" lined 1114 up against the wrong words. Both are fixed in lib/score.ts with tests.
// The flag rules in lib/risk.ts were not touched. The numbers on the page come from a fresh run made after the fix.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { scoreClip } from '../lib/score.ts';

const root = new URL('..', import.meta.url);
const fail = (line) => { console.error(line); process.exit(1); };

function readKey() {
  if (process.env.DEEPGRAM_API_KEY) return process.env.DEEPGRAM_API_KEY.trim();
  const file = new URL('.env.local', root);
  if (!existsSync(file)) return '';
  const m = /^DEEPGRAM_API_KEY=(.*)$/m.exec(readFileSync(file, 'utf8'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
}
const key = readKey();
if (!key) fail('DEEPGRAM_API_KEY is not set. Run `hack secret set DEEPGRAM_API_KEY`, then `hack secret env`.');

const set = JSON.parse(readFileSync(new URL('clips/sentences.json', root), 'utf8'));
const levels = Object.keys(set.levels);
for (const level of levels) for (const clip of set.clips) {
  if (!existsSync(new URL(`clips/out/${level}/${clip.id}.wav`, root))) fail(`clips/out/${level}/${clip.id}.wav is missing. Run \`npm run clips\` first.`);
}

async function mintToken() {
  const res = await fetch('https://api.deepgram.com/v1/auth/grant', {
    method: 'POST',
    headers: { Authorization: `Token ${key}`, 'Content-Type': 'application/json' },
    body: '{}',
  }).catch((e) => fail(`Could not reach Deepgram: ${e.message}`));
  if (!res.ok) fail(`Deepgram token request failed with status ${res.status}.`);
  return (await res.json()).access_token;
}

function pcm(path) {
  const buf = readFileSync(path);
  return buf.subarray(buf.indexOf('data', 12, 'latin1') + 8);
}

const MODEL = 'nova-3';
const CHUNK = 3200; // 100 ms of 16 kHz 16-bit mono
function listen(token, audio) {
  const url = `wss://api.deepgram.com/v1/listen?model=${MODEL}&language=en&encoding=linear16&sample_rate=16000&interim_results=true&smart_format=true`;
  return new Promise((resolve) => {
    const ws = new WebSocket(url, ['bearer', token]);
    const out = { opened: false, words: [], lags: [] };
    let t0 = 0;
    ws.onopen = async () => {
      out.opened = true;
      t0 = performance.now();
      for (let i = 0; i < audio.length; i += CHUNK) {
        ws.send(audio.subarray(i, i + CHUNK));
        const due = t0 + ((i + CHUNK) / 32000) * 1000;
        await new Promise((r) => setTimeout(r, Math.max(0, due - performance.now())));
      }
      ws.send(JSON.stringify({ type: 'CloseStream' }));
    };
    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      const msg = JSON.parse(ev.data);
      const alt = msg.type === 'Results' ? msg.channel?.alternatives?.[0] : null;
      if (!alt?.words?.length) return;
      out.lags.push(performance.now() - t0 - (msg.start + msg.duration) * 1000);
      if (msg.is_final) out.words.push(...alt.words);
    };
    ws.onerror = () => {};
    ws.onclose = () => resolve(out);
  });
}

const blank = () => ({ clips: 0, items: 0, misheard: 0, caught: 0, missed: 0, right: 0, rightFlagged: 0, otherFlags: 0, words: 0, flags: 0, asNumber: 0, asNumberCaught: 0, lost: 0, lostCaught: 0 });
const add = (t, s, got) => {
  t.clips++; t.words += got.words; t.flags += got.flags; t.otherFlags += got.otherFlags;
  for (const i of got.items) {
    t.items++;
    if (i.right) { t.right++; if (i.flagged) t.rightFlagged++; }
    else {
      t.misheard++; if (i.flagged) t.caught++; else t.missed++;
      if (i.asNumber) { t.asNumber++; if (i.flagged) t.asNumberCaught++; } else { t.lost++; if (i.flagged) t.lostCaught++; }
    }
  }
};
const total = blank();
const byLevel = Object.fromEntries(levels.map((l) => [l, blank()]));
const byKind = {};
const mishearings = [];
const clips = [];
const lags = [];
const scores = { right: [], misheard: [] };
const when = new Date();

console.log(`${set.clips.length} sentences at ${levels.length} noise levels. Voices and noise are synthetic. Model ${MODEL}.`);
for (const level of levels) {
  console.log(`\n== ${level}: noise ${set.levels[level]} dB against the voice ==`);
  for (const clip of set.clips) {
    const r = await listen(await mintToken(), pcm(new URL(`clips/out/${level}/${clip.id}.wav`, root)));
    if (!r.opened) fail(`Clip ${clip.id} at ${level}: the socket did not open.`);
    const heard = r.words.map((w) => ({ text: w.punctuated_word ?? w.word, confidence: w.confidence }));
    const got = scoreClip(clip.text, clip.items, heard);
    add(total, level, got); add(byLevel[level], level, got);
    lags.push(...r.lags);
    for (const i of got.items) {
      const k = (byKind[i.kind] ??= { items: 0, misheard: 0, caught: 0, missed: 0, rightFlagged: 0 });
      k.items++;
      if (i.right) { if (i.flagged) k.rightFlagged++; } else { k.misheard++; if (i.flagged) k.caught++; else k.missed++; }
      if (i.kind !== 'unit' && i.kind !== 'negation' && i.score !== null) scores[i.right ? 'right' : 'misheard'].push(i.score);
      if (!i.right) mishearings.push({ level, clip: clip.id, kind: i.kind, said: i.said, heard: i.heard, asNumber: i.asNumber, flagged: i.flagged, score: i.score });
    }
    clips.push({ level, clip: clip.id, said: clip.text, heard: heard.map((w) => w.text).join(' ') });
    const wrong = got.items.filter((i) => !i.right);
    console.log(`${clip.id} said:  ${clip.text}`);
    console.log(`   heard: ${heard.map((w) => w.text).join(' ') || '(nothing)'}`);
    console.log(`   ${wrong.length ? wrong.map((i) => `MISHEARD "${i.said}" as "${i.heard || '(nothing)'}", ${i.flagged ? 'flagged' : 'NOT flagged'}`).join('; ') : 'all items heard right'}`);
  }
}

const mean = (a) => (a.length ? Number((a.reduce((x, y) => x + y, 0) / a.length).toFixed(3)) : null);
const sorted = [...lags].sort((a, b) => a - b);
const results = {
  when: when.toISOString(),
  model: MODEL,
  note: 'Synthetic macOS voices over synthetic cafe noise. No real person. Each clip sent once, live, through the Deepgram listen socket.',
  sentences: set.clips.length,
  levels: Object.fromEntries(levels.map((l) => [l, { noiseDb: set.levels[l], ...byLevel[l] }])),
  total,
  byKind,
  mishearings,
  clips,
  numberScores: { right: scores.right.length, rightMean: mean(scores.right), misheard: scores.misheard.length, misheardMean: mean(scores.misheard) },
  lagMs: { median: Math.round(sorted[Math.floor(sorted.length / 2)]), worst: Math.round(sorted[sorted.length - 1]), updates: sorted.length },
};
writeFileSync(new URL('data/results.json', root), JSON.stringify(results, null, 1) + '\n');

console.log('\n--- Scoreboard ---');
const line = (name, t) => console.log(`${name}: ${t.clips} clips, ${t.items} risky items, ${t.misheard} misheard (${t.caught} flagged, ${t.missed} not flagged), ${t.rightFlagged} of ${t.right} right ones flagged too, ${t.otherFlags} flags on other words, ${t.flags} of ${t.words} words flagged (${((t.flags / t.words) * 100).toFixed(1)}%)`);
for (const l of levels) line(l, byLevel[l]);
line('total', total);
console.log(`Of the ${total.misheard} misheard: ${total.asNumber} printed as another number (${total.asNumberCaught} flagged), ${total.lost} dropped or printed as a plain word (${total.lostCaught} flagged)`);
for (const [k, v] of Object.entries(byKind)) console.log(`${k}: ${v.items} items, ${v.misheard} misheard (${v.caught} flagged, ${v.missed} not flagged), ${v.rightFlagged} right ones flagged too`);
console.log(`Speech score of numbers, times and doses: ${results.numberScores.right} heard right, mean ${results.numberScores.rightMean}; ${results.numberScores.misheard} misheard, mean ${results.numberScores.misheardMean}`);
console.log(`Caption lag behind the audio: median ${results.lagMs.median} ms, worst ${results.lagMs.worst} ms, over ${results.lagMs.updates} updates`);
console.log('PASS: every clip went through the live socket once. Wrote data/results.json.');
