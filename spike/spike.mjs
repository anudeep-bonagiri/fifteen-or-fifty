// Spike: does Deepgram live captioning work the way the idea needs?
// Run: npm run spike            (cafe noise level)
//      npm run spike -- loud    (or quiet)
// Needs DEEPGRAM_API_KEY in the environment or in .env.local, and the clips from `npm run clips`.
// It uses Node's built-in WebSocket, which like a browser cannot set an Authorization header.
import { readFileSync, existsSync } from 'node:fs';
import { tag, clean } from '../lib/risk.ts';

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

const level = process.argv[2] ?? 'cafe';
const set = JSON.parse(readFileSync(new URL('clips/sentences.json', root), 'utf8'));
if (!(level in set.levels)) fail(`Unknown noise level "${level}". Use one of: ${Object.keys(set.levels).join(', ')}.`);
if (!existsSync(new URL(`clips/out/${level}/01.wav`, root))) fail('Test clips are missing. Run `npm run clips` first.');

async function mintToken() {
  const res = await fetch('https://api.deepgram.com/v1/auth/grant', {
    method: 'POST',
    headers: { Authorization: `Token ${key}`, 'Content-Type': 'application/json' },
    body: '{}',
  }).catch((e) => fail(`Could not reach Deepgram: ${e.message}`));
  if (res.status === 401) fail('Deepgram refused the key (401). DEEPGRAM_API_KEY is wrong or was deleted.');
  if (res.status === 403) fail('Deepgram refused the key (403). The key needs Member permission to mint tokens.');
  if (!res.ok) {
    const body = await res.text();
    if (/invalid credentials/i.test(body)) fail('Deepgram refused the key (invalid credentials). DEEPGRAM_API_KEY is wrong or was deleted.');
    fail(`Deepgram token request failed with status ${res.status}.`);
  }
  return (await res.json()).access_token;
}

function pcm(path) {
  const buf = readFileSync(path);
  const at = buf.indexOf('data', 12, 'latin1');
  return buf.subarray(at + 8);
}

const CHUNK = 3200; // 100 ms of 16 kHz 16-bit mono
let scheme = 'bearer'; // the subprotocol word sent before the token

function listen(token, audio, smart) {
  const url = 'wss://api.deepgram.com/v1/listen?model=nova-3&language=en&encoding=linear16&sample_rate=16000'
    + `&interim_results=true&smart_format=${smart}`;
  return new Promise((resolve) => {
    const ws = new WebSocket(url, [scheme, token]);
    ws.binaryType = 'arraybuffer';
    const out = { opened: false, words: [], lags: [], first: null, wordKeys: null, alternatives: 0, error: null };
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
      if (msg.type !== 'Results') return;
      const alt = msg.channel?.alternatives?.[0];
      if (!alt?.words?.length) return;
      const now = performance.now() - t0;
      if (out.first === null) out.first = now;
      // lag: how long after a word was spoken into the socket its caption arrived
      out.lags.push(now - (msg.start + msg.duration) * 1000);
      out.alternatives = Math.max(out.alternatives, msg.channel.alternatives.length);
      out.wordKeys = Object.keys(alt.words[0]);
      if (msg.is_final) out.words.push(...alt.words);
    };
    ws.onerror = () => { out.error = 'socket error'; };
    ws.onclose = (ev) => { if (!out.opened) out.error = `socket did not open (close code ${ev.code})`; resolve(out); };
  });
}

const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const fmt = (n) => (Number.isNaN(n) ? 'none' : n.toFixed(2));

console.log(`Noise level: ${level} (noise ${set.levels[level]} dB against the voice). Clips are synthetic.`);
const startAll = performance.now();
let firstValueMs = null;
const rightScores = [];
const wrongScores = [];
const allLags = [];
let expectedTotal = 0, heardRight = 0, wrongFlagged = 0, wordsTotal = 0, flagsTotal = 0;
let negRight = 0;
let keys = null, altCount = 0;

for (const clip of set.clips) {
  const audio = pcm(new URL(`clips/out/${level}/${clip.id}.wav`, root));
  let r = await listen(await mintToken(), audio, true);
  if (!r.opened && clip === set.clips[0]) {
    console.log(`Subprotocol "${scheme}" did not open the socket. Trying "token".`);
    scheme = 'token';
    r = await listen(await mintToken(), audio, true);
  }
  if (!r.opened) fail(`The socket would not open with a minted token and no Authorization header: ${r.error}. A server proxy is needed.`);
  if (!r.words.length) fail(`Clip ${clip.id}: the socket opened but no words came back.`);
  if (firstValueMs === null) firstValueMs = performance.now() - startAll;
  keys = r.wordKeys; altCount = Math.max(altCount, r.alternatives);
  allLags.push(...r.lags);

  const words = r.words.map((w) => ({ text: w.punctuated_word ?? w.word, confidence: w.confidence }));
  const flags = tag(words);
  const flagged = new Set(flags.map((f) => f.index));
  wordsTotal += words.length; flagsTotal += flags.length;
  console.log(`\nClip ${clip.id} said:  ${clip.text}`);
  console.log(`        heard: ${words.map((w) => w.text).join(' ')}`);
  console.log('        ' + words.map((w, i) => `${w.text}=${w.confidence.toFixed(2)}${flagged.has(i) ? '*' : ''}`).join(' '));

  const tokens = words.map((w) => clean(w.text));
  const want = new Set(clip.numbers);
  for (const n of clip.numbers) {
    expectedTotal++;
    if (tokens.includes(n)) heardRight++;
  }
  // every number-like word heard: right if it was really said, wrong if not
  words.forEach((w, i) => {
    if (!/\d/.test(tokens[i])) return;
    if (want.has(tokens[i])) rightScores.push(w.confidence);
    else { wrongScores.push(w.confidence); if (flagged.has(i)) wrongFlagged++; }
  });
  if (tokens.includes(clip.negation) && !tokens.includes(clip.negation === 'can' ? "can't" : 'can')) negRight++;
}

const plain = await listen(await mintToken(), pcm(new URL(`clips/out/${level}/01.wav`, root)), false);

console.log('\n--- Answers ---');
console.log(`Browser-style socket (no Authorization header) opened with subprotocol: "${scheme}", <minted token>`);
console.log(`Start to first real words: ${(firstValueMs / 1000).toFixed(1)} s`);
console.log(`Caption lag behind the audio: median ${Math.round(median(allLags))} ms, worst ${Math.round(Math.max(...allLags))} ms, over ${allLags.length} updates`);
console.log(`Fields on each word: ${keys.join(', ')}`);
console.log(`Per-word sound-alike from Deepgram: ${keys.some((k) => /alt/i.test(k)) ? 'yes' : 'no'}. Transcript alternatives per result: ${altCount}`);
console.log(`Number form with smart_format on: see the clips above. With it off, clip 01: ${plain.words.map((w) => w.word).join(' ')}`);
console.log(`Planted numbers heard right: ${heardRight} of ${expectedTotal}`);
console.log(`Number words that were right: ${rightScores.length}, mean score ${fmt(mean(rightScores))}`);
console.log(`Number words that were wrong: ${wrongScores.length}, mean score ${fmt(mean(wrongScores))}, flagged ${wrongFlagged}`);
console.log(`can / can't heard right: ${negRight} of ${set.clips.length}`);
console.log(`Words flagged: ${flagsTotal} of ${wordsTotal} (${((flagsTotal / wordsTotal) * 100).toFixed(1)}%). These clips are packed with numbers, so this is not the ordinary-talk share.`);
console.log('PASS: the socket opened without a header and words came back with scores.');
