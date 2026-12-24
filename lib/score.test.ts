import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canon, scoreClip, type Item } from './score.ts';
import { toWords } from './risk.ts';

const toks = (s: string) => canon(s.split(' ')).map((x) => x.tok).join(' ');
const clip = (id: string) => {
  const set = JSON.parse(readFileSync(new URL('../clips/sentences.json', import.meta.url), 'utf8'));
  return set.clips.find((c: { id: string }) => c.id === id) as { text: string; items: Item[] };
};
const run = (id: string, heard: string) => scoreClip(clip(id).text, clip(id).items, toWords(heard)).items.map((i) => [i.said, i.right, i.flagged]);

test('one spelling for each number, time and unit', () => {
  assert.equal(toks('at eight fifteen,'), 'at 8 15');
  assert.equal(toks('at 08:15,'), 'at 8 15');
  assert.equal(toks('forty five micrograms'), '45 micrograms');
  assert.equal(toks('two point five milligrams'), '2.5 milligrams');
  assert.equal(toks('2.5 mg and 1,500 units, $18'), '2.5 milligrams and 1500 units 18');
  assert.equal(toks('50mg'), '50 milligrams');
});

test('every clip lists items that are in its sentence', () => {
  const set = JSON.parse(readFileSync(new URL('../clips/sentences.json', import.meta.url), 'utf8'));
  for (const c of set.clips) {
    const got = scoreClip(c.text, c.items, toWords(c.text));
    assert.ok(got.items.every((i) => i.right), c.id);
    assert.ok(c.items.some((i: Item) => i.kind === 'time') && c.items.some((i: Item) => i.kind === 'negation'), c.id);
  }
});

test('a time written as digits is not a mishearing', () => {
  assert.deepEqual(run('05', "Give eighty units of insulin at 06:40, and she can't have sugar."), [
    ['eighty', true, true], ['units', true, false], ['six forty', true, true], ["can't", true, false],
  ]);
  assert.deepEqual(run('01', "Take 15 milligrams at 930 and you can't skip a dose.")[2], ['nine thirty', true, false]);
});

test('the recorded mishearing: eight fifty for eight fifteen, flagged', () => {
  assert.deepEqual(run('02', 'Take fifty milligrams at eight fifty, and you can eat first.'), [
    ['fifty', true, true], ['milligrams', true, true], ['eight fifteen', false, true], ['can', true, false],
  ]);
});

test("a swapped can't is a mishearing, and with no score it is not flagged", () => {
  const got = run('01', 'Take fifty milligrams at 9:30, and you can skip a dose.');
  assert.deepEqual(got[0], ['fifteen', false, true]);
  assert.deepEqual(got[3], ["can't", false, false]);
});

test('a dropped word is a mishearing with nothing to flag', () => {
  const got = scoreClip(clip('04').text, clip('04').items, toWords('You owe dollars by 4:50, and you can pay by card.'));
  assert.deepEqual([got.items[0].right, got.items[0].flagged, got.items[0].heard], [false, false, '']);
});

test('a flag on a word that is no item is counted apart', () => {
  const got = scoreClip(clip('04').text, clip('04').items, toWords('You owe $18 by 4:50, and you can pay 15 by card.'));
  assert.equal(got.otherFlags, 1);
  assert.equal(got.flags, 3);
});

// Two counting bugs found in the first scoreboard run (2026-12-24), fixed before the fresh run.
test('a price written for a time is formatting: "$4.50" for "four fifty"', () => {
  assert.deepEqual(run('04', 'You owe $18 by $4.50. And you can pay by card.')[1], ['four fifty', true, false]);
});

test('a number in the caption lines up with the number in the script, not with a plain word', () => {
  const got = run('19', "The class is in Mania 1114. And you can't bring food.");
  assert.deepEqual(got, [['eighty', false, false], ['eleven fourteen', true, false], ["can't", true, false]]);
});

test('a mishearing knows whether another number took its place', () => {
  const swap = scoreClip(clip('03').text, clip('03').items, toWords("The bus leaves at 7:13 from gate 13, and you can't bring a bike.")).items[1];
  assert.deepEqual([swap.right, swap.asNumber, swap.flagged], [false, true, true]);
  const lost = scoreClip(clip('19').text, clip('19').items, toWords("The class is in the room at 11:14, and you can't bring food.")).items[0];
  assert.deepEqual([lost.right, lost.asNumber, lost.flagged], [false, false, false]);
});
