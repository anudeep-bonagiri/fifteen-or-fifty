import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tag, flagShare, toWords, spellOut, soundAlikeNumbers, LOW_CONFIDENCE } from './risk.ts';

const flagsOf = (text: string) => tag(toWords(text)).map((f) => [toWords(text)[f.index].text, f.kind, f.options]);

test('fifteen and fifty point at each other', () => {
  assert.equal(soundAlikeNumbers(15)[0], 50);
  assert.equal(soundAlikeNumbers(50)[0], 15);
});

test('8, 18 and 80 are one family', () => {
  assert.deepEqual(new Set(soundAlikeNumbers(8)), new Set([80, 18]));
  assert.ok(soundAlikeNumbers(18).includes(80) && soundAlikeNumbers(18).includes(8));
  assert.ok(soundAlikeNumbers(80).includes(8) && soundAlikeNumbers(80).includes(18));
});

test('the demo sentence, as words', () => {
  assert.deepEqual(flagsOf('take fifteen milligrams at nine'), [
    ['fifteen', 'dose', ['15', '50', '14']],
    ['milligrams', 'unit', ['milligrams', 'kilograms', 'micrograms']],
    ['nine', 'number', ['9', '90', '19']],
  ]);
});

test('the demo sentence, as digits', () => {
  const got = flagsOf('Take 50 milligrams at 9:15.');
  assert.deepEqual(got[0], ['50', 'dose', ['50', '15', '40']]);
  assert.deepEqual(got[2], ['9:15.', 'time', ['9:15', '9:50', '9:14']]);
});

test('a dose is flagged even when the number has no sound-alike', () => {
  assert.deepEqual(flagsOf('give 2 mg now')[0], ['2', 'dose', ['2']]);
  assert.deepEqual(flagsOf('give 80mg now'), [['80mg', 'dose', ['80mg', '18mg', '8mg']]]);
});

test('a clock hour is flagged', () => {
  assert.deepEqual(flagsOf('come at 5 pm'), [['5', 'time', ['5']]]);
  assert.deepEqual(flagsOf('come at 7:30'), [['7:30', 'time', ['7:30', '7:13', '11:30']]]);
});

test('forty five is one number and is not split', () => {
  assert.deepEqual(flagsOf('she is forty five'), []);
});

test('a two-word number before a unit is one flag with its whole value', () => {
  const words = toWords('take forty five milligrams tonight');
  const flags = tag(words);
  assert.deepEqual(flags[0], { index: 1, span: 2, kind: 'dose', options: ['45'], unsure: false });
  assert.deepEqual(flags.map((f) => f.index), [1, 3]); // the number, then the unit. "five" gets no flag of its own.
  assert.deepEqual(flagsOf('at sixty six pm'), [['sixty', 'time', ['66']]]);
});

test('a two-word number is unsure when either word scored low', () => {
  const flags = tag([{ text: 'forty', confidence: 0.99 }, { text: 'five', confidence: 0.4 }, { text: 'mg', confidence: 0.99 }]);
  assert.equal(flags[0].unsure, true);
});

test('decimals and comma numbers before a unit are flagged', () => {
  assert.deepEqual(flagsOf('give 2.5 mg now')[0], ['2.5', 'dose', ['2.5']]);
  assert.deepEqual(flagsOf('give 1,500 units now'), [['1,500', 'dose', ['1,500']]]);
  assert.deepEqual(flagsOf('give 0.5 milligrams.')[0], ['0.5', 'dose', ['0.5']]);
  assert.deepEqual(flagsOf('give 2.5mg now'), [['2.5mg', 'dose', ['2.5mg']]]);
  assert.deepEqual(flagsOf('give 2.5 milligrams')[1], ['milligrams', 'unit', ['milligrams', 'kilograms', 'micrograms']]);
});

test('a decimal or comma number away from a unit stays plain', () => {
  assert.deepEqual(flagsOf('it grew 2.5 times to 1,500 people'), []);
});

test('plain words and a lone "one" stay plain', () => {
  assert.deepEqual(flagsOf('one of the things I can do is wait for you'), []);
});

test("can and can't are flagged only at a low score", () => {
  const sure = tag([{ text: 'you', confidence: 0.99 }, { text: "can't", confidence: 0.95 }]);
  assert.deepEqual(sure, []);
  const unsure = tag([{ text: 'you', confidence: 0.99 }, { text: 'can', confidence: LOW_CONFIDENCE - 0.1 }]);
  assert.deepEqual(unsure, [{ index: 1, span: 1, kind: 'negation', options: ['can', "can't"], unsure: true }]);
});

test('a number is flagged at any score, and a low score marks it unsure', () => {
  const flags = tag([{ text: '15', confidence: 0.99 }, { text: '50', confidence: 0.4 }]);
  assert.deepEqual(flags.map((f) => f.unsure), [false, true]);
});

test('buttons spell the digits apart', () => {
  assert.equal(spellOut('15'), '1 5');
  assert.equal(spellOut('2.5'), '2 . 5');
  assert.equal(spellOut('milligrams'), 'milligrams');
});

test('flag budget: under 10% of words on ordinary talk', () => {
  // A public-domain play from Project Gutenberg stands in for ordinary talk.
  const raw = readFileSync(new URL('../data/talk/earnest.txt', import.meta.url), 'utf8');
  const body = raw.slice(raw.indexOf('*** START'), raw.indexOf('*** END'));
  const words = toWords(body);
  const share = flagShare(words);
  console.log(`flag share on ${words.length} words of the play: ${(share * 100).toFixed(2)}% (${tag(words).length} flags)`);
  assert.ok(words.length > 15000);
  assert.ok(share < 0.1);
});
