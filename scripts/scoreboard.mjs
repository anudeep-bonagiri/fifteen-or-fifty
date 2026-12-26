// The scoreboard: scores all five flag rules on the same saved captions. Writes data/results.json.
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
// 7. For the count only, a number stuck to other letters is read as the number: "10AM", "10-minute" and "3D" are
//    10, 10 and 3. The rules never see this. They get the caption as it was printed.
// 8. A mark that says words were lost, or that more was said, stands on a missing spot like any other mark. It adds one
//    word to the words marked. A caption with no words at all has one spot.
// The unseen set (new people in new rooms, plan 5) and the pieces set go through the page's own code, piece by piece: replay() in
// lib/lines.ts. The rule before it is run the same way on the same answers of the second listener. The sets before that
// were sent to the second listener as whole clips, so there both rules read the whole clip at once.
// The real set (recorded people, plan 4) is counted the same way. There, three open models stand in for the second
// listener too, and an item is DOUBTFUL when all three hear the same other thing in the clip with no noise added.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { firstRule } from '../lib/first-rule.ts';
import { secondRule } from '../lib/second-rule.ts';
import { doubt, doubtMarks } from '../lib/agree.ts';
import { ask, askMarks, lost } from '../lib/ask.ts';
import { replay } from '../lib/lines.ts';
import { tag } from '../lib/risk.ts';
import { canon, scoreClip } from '../lib/score.ts';

const root = new URL('..', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
// Each rule gets a clip: the caption's words, and what the second listener heard. five is the rule in lib/ask.ts.
const RULES = {
  first: (c) => firstRule(c.words), second: (c) => secondRule(c.words), simple: (c) => tag(c.words),
  two: (c) => (c.pieces ? onPage(c, { judge: doubtMarks, lost: false }) : doubt(c.words, c.second)),
  five: (c) => (c.pieces ? onPage(c) : c.words.length ? ask(c.words, c.second) : c.drafts.length ? [lost(0)] : []),
};
const NAMES = { first: 'first rule ', second: 'second rule', simple: 'under 0.85 ', two: 'two listeners', five: 'four signals' };
// What the second listener heard in a clip: the whole of it, or one answer for each window, when the pieces were saved.
const forRules = (c, heard) => (c.pieces ? { ...c, again: heard } : { words: c.words, drafts: c.drafts, second: heard });
// The amber marks the page would show in the end, as places in the caption. late: an answer that took over 6 seconds counts
// as no answer, as on the page. lost: say so when words were shown and dropped.
function onPage(c, { judge = askMarks, lost = true, late = false } = {}) {
  let at = 0;
  const got = c.pieces.map((p) => ({ words: c.words.slice(at, (at += p.words)), lost: lost && !p.words && p.drafts > 0 }));
  let start = 0;
  return replay(got, c.again.map((a) => (late && a.ms > 6000 ? { ...a, words: null } : a)), judge).lines.flatMap((l) => {
    const flags = l.marks.filter((m) => m.ask).map((m) => ({ ...m, index: m.index + start }));
    start += l.words.length;
    return flags;
  });
}
// Other second listeners, heard on the real set only. The rule is the same one.
const OPEN = ['whisper-large-v3', 'parakeet-tdt-0.6b-v2', 'canary-1b-v2'];
for (const o of OPEN) NAMES[o] = `with ${o}`;
const SETS = [
  ['first', 'clips/sentences.json', 'First 60 clips: the second rule was tuned on them'],
  ['new', 'clips/sentences-new.json', 'Next 60 clips: 0.85 was picked after seeing them'],
  ['fresh', 'clips/sentences-fresh.json', 'Fresh 60 clips: no rule had seen them'],
  ['real', 'clips/sentences-real.json', '780 clips of recorded people in recorded rooms: the first four rules had not seen them, the fifth was made with them'],
  ['pieces', 'clips/sentences-real.json', 'the same 780 clips once more, piece by piece as the page works. The fifth rule was made with them'],
  ['unseen', 'clips/sentences-unseen.json', '900 clips of other people in other rooms: no rule had seen them'],
];
// Point 7. The number of words stays the same, so every flag still points at the word it was put on.
const forCount = (words) => words.map((w) => ({ ...w, text: w.text.replace(/^([^a-z0-9]*\d+(?::\d\d)?)(?:-?(?:am|pm|a\.m\.?|p\.m\.?|d)|-[a-z]+(?:-[a-z]+)*)([^a-z0-9]*)$/i, '$1$2') }));

// Side counts on the sets with pieces, so a reader can see where the difference comes from.
const MORE = {
  'four signals, answers after 6 seconds not used': (c) => onPage(c, { late: true }),
  'four signals, without the lost words mark': (c) => onPage(c, { lost: false }),
  'under 0.85, with the lost words mark': (c) => [...tag(c.words), ...onPage(c).filter((m) => m.kind === 'lost')],
};
const blank = () => ({ caught: 0, inPlace: 0, besideHole: 0, byLine: 0, missed: 0, offered: 0, rightFlagged: 0, flags: 0, falseFlags: 0, flaggedWords: 0 });
const pct = (a, b) => (b ? (100 * a) / b : 0);
// The one number the plan compares: the share of misheard words caught, less the share of right ones flagged.
const net = (t, r) => pct(t.rules[r].caught, t.misheard) - pct(t.rules[r].rightFlagged, t.right);

function board(name, file, title) {
  const heard = json(`data/heard-${name}.json`);
  const clips = json(file).clips;
  const listener = (model) => {
    const run = json(`data/second/${model}-${name}.json`);
    return { ...run, at: new Map(run.clips.map((c) => [`${c.level} ${c.clip}`, c.words ?? c.pieces])) };
  };
  const again = listener('whisper-large');
  const open = name === 'real' ? Object.fromEntries(OPEN.map((o) => [o, listener(o)])) : {};
  const rules = [...Object.keys(RULES), ...Object.keys(open)];
  const each = (of) => Object.fromEntries(rules.map((r) => [r, of(r)]));
  const group = () => ({ clips: 0, words: 0, items: 0, misheard: 0, asNumber: 0, nothing: 0, right: 0, rules: each(blank) });
  const total = group();
  const levels = Object.fromEntries(Object.entries(heard.levels).map(([l, noiseDb]) => [l, { noiseDb, ...group() }]));
  const byVoice = {}; // does a rule treat one voice worse than another
  // The real set only: by the set a clip is from, and by the speaker's first language. "sure" leaves out doubtful items.
  const by = ['real', 'pieces', 'unseen'].includes(name) ? { source: {}, firstLanguage: {} } : null;
  const sure = name === 'real' ? group() : null;
  const itself = (words) => forCount(words).map((w) => w.text);
  const doubtful = new Map(); // clip -> the numbers of its doubtful items
  if (sure) for (const c of clips) {
    const heardPlain = OPEN.map((o) => scoreClip(c.text, c.items, forCount(open[o].at.get(`plain ${c.id}`)), []).items);
    const same = (n) => new Set(heardPlain.map((items) => canon(itself([{ text: items[n].heard }])[0].split(' ')).map((x) => x.tok).join(' '))).size === 1;
    doubtful.set(c.id, new Set(c.items.map((_, n) => n).filter((n) => heardPlain.every((items) => !items[n].right) && same(n))));
  }
  const mishearings = [];
  const more = {}; // sets with pieces: the same count with one thing changed
  for (const c of heard.clips) {
    const script = clips.find((x) => x.id === c.clip);
    const at = `${c.level} ${c.clip}`;
    const clip = forRules(c, again.at.get(at));
    const got = each((r) => scoreClip(script.text, script.items, forCount(c.words), open[r] ? doubt(c.words, open[r].at.get(at)) : RULES[r](clip)));
    for (const [k, f] of Object.entries(MORE)) if (c.pieces) {
      const s = scoreClip(script.text, script.items, forCount(c.words), f(clip));
      const t = (more[k] ??= { caught: 0, rightFlagged: 0, offered: 0, flaggedWords: 0 });
      for (const i of s.items) { if (i.right) t.rightFlagged += i.flagged; else { t.caught += i.flagged || i.besideHole; t.offered += i.offered; } }
      t.flaggedWords += s.flaggedWords;
    }
    const whole = [total, levels[c.level], (byVoice[script.voice] ??= group())];
    if (by) {
      whole.push((by.source[script.source.split('/')[0]] ??= group()), ...(sure ? [sure] : []));
      if (script.l1) whole.push((by.firstLanguage[/English$/.test(script.l1) ? 'English' : 'another'] ??= group()));
    }
    for (const t of whole) { t.clips++; t.words += c.words.length; }
    got.simple.items.forEach((item, n) => {
      const unsure = doubtful.get(c.clip)?.has(n) ?? false;
      const all = unsure ? whole.filter((t) => t !== sure) : whole;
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
      if (!item.right) mishearings.push({ level: c.level, clip: c.clip, kind: item.kind, said: item.said, heard: item.heard, score: item.score, caught, ...(by ? { item: n } : {}), ...(sure ? { doubtful: unsure } : {}) });
    });
    for (const r of rules) for (const t of whole) {
      t.rules[r].flags += got[r].flags; t.rules[r].falseFlags += got[r].falseFlags; t.rules[r].flaggedWords += got[r].flaggedWords;
    }
  }
  const waits = again.clips.flatMap((c) => (c.pieces ? c.pieces.map((p) => p.ms) : [c.ms])).sort((a, b) => a - b);
  const lags = heard.clips.flatMap((c) => c.lags).sort((a, b) => a - b);
  return {
    title, when: heard.when, model: heard.model, note: heard.note, sentences: heard.sentences, total, levels, byVoice,
    ...(by && !sure ? { by, more } : {}), ...(sure ? { by, sure, doubtful: [...doubtful].flatMap(([id, ns]) => [...ns].map((n) => `${id} ${clips.find((c) => c.id === id).items[n].words}`)) } : {}), mishearings,
    lagMs: { median: lags[Math.floor(lags.length / 2)], worst: lags[lags.length - 1], updates: lags.length },
    secondMs: { model: again.model, median: waits[waits.length >> 1], worst: waits[waits.length - 1] },
  };
}

const results = { sets: {} };
for (const [name, file, title] of SETS) {
  if (!existsSync(new URL(`data/second/whisper-large-${name}.json`, root))) { console.log(`\n${title}: not run yet.`); continue; }
  const b = (results.sets[name] = board(name, file, title));
  if (process.argv.includes('--clips')) {
    const clips = json(file).clips;
    for (const c of json(`data/heard-${name}.json`).clips) {
      const heard = json(`data/second/whisper-large-${name}.json`).clips.find((x) => x.level === c.level && x.clip === c.clip);
      const flags = RULES.five(forRules(c, heard.words ?? heard.pieces));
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
  for (const [v, t] of Object.entries(b.byVoice)) console.log(`voice ${v}: ${t.misheard} of ${t.items} misheard, false alarms ${t.rules.simple.rightFlagged} (under 0.85), ${t.rules.two.rightFlagged} (two listeners) and ${t.rules.five.rightFlagged} (four signals) of ${t.right}`);
  if (b.by) {
    for (const [what, groups] of Object.entries(b.by)) for (const [k, t] of Object.entries(groups)) line(`${what}: ${k}`, t);
    if (b.sure) line(`without ${b.doubtful.length} doubtful items`, b.sure);
  }
  for (const [k, t] of Object.entries(b.more ?? {})) console.log(`${k}: caught ${t.caught}, false alarms ${t.rightFlagged}, offered ${t.offered}, ${pct(t.flaggedWords, b.total.words).toFixed(0)}% of words`);
  for (const m of b.mishearings.filter((x) => !x.caught.five)) console.log(`missed by the page: ${m.level} ${m.clip} "${m.said}" printed as "${m.heard || 'nothing'}"${m.score === null ? '' : `, score ${m.score}`}`);
}
if (results.sets.fresh) {
  // Plan 3 in docs/TEST_PLAN.md, as code.
  const t = results.sets.fresh.total;
  const marked = (r) => pct(t.rules[r].flaggedWords, t.words);
  const lead = net(t, 'two') - net(t, 'simple');
  results.winner = lead >= 5 && marked('two') <= marked('simple') + 5 ? 'two' : 'simple';
  console.log(`\nOn the fresh clips: net ${net(t, 'simple').toFixed(1)} for the 0.85 rule, ${net(t, 'two').toFixed(1)} for two listeners, which mark ${marked('two').toFixed(0)}% of words against ${marked('simple').toFixed(0)}%. By the plan the page uses: ${results.winner}.`);
}
if (results.sets.real) {
  // Plan 4 in docs/TEST_PLAN.md, as code.
  const t = results.sets.real.total;
  const marked = (r) => pct(t.rules[r].flaggedWords, t.words);
  const beats = (a, b) => net(t, a) - net(t, b) >= 5 && marked(a) <= marked(b) + 5;
  results.real = { holdsUp: beats('two', 'simple'), catchMore: OPEN.filter((o) => beats(o, 'two')) };
  console.log(`\nOn real voices: net ${net(t, 'simple').toFixed(1)} for the 0.85 rule, ${net(t, 'two').toFixed(1)} for two listeners. ${results.real.holdsUp ? 'It holds up' : 'It does not hold up'} by the plan. Open listeners that catch more: ${results.real.catchMore.join(', ') || 'none'}.`);
}
// Rooms where nobody speaks to the mic: in how many clips does a rule ask about something.
for (const name of ['still', 'unseen-still']) {
  if (!existsSync(new URL(`data/second/whisper-large-${name}.json`, root))) continue;
  const heard = json(`data/heard-${name}.json`).clips;
  const again = new Map(json(`data/second/whisper-large-${name}.json`).clips.map((c) => [`${c.level} ${c.clip}`, c.pieces]));
  const asks = (rule) => heard.filter((c) => rule(forRules(c, again.get(`${c.level} ${c.clip}`))).length > 0).length;
  const t = { clips: heard.length, printed: heard.filter((c) => c.words.length).length, simple: asks(RULES.simple), two: asks(RULES.two), five: asks(RULES.five) };
  (results.still ??= {})[name] = t;
  console.log(`\nNobody speaking, ${name}: ${t.clips} clips of five seconds. Words printed in ${t.printed}. Asked in ${t.simple} (under 0.85), ${t.two} (two listeners), ${t.five} (four signals).`);
}
if (results.sets.unseen) {
  // Plan 5 in docs/TEST_PLAN.md, as code.
  const t = results.sets.unseen.total;
  const { simple, two, five } = t.rules;
  const checks = {
    'catches at least as many as one line': five.caught >= simple.caught,
    'flags at least a fifth fewer right words': five.rightFlagged <= 0.8 * simple.rightFlagged,
    'marks fewer of all words': five.flaggedWords < simple.flaggedWords,
    'has the truth on a button more often': five.offered > simple.offered,
    'beats the rule before it by 5 points': net(t, 'five') - net(t, 'two') >= 5,
  };
  results.unseen = { passes: Object.values(checks).every(Boolean), checks };
  console.log(`\nOn unseen people: net ${net(t, 'simple').toFixed(1)} for the 0.85 rule, ${net(t, 'two').toFixed(1)} for two listeners, ${net(t, 'five').toFixed(1)} for four signals.`);
  for (const [k, ok] of Object.entries(checks)) console.log(`   ${ok ? 'yes' : 'NO '} ${k}`);
  console.log(results.unseen.passes ? 'It passes, so the page uses it.' : 'It does not pass, so the page keeps the rule it had.');
}
writeFileSync(new URL('data/results.json', root), `${JSON.stringify(results, null, 1)}\n`);
console.log('Wrote data/results.json.');
