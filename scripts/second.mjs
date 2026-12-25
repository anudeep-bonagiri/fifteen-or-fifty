// A second listener: sends test clips to another recogniser, each clip once, and saves the words that came back.
// It is never told what nova-3 heard. Nothing is scored here: that is scripts/scoreboard.mjs.
// Run: npm run second -- nova-2 first new      (candidate, then the sets: first, new, fresh, real)
// Candidates: nova-2, enhanced, base, whisper-large (Deepgram) and gemini-transcribe-1 (Google).
// Needs DEEPGRAM_API_KEY or GEMINI_API_KEY in .env.local. A clip already saved is not sent again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const fail = (line) => { console.error(line); process.exit(1); };
const [name, ...sets] = process.argv.slice(2);
const FILES = { first: ['clips/sentences.json', 'clips/out'], new: ['clips/sentences-new.json', 'clips/out-new'], fresh: ['clips/sentences-fresh.json', 'clips/out-fresh'], real: ['clips/sentences-real.json', 'clips/out-real'] };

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

mkdirSync(new URL('data/second', root), { recursive: true });
for (const set of sets) {
  const [file, folder] = FILES[set] ?? fail(`No set called ${set}.`);
  const script = JSON.parse(readFileSync(new URL(file, root), 'utf8'));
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
      for (let tries = 1; ; tries++) {
        const t0 = performance.now();
        try {
          const words = await ask(wav);
          run.clips.push({ level, clip, ms: Math.round(performance.now() - t0), words });
          seconds += wav.length / 32000;
          save();
          break;
        } catch (e) {
          if (tries === 5) fail(`${set} ${level} ${clip}: ${e.message}`);
          await new Promise((r) => setTimeout(r, 1500 * 2 ** tries));
        }
      }
    }
  }));
  const ms = run.clips.map((c) => c.ms).sort((a, b) => a - b);
  console.log(`${name}, ${set}: ${run.clips.length} clips saved, ${(seconds / 60).toFixed(1)} minutes of sound sent now, reply in ${ms[ms.length >> 1]} ms (median), ${ms[ms.length - 1]} ms (worst)`);
}
