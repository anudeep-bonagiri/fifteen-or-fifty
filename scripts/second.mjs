// A second listener: sends test clips to another recogniser, each clip once, and saves the words that came back.
// It is never told what nova-3 heard. Nothing is scored here: that is scripts/scoreboard.mjs.
// Run: npm run second -- nova-2 first new      (candidate, then the sets: first, new, fresh, real)
//      npm run second -- whisper-large pieces  (pieces, still, unseen, unseen-still: here it hears the pieces of a clip
//                                               the way app/useMic.ts sends them, and not the whole clip)
// Candidates: nova-2, enhanced, base, whisper-large (Deepgram) and gemini-transcribe-1 (Google).
// Needs DEEPGRAM_API_KEY or GEMINI_API_KEY in .env.local. A clip already saved is not sent again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { windowFrom } from '../lib/ask.ts';
import { PAD, Tape } from '../lib/wav.ts';

const root = new URL('..', import.meta.url);
const fail = (line) => { console.error(line); process.exit(1); };
const [name, ...sets] = process.argv.slice(2);
const FILES = { first: ['clips/sentences.json', 'clips/out'], new: ['clips/sentences-new.json', 'clips/out-new'], fresh: ['clips/sentences-fresh.json', 'clips/out-fresh'], real: ['clips/sentences-real.json', 'clips/out-real'],
  pieces: ['clips/sentences-real.json', 'clips/out-real'], still: ['clips/sentences-still.json', 'clips/out-still'],
  unseen: ['clips/sentences-unseen.json', 'clips/out-unseen'], 'unseen-still': ['clips/sentences-unseen-still.json', 'clips/out-unseen-still'] };
const PIECES = ['pieces', 'still', 'unseen', 'unseen-still'];

function secret(id) {
  if (process.env[id]) return process.env[id].trim();
  const file = new URL('.env.local', root);
  const m = existsSync(file) && new RegExp(`^${id}=(.*)$`, 'm').exec(readFileSync(file, 'utf8'));
  return (m ? m[1].trim().replace(/^["']|["']$/g, '') : '') || fail(`${id} is not set. Run \`hack secret set ${id}\`, then \`hack secret env\`.`);
}

async function deepgram(model, wav) {
  const res = await fetch(`https://api.deepgram.com/v1/listen?model=${model}&language=en&smart_format=true`, {
    method: 'POST', headers: { Authorization: `Token ${secret('DEEPGRAM_API_KEY')}`, 'Content-Type': 'audio/wav' }, body: wav,
  });
  if (!res.ok) throw new Error(`status ${res.status}`);
  const words = (await res.json()).results?.channels?.[0]?.alternatives?.[0]?.words ?? [];
  return words.map((w) => ({ text: w.punctuated_word ?? w.word, confidence: Number(w.confidence.toFixed(4)), start: Number(w.start.toFixed(3)), end: Number(w.end.toFixed(3)) }));
}

async function google(model, wav) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', headers: { 'x-goog-api-key': secret('GEMINI_API_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model, input: [{ type: 'audio', data: wav.toString('base64'), mime_type: 'audio/wav' }],
      generation_config: { transcription_config: { language_codes: ['en-US'], mode: { type: 'verbatim' } } },
    }),
  });
  if (!res.ok) throw new Error(`status ${res.status} ${(await res.text()).slice(0, 160)}`);
  const said = (await res.json()).steps?.flatMap((s) => s.content ?? []).map((c) => c.text ?? '').join(' ') ?? '';
  return said.split(/\s+/).filter(Boolean).map((text) => ({ text }));
}

const ask = { 'nova-2': (w) => deepgram('nova-2', w), enhanced: (w) => deepgram('enhanced', w), base: (w) => deepgram('base', w), 'whisper-large': (w) => deepgram('whisper-large', w), 'gemini-transcribe-1': (w) => google('gemini-transcribe-1', w) }[name];
if (!ask || !sets.length) fail('Say a candidate and at least one set.');

// One clip, piece by piece. Same windows, padding and trimming as app/useMic.ts: the piece that just ended, with the one
// before it when that is close by. A piece that nova-3 left without a word is not sent, because the page does not send it.
async function byPiece(wav, all, send) {
  const samples = wav.subarray(wav.indexOf('data', 12, 'latin1') + 8);
  const tape = new Tape(16000);
  tape.add(new Int16Array(samples.buffer.slice(samples.byteOffset, samples.byteOffset + (samples.length & ~1))));
  const kept = all.filter((p) => p.words);
  const out = [];
  for (let k = 0; k < kept.length; k++) {
    const from = windowFrom(kept, k);
    const [start, end] = [kept[from].start, kept[k].start + kept[k].seconds];
    const cut = tape.cut(start - PAD, end + PAD);
    const { words, ms } = await send(Buffer.from(cut.wav));
    out.push({ ms, from, words: words.map((w) => ({ ...w, start: Number((cut.from + w.start).toFixed(3)), end: Number((cut.from + w.end).toFixed(3)) }))
      .filter((w) => { const at = (w.start + w.end) / 2; return at >= start && at <= end; }) });
  }
  return out;
}

mkdirSync(new URL('data/second', root), { recursive: true });
for (const set of sets) {
  const [file, folder] = FILES[set] ?? fail(`No set called ${set}.`);
  const script = JSON.parse(readFileSync(new URL(file, root), 'utf8'));
  const cuts = PIECES.includes(set) ? new Map(JSON.parse(readFileSync(new URL(`data/heard-${set}.json`, root), 'utf8')).clips.map((c) => [`${c.level} ${c.clip}`, c.pieces])) : null;
  const saved = new URL(`data/second/${name}-${set}.json`, root);
  const run = existsSync(saved) ? JSON.parse(readFileSync(saved, 'utf8')) : { when: new Date().toISOString(), model: name, clips: [] };
  const order = Object.keys(script.levels).flatMap((level) => script.clips.map((c) => [level, c.id]));
  const todo = order.filter(([level, id]) => !run.clips.some((c) => c.level === level && c.clip === id));
  const save = () => {
    run.clips.sort((a, b) => order.findIndex((o) => o[0] === a.level && o[1] === a.clip) - order.findIndex((o) => o[0] === b.level && o[1] === b.clip));
    const { clips, ...head } = run;
    writeFileSync(saved, `${JSON.stringify(head).slice(0, -1)},"clips":[\n${clips.map((c) => JSON.stringify(c)).join(',\n')}\n]}\n`);
  };
  let seconds = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next = todo.shift(); next; next = todo.shift()) {
      const [level, clip] = next;
      const wav = readFileSync(new URL(`${folder}/${level}/${clip}.wav`, root));
      const send = async (sound) => {
        for (let tries = 1; ; tries++) {
          const t0 = performance.now();
          try {
            const words = await ask(sound);
            seconds += sound.length / 32000;
            return { words, ms: Math.round(performance.now() - t0) };
          } catch (e) {
            if (tries === 5) fail(`${set} ${level} ${clip}: ${e.message}`);
            await new Promise((r) => setTimeout(r, 1500 * 2 ** tries));
          }
        }
      };
      const pieces = cuts?.get(`${level} ${clip}`);
      if (pieces) {
        const got = await byPiece(wav, pieces, send);
        run.clips.push({ level, clip, ms: Math.max(0, ...got.map((p) => p.ms)), pieces: got });
      } else {
        const { words, ms } = await send(wav);
        run.clips.push({ level, clip, ms, words });
      }
      save();
    }
  }));
  const ms = run.clips.map((c) => c.ms).sort((a, b) => a - b);
  console.log(`${name}, ${set}: ${run.clips.length} clips saved, ${(seconds / 60).toFixed(1)} minutes of sound sent now, reply in ${ms[ms.length >> 1]} ms (median), ${ms[ms.length - 1]} ms (worst)`);
}
