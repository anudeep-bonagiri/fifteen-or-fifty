// The scoreboard: scores all four flag rules on the same saved captions. Writes data/results.json.
// Run: npm run scoreboard      Needs no key. The captions were saved by scripts/listen.mjs,
//      and what the second listener heard by scripts/second.mjs.
//      npm run scoreboard -- --clips      prints every caption too, with the flags of the rule the page uses.
// The plans written before each test, and what came of them, are in docs/TEST_PLAN.md.
//
// HOW A WORD IS COUNTED. The same for every rule.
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
// 5. A FALSE ALARM is an item that was heard right and carries a flag. A flag on a noisy line is charged for every
//    item in the line. The share of words marked is every caption word under a flag, risky or not, and every word
//    a flag adds to the caption because only the second listener heard it.
// 6. A misheard item is OFFERED when it is caught and what was really said is one of the choices on the card.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { firstRule } from '../lib/first-rule.ts';
import { secondRule } from '../lib/second-rule.ts';
import { doubt } from '../lib/agree.ts';
import { tag } from '../lib/risk.ts';
import { scoreClip } from '../lib/score.ts';

const root = new URL('..', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
// Each rule gets the caption's words, and the last one also what the second listener heard.
const RULES = { first: firstRule, second: secondRule, simple: tag, two: doubt };
const NAMES = { first: 'first rule ', second: 'second rule', simple: 'under 0.85 ', two: 'two listeners' };
const SETS = [
  ['first', 'clips/sentences.json', 'First 60 clips: the second rule was tuned on them'],
  ['new', 'clips/sentences-new.json', 'Next 60 clips: 0.85 was picked after seeing them'],
  ['fresh', 'clips/sentences-fresh.json', 'Fresh 60 clips: no rule had seen them'],
];

const blank = () => ({ caught: 0, inPlace: 0, besideHole: 0, byLine: 0, missed: 0, offered: 0, rightFlagged: 0, flags: 0, falseFlags: 0, flaggedWords: 0 });
const each = (of) => Object.fromEntries(Object.keys(RULES).map((r) => [r, of(r)]));
const pct = (a, b) => (b ? (100 * a) / b : 0);
// The one number the plan compares: the share of misheard words caught, less the share of right ones flagged.
const net = (t, r) => pct(t.rules[r].caught, t.misheard) - pct(t.rules[r].rightFlagged, t.right);

function board(name, file, title) {
  const heard = json(`data/heard-${name}.json`);
  const clips = json(file).clips;
  const again = json(`data/second/whisper-large-${name}.json`);
  const group = () => ({ clips: 0, words: 0, items: 0, misheard: 0, asNumber: 0, nothing: 0, right: 0, rules: each(blank) });
  const total = group();
  const levels = Object.fromEntries(Object.entries(heard.levels).map(([l, noiseDb]) => [l, { noiseDb, ...group() }]));
  const byVoice = {}; // does a rule treat one voice worse than another
  const mishearings = [];
  for (const c of heard.clips) {
    const script = clips.find((x) => x.id === c.clip);
    const echo = again.clips.find((x) => x.level === c.level && x.clip === c.clip).words;
    const got = each((r) => scoreClip(script.text, script.items, c.words, RULES[r](c.words, echo)));
    const all = [total, levels[c.level], (byVoice[script.voice] ??= group())];
    for (const t of all) { t.clips++; t.words += c.words.length; }
    got.simple.items.forEach((item, n) => {
      for (const t of all) {
        t.items++;
        if (item.right) t.right++;
        else { t.misheard++; if (item.asNumber) t.asNumber++; else if (!item.heard) t.nothing++; }
      }
      const caught = each((r) => {
        const i = got[r].items[n];
        const how = i.byLine ? 'line' : i.flagged ? 'word' : i.besideHole ? 'beside' : '';
        for (const t of all) {
          const s = t.rules[r];
          if (i.right) { if (i.flagged) s.rightFlagged++; continue; }
          if (i.offered) s.offered++;
          if (!how) { s.missed++; continue; }
          s.caught++;
          s[how === 'line' ? 'byLine' : how === 'word' ? 'inPlace' : 'besideHole']++;
        }
        return how;
      });
      if (!item.right) mishearings.push({ level: c.level, clip: c.clip, kind: item.kind, said: item.said, heard: item.heard, score: item.score, caught });
    });
    for (const r of Object.keys(RULES)) for (const t of all) {
      t.rules[r].flags += got[r].flags; t.rules[r].falseFlags += got[r].falseFlags; t.rules[r].flaggedWords += got[r].flaggedWords;
    }
  }
  const waits = again.clips.map((c) => c.ms).sort((a, b) => a - b);
  const lags = heard.clips.flatMap((c) => c.lags).sort((a, b) => a - b);
  return {
    title, when: heard.when, model: heard.model, note: heard.note, sentences: heard.sentences, total, levels, byVoice, mishearings,
    lagMs: { median: lags[Math.floor(lags.length / 2)], worst: lags[lags.length - 1], updates: lags.length },
    secondMs: { model: again.model, median: waits[waits.length >> 1], worst: waits[waits.length - 1] },
  };
}

const results = { sets: {} };
for (const [name, file, title] of SETS) {
  if (!existsSync(new URL(`data/heard-${name}.json`, root))) { console.log(`\n${title}: not run yet.`); continue; }
  const b = (results.sets[name] = board(name, file, title));
  if (process.argv.includes('--clips')) {
    const clips = json(file).clips;
    for (const c of json(`data/heard-${name}.json`).clips) {
      const flags = doubt(c.words, json(`data/second/whisper-large-${name}.json`).clips.find((x) => x.level === c.level && x.clip === c.clip).words);
      const added = (i) => flags.filter((f) => f.span === 0 && f.index === i).map((f) => `[+ ${f.options.join(' / ')}] `).join('');
      const shown = c.words.map((w, i) => added(i) + (flags.some((f) => f.span && f.index === i) ? '[' : '') + w.text + (flags.filter((f) => f.span && f.index + f.span - 1 === i).map((f) => ` = ${f.options.join(' / ')}]`)[0] ?? '')).join(' ') + added(c.words.length);
      console.log(`${c.level} ${c.clip} said:  ${clips.find((x) => x.id === c.clip).text}\n${' '.repeat(c.level.length + 4)}heard: ${shown || '(nothing)'}`);
    }
  }
  console.log(`\n== ${title} (${b.when.slice(0, 10)}, ${b.model}) ==`);
  const line = (label, t) => {
    console.log(`${label}: ${t.clips} clips, ${t.items} risky items, ${t.misheard} misheard, ${t.right} heard right`);
    for (const [r, s] of Object.entries(t.rules)) console.log(`   ${NAMES[r]}: caught ${s.caught} of ${t.misheard} (${s.inPlace} on the word, ${s.besideHole} beside a missing word, ${s.byLine} by a noisy line), offered ${s.offered}. False alarms ${s.rightFlagged} of ${t.right} (${pct(s.rightFlagged, t.right).toFixed(0)}%). ${s.flags} flags on ${pct(s.flaggedWords, t.words).toFixed(0)}% of words. Net ${net(t, r).toFixed(1)}`);
  };
  for (const [l, t] of Object.entries(b.levels)) line(`${l} ${t.noiseDb} dB`, t);
  line('total', b.total);
  for (const [v, t] of Object.entries(b.byVoice)) console.log(`voice ${v}: ${t.misheard} of ${t.items} misheard, false alarms ${t.rules.simple.rightFlagged} (under 0.85) and ${t.rules.two.rightFlagged} (two listeners) of ${t.right}`);
  for (const m of b.mishearings.filter((x) => !x.caught.two)) console.log(`missed by two listeners: ${m.level} ${m.clip} "${m.said}" printed as "${m.heard || 'nothing'}"${m.score === null ? '' : `, score ${m.score}`}`);
}
if (results.sets.fresh) {
  // Plan 3 in docs/TEST_PLAN.md, as code.
  const t = results.sets.fresh.total;
  const marked = (r) => pct(t.rules[r].flaggedWords, t.words);
  const lead = net(t, 'two') - net(t, 'simple');
  results.winner = lead >= 5 && marked('two') <= marked('simple') + 5 ? 'two' : 'simple';
  console.log(`\nOn the fresh clips: net ${net(t, 'simple').toFixed(1)} for the 0.85 rule, ${net(t, 'two').toFixed(1)} for two listeners, which mark ${marked('two').toFixed(0)}% of words against ${marked('simple').toFixed(0)}%. By the plan the page uses: ${results.winner}.`);
}
writeFileSync(new URL('data/results.json', root), `${JSON.stringify(results, null, 1)}\n`);
console.log('Wrote data/results.json.');
