import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tag, marks, flagShare, toWords, spellOut, soundAlikeNumbers, SURE, type Word } from './risk.ts';
import { firstRule } from './first-rule.ts';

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

test('typed text has no scores, so a number is flagged for what it is', () => {
  assert.deepEqual(flagsOf('take fifteen milligrams at nine'), [
    ['fifteen', 'dose', ['15', '50', '14']],
    ['milligrams', 'unit', ['milligrams', 'kilograms', 'micrograms']],
    ['nine', 'number', ['9', '90', '19']],
  ]);
  const got = flagsOf('Take 50 milligrams at 9:15.');
  assert.deepEqual(got[0], ['50', 'dose', ['50', '15', '40']]);
  assert.deepEqual(got[2], ['9:15.', 'time', ['9:15', '9:50', '9:14']]);
  assert.deepEqual(flagsOf('give 2 mg now')[0], ['2', 'dose', ['2']]);
  assert.deepEqual(flagsOf('give 80mg now'), [['80mg', 'dose', ['80mg', '18mg', '8mg']]]);
  assert.deepEqual(flagsOf('come at 5 pm'), [['5', 'time', ['5']]]);
  assert.deepEqual(flagsOf('it grew 2.5 times to 1,500 people'), []);
  assert.deepEqual(flagsOf('one of the things I can do is wait for you'), []);
});

test('a number of several words is one number with its whole value', () => {
  assert.deepEqual(flagsOf('take forty five milligrams')[0], ['forty', 'dose', ['45']]);
  assert.deepEqual(flagsOf('give two point five milligrams')[0], ['two', 'dose', ['2.5']]);
  assert.deepEqual(flagsOf('give 1,500 units now'), [['1,500', 'dose', ['1,500']]]);
  assert.deepEqual(flagsOf('she is forty five'), []);
});

test('an hour and its minutes are one time, not two numbers', () => {
  assert.deepEqual(flagsOf('come at eight fifty'), [['eight', 'time', ['8:50', '8:15', '8:40']]]);
  assert.deepEqual(flagsOf('come at 09:15'), [['09:15', 'time', ['9:15', '9:50', '9:14']]]);
  assert.deepEqual(flagsOf('room two fifteen'), [['two', 'number', ['215', '250', '214']]]);
  // before a unit the second word is the dose
  assert.deepEqual(flagsOf('take one fifty milligrams')[0][2], ['50', '15', '40']);
});

// w('take', 'fifty=0.77') makes caption words with scores. A word with no "=" scored 0.99.
const w = (...list: string[]): Word[] => list.map((x) => ({ text: x.split('=')[0], confidence: Number(x.split('=')[1] ?? 0.99) }));
const amber = (...list: string[]) => tag(w(...list)).map((f) => [list.slice(f.index, f.index + f.span).map((x) => x.split('=')[0]).join(' '), f.kind]);

test('rule 1: a number, a time or a unit under 0.95 is flagged', () => {
  assert.deepEqual(amber('take', 'fifty=0.77', 'milligrams'), [['fifty', 'dose']]);
  assert.deepEqual(amber('at', 'eight', 'fifty,=0.93'), [['eight fifty,', 'time']]);
  assert.deepEqual(amber('30', 'millimeters=0.92'), [['millimeters', 'unit']]);
  assert.deepEqual(amber('to', '63=0.57', 'then'), [['63', 'number']]); // no sound-alike, still in doubt
  assert.deepEqual(tag(w('30', 'millimeters=0.92'))[0].options, ['millimeters', 'milliliters']);
});

test('rule 2: at 0.95 or more a number gets a thin line, not a flag', () => {
  const heard = w(`fifteen=${SURE}`, 'milligrams', 'at', '9:15');
  assert.deepEqual(tag(heard), []);
  assert.deepEqual(marks(heard).map((f) => [f.kind, f.ask]), [['dose', false], ['unit', false], ['time', false]]);
});

test('rule 3: a plain word is flagged where a number belongs', () => {
  assert.deepEqual(amber('in', 'Room', 'Mania=0.74', '1114'), [['Mania', 'unclear']]);
  assert.deepEqual(amber('every', 'take=0.8', 'hours'), [['take', 'unclear']]);
  assert.deepEqual(amber('at', 'about=0.8', 'nine'), []); // the number is there, one word later
  assert.deepEqual(amber('the', 'mania=0.74', 'of', 'it'), []); // same score, no number expected
});

test('rule 4: a word under 0.6 is flagged, and neighbours are one flag', () => {
  assert.deepEqual(amber('and', 'use=0.23', 'an=0.45', 'ice', 'for', 'you', 'now'), [['use an', 'unclear']]);
});

test("rule 5: can and can't are flagged under 0.7", () => {
  assert.deepEqual(amber('you', "can't=0.75", 'go'), []);
  assert.deepEqual(tag(w('you', 'can=0.65', 'go')), [{ index: 1, span: 1, kind: 'negation', options: ['can', "can't"], ask: true }]);
});

test('rule 6: a noisy line is one flag, and the line after it is left alone', () => {
  assert.deepEqual(amber('We=0.44', 'caught=0.18', 'static=0.22', 'at=0.12', 'front.', 'Take', 'fifty=0.7', 'now'), [
    ['We caught static at front.', 'line'], ['fifty', 'number'],
  ]);
  // three low words in a long line are not a noisy line
  const long = amber('a=0.5', 'b', 'c=0.5', 'd', 'e=0.5', 'f', 'g', 'h', 'i', 'j', 'k');
  assert.deepEqual(long.map((x) => x[1]), ['unclear', 'unclear', 'unclear']);
});

// Found in the run of the new clips (loud 34) and fixed after it. Caught, missed and false alarms stayed the same.
test('an unclear run stops at a full stop, so flags never overlap', () => {
  assert.deepEqual(amber('my=0.3', 'daughter.=0.4', "She's=0.3", 'been=0.2', '14.=0.5'), [['my daughter.', 'unclear'], ["She's been 14.", 'line']]);
});

test('buttons spell the digits apart', () => {
  assert.equal(spellOut('15'), '1 5');
  assert.equal(spellOut('2.5'), '2 . 5');
  assert.equal(spellOut('milligrams'), 'milligrams');
});

test('flag budget: under 10% of words on ordinary talk', () => {
  // A public-domain play from Project Gutenberg stands in for ordinary talk. It is text, so it has no scores.
  const raw = readFileSync(new URL('../data/talk/earnest.txt', import.meta.url), 'utf8');
  const body = raw.slice(raw.indexOf('*** START'), raw.indexOf('*** END'));
  const words = toWords(body);
  const share = flagShare(words);
  console.log(`flag share on ${words.length} words of the play: ${(share * 100).toFixed(2)}% (${tag(words).length} flags)`);
  assert.ok(words.length > 15000);
  assert.ok(share < 0.1);
});

test('the first rule still flags by what a word is, whatever its score', () => {
  assert.deepEqual(firstRule(w('take', 'fifteen', 'milligrams', 'at', 'eight', 'fifty', 'Room', 'Mania=0.2')).map((f) => f.index), [1, 2, 4, 5]);
  assert.deepEqual(firstRule(w('30', 'millimeters=0.5')).map((f) => f.index), [0]);
});
