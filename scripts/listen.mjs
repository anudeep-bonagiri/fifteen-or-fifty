// Sends test clips live through Deepgram, each clip once, and saves every word that came back
// with its score and its timings. Nothing is scored here, so a rule can be tried on the saved
// words again and again without hearing a clip twice. Scoring is in scripts/scoreboard.mjs.
// Run: npm run listen -- first      (clips/sentences.json      -> data/heard-first.json)
//      npm run listen -- new        (clips/sentences-new.json  -> data/heard-new.json)
//      npm run listen -- fresh      (clips/sentences-fresh.json -> data/heard-fresh.json)
//      npm run listen -- real       (clips/sentences-real.json  -> data/heard-real.json, real people in real noise)
//      npm run listen -- pieces     (the same real clips once more -> data/heard-pieces.json, with where each finished
//                                    piece of sound starts and ends, because the page works piece by piece)
//      npm run listen -- still      (clips/sentences-still.json -> data/heard-still.json, rooms with nobody speaking)
// Needs DEEPGRAM_API_KEY and the clips from `npm run clips`. A clip already in the saved file is not sent
// again, so a run cut short by the network carries on from where it stopped.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const fail = (line) => { console.error(line); process.exit(1); };
const SETS = {
  first: { file: 'clips/sentences.json', out: 'clips/out' },
  new: { file: 'clips/sentences-new.json', out: 'clips/out-new' },
  fresh: { file: 'clips/sentences-fresh.json', out: 'clips/out-fresh' },
  real: { file: 'clips/sentences-real.json', out: 'clips/out-real' }, // made by scripts/real_clips.py
  pieces: { file: 'clips/sentences-real.json', out: 'clips/out-real' },
  still: { file: 'clips/sentences-still.json', out: 'clips/out-still' }, // made by scripts/unseen_clips.py, like the next two
  unseen: { file: 'clips/sentences-unseen.json', out: 'clips/out-unseen' },
  'unseen-still': { file: 'clips/sentences-unseen-still.json', out: 'clips/out-unseen-still' },
};
const LONG = ['real', 'pieces', 'still', 'unseen', 'unseen-still'];
const name = process.argv[2] ?? '';
const which = SETS[name] ?? fail(`Say which set: ${Object.keys(SETS).join(', ')}.`);
const saved = new URL(`data/heard-${name}.json`, root);

function readKey() {
  if (process.env.DEEPGRAM_API_KEY) return process.env.DEEPGRAM_API_KEY.trim();
  const file = new URL('.env.local', root);
  if (!existsSync(file)) return '';
  const m = /^DEEPGRAM_API_KEY=(.*)$/m.exec(readFileSync(file, 'utf8'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
}
const key = readKey();
if (!key) fail('DEEPGRAM_API_KEY is not set. Run `hack secret set DEEPGRAM_API_KEY`, then `hack secret env`.');

const set = JSON.parse(readFileSync(new URL(which.file, root), 'utf8'));
const levels = Object.keys(set.levels);
const wav = (level, id) => new URL(`${which.out}/${level}/${id}.wav`, root);
for (const level of levels) for (const clip of set.clips) {
  if (!existsSync(wav(level, clip.id))) fail(`${which.out}/${level}/${clip.id}.wav is missing. Run \`npm run clips\` first.`);
}

// Asking for a token sends no sound, so it may be tried again when the network drops.
async function mintToken(tries = 4) {
  try {
    const res = await fetch('https://api.deepgram.com/v1/auth/grant', {
      method: 'POST',
      headers: { Authorization: `Token ${key}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!res.ok) fail(`Deepgram token request failed with status ${res.status}.`);
    return (await res.json()).access_token;
  } catch (e) {
    if (tries <= 1) fail(`Could not reach Deepgram: ${e.message}`);
    await new Promise((r) => setTimeout(r, 2000));
    return mintToken(tries - 1);
  }
}

function pcm(path) {
  const buf = readFileSync(path);
  return buf.subarray(buf.indexOf('data', 12, 'latin1') + 8);
}

const MODEL = 'nova-3';
const CHUNK = 3200; // 100 ms of 16 kHz 16-bit mono
const round = (n, d) => Number(n.toFixed(d));
function listen(token, audio) {
  const url = `wss://api.deepgram.com/v1/listen?model=${MODEL}&language=en&encoding=linear16&sample_rate=16000&interim_results=true&smart_format=true`;
  return new Promise((resolve) => {
    const ws = new WebSocket(url, ['bearer', token]);
    const out = { opened: false, words: [], lags: [], drafts: [], pieces: [] };
    let drafts = 0; // drafts with words in them since the last finished piece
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
      // A finished piece: when it is, how many words it kept, and how many drafts with words came before it.
      if (alt && msg.is_final) {
        const words = alt.words?.length ?? 0;
        if (words || drafts) out.pieces.push({ start: round(msg.start, 3), seconds: round(msg.duration, 3), words, drafts });
        drafts = 0;
      }
      if (!alt?.words?.length) return;
      out.lags.push(Math.round(performance.now() - t0 - (msg.start + msg.duration) * 1000));
      if (msg.is_final) {
        out.words.push(...alt.words.map((w) => ({
          text: w.punctuated_word ?? w.word, confidence: round(w.confidence, 4), start: round(w.start, 3), end: round(w.end, 3),
        })));
      } else { out.drafts.push(alt.transcript); drafts++; }
    };
    ws.onerror = () => {};
    ws.onclose = () => resolve(out);
  });
}

const note = name.endsWith('still')
  ? 'Recorded rooms (DEMAND) with nobody speaking to the mic. Each clip sent once, live, through the Deepgram listen socket.'
  : LONG.includes(name) ? `Recorded people (${name === 'unseen' ? 'EdAcc, SLURP and AMI' : 'EdAcc and SLURP'}) over recorded rooms (DEMAND). Each clip sent once, live, through the Deepgram listen socket.`
  : 'Synthetic macOS voices over synthetic noise. No real person. Each clip sent once, live, through the Deepgram listen socket.';
const before = existsSync(saved) ? JSON.parse(readFileSync(saved, 'utf8')) : null;
const when = before?.when ?? new Date().toISOString();
const clips = before?.clips ?? [];
// One clip to a line keeps the file readable and small.
const save = () => {
  const head = JSON.stringify({ when, model: MODEL, note, levels: set.levels, sentences: set.clips.length });
  writeFileSync(saved, `${head.slice(0, -1)},"clips":[\n${clips.map((c) => JSON.stringify(c)).join(',\n')}\n]}\n`);
};
console.log(`${name} set: ${set.clips.length} sentences at ${levels.length} noise levels. ${note} Model ${MODEL}.`);
const order = levels.flatMap((level) => set.clips.map((c) => `${level} ${c.id}`));
const place = (c) => order.indexOf(`${c.level} ${c.clip}`);
const todo = order.filter((o) => !clips.some((c) => `${c.level} ${c.clip}` === o));
// The long sets: eight clips play side by side, each at its own natural speed.
await Promise.all(Array.from({ length: LONG.includes(name) ? 8 : 1 }, async () => {
  for (let next = todo.shift(); next; next = todo.shift()) {
    const [level, id] = next.split(' ');
    const audio = pcm(wav(level, id));
    const r = await listen(await mintToken(), audio);
    if (!r.opened) fail(`Clip ${id} at ${level}: the socket did not open.`);
    clips.push({ level, clip: id, seconds: round(audio.length / 32000, 2), words: r.words, drafts: r.drafts, lags: r.lags, pieces: r.pieces });
    clips.sort((a, b) => place(a) - place(b));
    save();
    // Only that it was heard. What was heard is printed by the scoreboard.
    console.log(`${level} ${id}: ${r.words.length} words`);
  }
}));
console.log(`Saved ${clips.length} clips in data/heard-${name}.json, ${(clips.reduce((n, c) => n + c.seconds, 0) / 60).toFixed(1)} minutes of sound.`);
