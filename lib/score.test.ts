import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canon, scoreClip, type Item } from './score.ts';
import { firstRule } from './first-rule.ts';
import { tag, toWords, type Word } from './risk.ts';

type Clip = { id: string; voice: string; text: string; items: Item[] };
const load = (file: string): Clip[] => JSON.parse(readFileSync(new URL(`../clips/${file}`, import.meta.url), 'utf8')).clips;
const FIRST = load('sentences.json');
const SECOND = load('sentences-new.json');
const FRESH = load('sentences-fresh.json');
const sets = [FIRST, SECOND, FRESH];
const toks = (s: string) => canon(s.split(' ')).map((x) => x.tok).join(' ');
const clip = (id: string) => FIRST.find((c) => c.id === id)!;
// Typed words carry no score, and the first rule needs none.
const run = (id: string, heard: string) => scoreClip(clip(id).text, clip(id).items, toWords(heard), firstRule(toWords(heard)));
const rows = (id: string, heard: string) => run(id, heard).items.map((i) => [i.said, i.right, i.flagged]);
const mark = (index: number, span = 1, kind = 'unclear') => ({ index, span, kind });

test('one spelling for each number, time and unit', () => {
  assert.equal(toks('at eight fifteen,'), 'at 8 15');
  assert.equal(toks('at 08:15,'), 'at 8 15');
  assert.equal(toks('forty five micrograms'), '45 micrograms');
  assert.equal(toks('two point five milligrams'), '2.5 milligrams');
  assert.equal(toks('2.5 mg and 1,500 units, $18'), '2.5 milligrams and 1500 units 18');
  assert.equal(toks('50mg'), '50 milligrams');
});

test('every clip lists items that are in its sentence, and a perfect caption scores no mishearing', () => {
  for (const clips of sets) for (const c of clips) {
    const got = scoreClip(c.text, c.items, toWords(c.text), []);
    assert.ok(got.items.every((i) => i.right), c.id);
    assert.ok(c.items.some((i) => i.kind === 'time') && c.items.some((i) => i.kind === 'negation'), c.id);
  }
});

test('the real set follows its own rule: 260 clips, at most 4 from one speaker, and a perfect caption scores no mishearing', () => {
  const real = load('sentences-real.json') as (Clip & { speaker: string | null; pile: string; source: string; seconds: number })[];
  const count = (of: (c: (typeof real)[number]) => string) => real.reduce<Record<string, number>>((n, c) => ({ ...n, [of(c)]: (n[of(c)] ?? 0) + 1 }), {});
  assert.deepEqual(count((c) => c.pile), { clock: 60, measure: 55, "can't": 45, number: 65, can: 35 });
  assert.equal(new Set(real.map((c) => c.source)).size, 260);
  assert.ok(Object.values(count((c) => c.speaker ?? c.source)).every((n) => n <= 4));
  for (const c of real) {
    assert.ok(c.items.length > 0 && c.seconds >= 1.5 && c.seconds <= 12, c.id);
    assert.ok(scoreClip(c.text, c.items, toWords(c.text), []).items.every((i) => i.right), c.id);
  }
});

test('no set reuses a sentence or a clock time, and the fresh voices never read for rule A', () => {
  const times = sets.map((clips) => clips.flatMap((c) => c.items.filter((i) => i.kind === 'time').map((i) => i.words)));
  assert.equal(new Set(times.flat()).size, times.flat().length);
  assert.equal(new Set(sets.flat().map((c) => c.text)).size, 60);
  // A twin is the same voice with another accent, like Sandy (US) and Sandy (UK).
  const name = (c: Clip) => c.voice.split(' ')[0];
  const tuned = new Set(FIRST.map(name));
  assert.deepEqual(FRESH.filter((c) => tuned.has(name(c))).map((c) => c.id), []);
  // These two did read in the second set, which 0.85 was picked on. docs/TEST_PLAN.md says so.
  const second = new Set(SECOND.map(name));
  assert.deepEqual([...new Set(FRESH.map(name).filter((n) => second.has(n)))].sort(), ['Junior', 'Rocko']);
});

test('a time written as digits is not a mishearing', () => {
  assert.deepEqual(rows('05', "Give eighty units of insulin at 06:40, and she can't have sugar."), [
    ['eighty', true, true], ['units', true, false], ['six forty', true, true], ["can't", true, false],
  ]);
  assert.deepEqual(rows('01', "Take 15 milligrams at 930 and you can't skip a dose.")[2], ['nine thirty', true, false]);
});

test('eight fifty for eight fifteen is a mishearing', () => {
  assert.deepEqual(rows('02', 'Take fifty milligrams at eight fifty, and you can eat first.'), [
    ['fifty', true, true], ['milligrams', true, true], ['eight fifteen', false, true], ['can', true, false],
  ]);
});

test("a swapped can't is a mishearing", () => {
  assert.deepEqual(rows('01', 'Take fifty milligrams at 9:30, and you can skip a dose.')[3], ["can't", false, false]);
});

test('a dropped word counts as caught only when the flag sits where it is missing', () => {
  // said: You owe eighteen dollars by four fifty, and you can pay by card.
  const heard = toWords('You owe dollars by 4:50, and you can pay by card.');
  const first = (flags: ReturnType<typeof mark>[]) => scoreClip(clip('04').text, clip('04').items, heard, flags).items[0];
  assert.deepEqual([first([]).right, first([]).flagged, first([]).besideHole, first([]).heard], [false, false, false, '']);
  assert.equal(first([mark(2)]).besideHole, true); // on "dollars", right after the hole
  assert.equal(first([mark(3)]).besideHole, false); // one word further on
  // a flag on the time asks about the time, so it is no help with the missing price
  const next = scoreClip('Pay eighteen four fifty', [{ kind: 'number', words: 'eighteen' }, { kind: 'time', words: 'four fifty' }], toWords('Pay 4:50'), [mark(1, 1, 'time')]);
  assert.equal(next.items[0].besideHole, false);
});

test('a word printed in the hole counts as its place', () => {
  const got = scoreClip(clip('19').text, clip('19').items, toWords("The class is in Room Mania 1114. And you can't bring food."), [mark(5)]);
  assert.deepEqual([got.items[0].right, got.items[0].besideHole], [false, true]);
  assert.equal(got.falseFlags, 0);
});

test('a flag on a noisy line covers all of it, right words too', () => {
  const heard = toWords('You owe dollars by 4:50, and you can pay by card.');
  const got = scoreClip(clip('04').text, clip('04').items, heard, [mark(0, heard.length, 'line')]);
  assert.deepEqual(got.items.map((i) => [i.right, i.flagged || i.besideHole, i.byLine]), [[false, true, true], [true, true, true], [true, true, true]]);
  assert.equal(got.flaggedWords, heard.length);
});

test('a flag over words that were all heard right is a false flag', () => {
  const got = run('04', 'You owe $18 by 4:50, and you can pay by card.');
  assert.deepEqual([got.flags, got.falseFlags], [2, 2]);
});

// Two counting bugs found in the first scoreboard run (2026-12-24), fixed before the fresh run.
test('a price written for a time is formatting: "$4.50" for "four fifty"', () => {
  assert.deepEqual(rows('04', 'You owe $18 by $4.50. And you can pay by card.')[1], ['four fifty', true, false]);
});

test('a number in the caption lines up with the number in the script, not with a plain word', () => {
  assert.deepEqual(rows('19', "The class is in Mania 1114. And you can't bring food."), [['eighty', false, false], ['eleven fourteen', true, false], ["can't", true, false]]);
});

test('a mishearing knows whether another number took its place', () => {
  const swap = run('03', "The bus leaves at 7:13 from gate 13, and you can't bring a bike.").items[1];
  assert.deepEqual([swap.right, swap.asNumber, swap.flagged], [false, true, true]);
  const lost = run('19', "The class is in the room at 11:14, and you can't bring food.").items[0];
  assert.deepEqual([lost.right, lost.asNumber, lost.flagged], [false, false, false]);
});

test('on the first saved run the first rule scores as it did when it was the only one: 5 of 32, and 119 of 181 right ones', () => {
  const saved = JSON.parse(readFileSync(new URL('../data/heard-first.json', import.meta.url), 'utf8'));
  const count = (rule: (w: Word[]) => { index: number; span: number }[]) => {
    const t = { misheard: 0, caught: 0, right: 0, rightFlagged: 0 };
    for (const c of saved.clips) for (const i of scoreClip(clip(c.clip).text, clip(c.clip).items, c.words, rule(c.words)).items) {
      if (i.right) { t.right++; if (i.flagged) t.rightFlagged++; } else { t.misheard++; if (i.flagged || i.besideHole) t.caught++; }
    }
    return t;
  };
  assert.deepEqual(count(firstRule), { misheard: 32, caught: 5, right: 181, rightFlagged: 119 });
  const now = count(tag);
  assert.ok(now.caught > 20 && now.rightFlagged < 40, JSON.stringify(now));
});
