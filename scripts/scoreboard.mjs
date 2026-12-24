// The scoreboard: scores both flag rules on the same saved captions. Writes data/results.json.
// Run: npm run scoreboard      Needs no key. The captions were saved by scripts/listen.mjs.
//
// HOW A WORD IS COUNTED. The same for both rules.
// 1. Each clip has a known script. The sentences file lists its risky items: every number, clock time,
//    dose unit and can or can't in the sentence. A clock time ("eight fifteen") is one item.
// 2. The script and the caption are both put into one spelling (lib/score.ts, canon): number words become
//    digits, "8:15" and "08:15" become 8 and 15, "forty five" becomes 45, "mg" becomes milligrams.
//    So "8:15" for "eight fifteen" is formatting, not a mishearing.
// 3. The two are lined up word for word by edit distance (a number lines up with a number when there is one).
//    An item is HEARD RIGHT when the caption words in its place, joined, equal the script's.
//    Anything else is MISHEARD, a dropped word too.
// 4. A misheard item is CAUGHT when a flag covers a caption word in its place. When nothing was printed for it,
//    a flag counts only on the spot where it is missing: a word printed in the hole, or the word right before or
//    after it, and not when that word is another risky item. A flag on a whole noisy line covers every word in it.
// 5. The cost is counted the same way: how many items that were heard right carry a flag, how many flags sit only
//    on words that were heard right (false flags), and the share of all caption words under a flag. A flag on a
//    noisy line is charged for every word of the line.
//
// THE TEST PLAN. Written on 2026-12-24 before the new sentences existed, and not changed after the run.
// - The rule in lib/risk.ts was tuned only on the first 60 clips. Those numbers are practice, not proof.
// - 20 new sentences at the same three noise levels, made the same way, with voices, doses and times that the first
//   60 do not have. Each clip is sent once. Both rules are scored on the same words. The rule is not changed afterwards.
// - BETTER: on the new clips the new rule catches more of the misheard words than the first rule AND flags fewer of
//   the words heard right. Both must hold.
// - MIXED: only one of the two holds. WORSE: neither holds. Then the page says so.
// - HELD UP: better, and it also catches at least half of the misheard words while flagging at most 30% of the right ones.
// - If the new clips hold fewer than 10 misheard words, the test is too small to say, and the page says that.
//
// AFTER THE RUN. The answer was "better, but it did not hold up": 34 of 52 caught against 8, and 53 of 152 right ones
// flagged against 95, which is 35% and over the 30% line. No threshold was changed. One coding mistake was fixed: a run
// of unclear words could cross a full stop into the next line, so two flags overlapped in one clip. The fix added one
// flag on one word (109 flags, not 108) and changed nothing that was caught, missed or a false alarm.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { firstRule } from '../lib/first-rule.ts';
import { tag } from '../lib/risk.ts';
import { scoreClip } from '../lib/score.ts';

const root = new URL('..', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const RULES = { first: firstRule, now: tag };
const SETS = [['first', 'clips/sentences.json', 'The 60 clips the new rule was tuned on'], ['new', 'clips/sentences-new.json', '60 new clips, sent once']];

const blank = () => ({ caught: 0, inPlace: 0, besideHole: 0, byLine: 0, missed: 0, rightFlagged: 0, flags: 0, falseFlags: 0, flaggedWords: 0 });
const pct = (a, b) => (b ? (100 * a) / b : 0);

function board(name, file, title) {
  const heard = json(`data/heard-${name}.json`);
  const clips = json(file).clips;
  const group = () => ({ clips: 0, words: 0, items: 0, misheard: 0, asNumber: 0, nothing: 0, right: 0, rules: { first: blank(), now: blank() } });
  const total = group();
  const levels = Object.fromEntries(Object.entries(heard.levels).map(([l, noiseDb]) => [l, { noiseDb, ...group() }]));
  const byKind = {};
  const byVoice = {}; // does the new rule treat one voice worse than another
  const mishearings = [];
  const scores = { right: [], misheard: [] };
  for (const c of heard.clips) {
    const script = clips.find((x) => x.id === c.clip);
    const got = Object.fromEntries(Object.entries(RULES).map(([r, rule]) => [r, scoreClip(script.text, script.items, c.words, rule(c.words))]));
    const kindOf = (k) => (byKind[k] ??= { items: 0, misheard: 0, right: 0, rules: { first: blank(), now: blank() } });
    for (const t of [total, levels[c.level]]) { t.clips++; t.words += c.words.length; }
    const voice = (byVoice[script.voice] ??= { items: 0, misheard: 0, right: 0, rightFlagged: 0 });
    got.now.items.forEach((item, n) => {
      voice.items++;
      if (item.right) { voice.right++; if (item.flagged) voice.rightFlagged++; } else voice.misheard++;
      const all = [total, levels[c.level], kindOf(item.kind)];
      for (const t of all) {
        t.items++;
        if (item.right) t.right++;
        else { t.misheard++; if (t !== byKind[item.kind]) { if (item.asNumber) t.asNumber++; else if (!item.heard) t.nothing++; } }
      }
      const caught = {};
      for (const r of Object.keys(RULES)) {
        const i = got[r].items[n];
        caught[r] = i.byLine ? 'line' : i.flagged ? 'word' : i.besideHole ? 'beside' : '';
        for (const t of all) {
          const s = t.rules[r];
          if (i.right) { if (i.flagged) s.rightFlagged++; continue; }
          if (!caught[r]) { s.missed++; continue; }
          s.caught++;
          s[caught[r] === 'line' ? 'byLine' : caught[r] === 'word' ? 'inPlace' : 'besideHole']++;
        }
      }
      if (['number', 'dose', 'time'].includes(item.kind) && item.score !== null) scores[item.right ? 'right' : 'misheard'].push(item.score);
      if (!item.right) mishearings.push({ level: c.level, clip: c.clip, kind: item.kind, said: item.said, heard: item.heard, asNumber: item.asNumber, score: item.score, first: caught.first, now: caught.now });
    });
    for (const r of Object.keys(RULES)) for (const t of [total, levels[c.level]]) {
      t.rules[r].flags += got[r].flags; t.rules[r].falseFlags += got[r].falseFlags; t.rules[r].flaggedWords += got[r].flaggedWords;
    }
  }
  const mean = (a) => (a.length ? Number((a.reduce((x, y) => x + y, 0) / a.length).toFixed(3)) : null);
  const lags = heard.clips.flatMap((c) => c.lags).sort((a, b) => a - b);
  return {
    title, when: heard.when, model: heard.model, note: heard.note, sentences: heard.sentences, total, levels, byKind, byVoice, mishearings,
    numberScores: { right: scores.right.length, rightMean: mean(scores.right), misheard: scores.misheard.length, misheardMean: mean(scores.misheard) },
    lagMs: { median: lags[Math.floor(lags.length / 2)], worst: lags[lags.length - 1], updates: lags.length },
  };
}

// The plan above, as code.
function verdict({ misheard, right, rules: { first, now } }) {
  if (misheard < 10) return 'too small to say';
  const more = now.caught > first.caught;
  const fewer = now.rightFlagged < first.rightFlagged;
  if (more && fewer) return pct(now.caught, misheard) >= 50 && pct(now.rightFlagged, right) <= 30 ? 'better, and it held up' : 'better, but it did not hold up';
  return more || fewer ? 'mixed' : 'worse';
}

const results = {};
for (const [name, file, title] of SETS) {
  if (!existsSync(new URL(`data/heard-${name}.json`, root))) { console.log(`\n${title}: not run yet.`); continue; }
  const b = (results[name] = board(name, file, title));
  if (process.argv.includes('--clips')) {
    const clips = json(file).clips;
    for (const c of json(`data/heard-${name}.json`).clips) {
      const flags = tag(c.words);
      const shown = c.words.map((w, i) => (flags.some((f) => f.index === i) ? '[' : '') + w.text + (flags.some((f) => f.index + f.span - 1 === i) ? ']' : '')).join(' ');
      console.log(`${c.level} ${c.clip} said:  ${clips.find((x) => x.id === c.clip).text}\n${' '.repeat(c.level.length + 4)}heard: ${shown || '(nothing)'}`);
    }
  }
  console.log(`\n== ${title} (${b.when.slice(0, 10)}, ${b.model}) ==`);
  const line = (label, t) => {
    console.log(`${label}: ${t.clips ?? ''} clips, ${t.items} risky items, ${t.misheard} misheard, ${t.right} heard right`);
    for (const [r, s] of Object.entries(t.rules)) console.log(`   ${r === 'first' ? 'first rule' : 'new rule  '}: caught ${s.caught} of ${t.misheard} (${s.inPlace} on the word, ${s.besideHole} beside a missing word, ${s.byLine} by a noisy line), missed ${s.missed}. Flagged ${s.rightFlagged} of ${t.right} right ones (${pct(s.rightFlagged, t.right).toFixed(0)}%). ${s.falseFlags} of ${s.flags} flags false. ${pct(s.flaggedWords, t.words).toFixed(1)}% of words flagged`);
  };
  for (const [l, t] of Object.entries(b.levels)) line(`${l} ${t.noiseDb} dB`, t);
  line('total', b.total);
  for (const [k, t] of Object.entries(b.byKind)) console.log(`${k}: ${t.items} items, ${t.misheard} misheard, caught ${t.rules.first.caught} by the first rule and ${t.rules.now.caught} by the new one; ${t.rules.first.rightFlagged} and ${t.rules.now.rightFlagged} of ${t.right} right ones flagged`);
  for (const [v, t] of Object.entries(b.byVoice)) console.log(`voice ${v}: ${t.misheard} of ${t.items} misheard, new rule flagged ${t.rightFlagged} of ${t.right} right ones`);
  console.log(`Printed as another number: ${b.total.asNumber}. Nothing printed: ${b.total.nothing}. Printed as a plain word: ${b.total.misheard - b.total.asNumber - b.total.nothing}.`);
  console.log(`Score of numbers, times and doses: ${b.numberScores.right} heard right, mean ${b.numberScores.rightMean}; ${b.numberScores.misheard} misheard, mean ${b.numberScores.misheardMean}`);
  console.log(`Caption lag behind the audio: median ${b.lagMs.median} ms, worst ${b.lagMs.worst} ms, over ${b.lagMs.updates} updates`);
  for (const m of b.mishearings.filter((x) => !x.now)) console.log(`missed by the new rule: ${m.level} ${m.clip} "${m.said}" printed as "${m.heard || 'nothing'}"${m.score === null ? '' : `, score ${m.score}`}`);
}
if (results.new) {
  results.verdict = verdict(results.new.total);
  console.log(`\nVerdict on the new clips, by the plan written before the run: ${results.verdict}.`);
}
writeFileSync(new URL('data/results.json', root), `${JSON.stringify(results, null, 1)}\n`);
console.log('Wrote data/results.json.');
