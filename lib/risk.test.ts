import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tag, marks, flagShare, toWords, spellOut, soundAlikeNumbers, UNSURE, type Word } from './risk.ts';
import { firstRule } from './first-rule.ts';
import { secondRule } from './second-rule.ts';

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

test('hundreds and thousands are one number', () => {
  assert.deepEqual(flagsOf('take five hundred milligrams')[0], ['five', 'dose', ['500']]);
  assert.deepEqual(flagsOf('a hundred milligrams')[0], ['hundred', 'dose', ['100']]);
  assert.deepEqual(flagsOf('room for two hundred and fifty people'), [['two', 'number', ['250', '215', '240']]]);
  assert.deepEqual(flagsOf('fifteen thousand five hundred units')[0], ['fifteen', 'dose', ['15500']]);
});

test('a price keeps its sign, in every choice', () => {
  assert.deepEqual(flagsOf('it costs $15 today'), [['$15', 'number', ['$15', '$50', '$14']]]);
});

test('an hour and its minutes are one time, not two numbers', () => {
  assert.deepEqual(flagsOf('come at eight fifty'), [['eight', 'time', ['8:50', '8:15', '8:40']]]);
  assert.deepEqual(flagsOf('come at 09:15'), [['09:15', 'time', ['9:15', '9:50', '9:14']]]);
  assert.deepEqual(flagsOf('room two fifteen'), [['two', 'number', ['215', '250', '214']]]);
  // with no word before it that says time or room, the caption's own words are kept
  assert.deepEqual(flagsOf('it was twelve fifteen'), [['twelve', 'number', ['twelve fifteen', 'twelve fifty', 'twelve fourteen']]]);
  // before a unit the second word is the dose
  assert.deepEqual(flagsOf('take one fifty milligrams')[0][2], ['50', '15', '40']);
});

// w('take', 'fifty=0.77') makes caption words with scores. A word with no "=" scored 0.99.
const w = (...list: string[]): Word[] => list.map((x) => ({ text: x.split('=')[0], confidence: Number(x.split('=')[1] ?? 0.99) }));
const amber = (...list: string[]) => tag(w(...list)).map((f) => [list.slice(f.index, f.index + f.span).map((x) => x.split('=')[0]).join(' '), f.kind]);

test('the rule: any word under 0.85 is flagged, and at 0.85 it is not', () => {
  assert.deepEqual(amber('take', 'fifty=0.77', 'milligrams'), [['fifty', 'dose']]);
  assert.deepEqual(amber('take', `fifty=${UNSURE}`, 'milligrams'), []);
  assert.deepEqual(amber('in', 'Room', 'Mania=0.74', '1114'), [['Mania', 'unclear']]);
  assert.deepEqual(amber('to', '63=0.57', 'then'), [['63', 'number']]); // no sound-alike, still in doubt
  assert.deepEqual(tag(w('you', "can't=0.8", 'go'))[0], { index: 1, span: 1, kind: 'negation', options: ["can't", 'can'], ask: true });
  assert.deepEqual(tag(w('30', 'millimeters=0.8'))[0].options, ['millimeters', 'milliliters']);
  assert.deepEqual(amber('one=0.5', 'of', 'them'), [['one', 'unclear']]);
});

test('a number of several words takes its lowest score', () => {
  assert.deepEqual(amber('at', 'eight', 'fifty,=0.8'), [['eight fifty,', 'time']]);
  assert.deepEqual(amber('five', 'hundred=0.4', 'milligrams'), [['five hundred', 'dose']]);
});

test('a number that scored high gets a thin line, not a flag', () => {
  const heard = w('fifteen', 'milligrams', 'at', '9:15');
  assert.deepEqual(tag(heard), []);
  assert.deepEqual(marks(heard).map((f) => [f.kind, f.ask]), [['dose', false], ['unit', false], ['time', false]]);
});

test('unclear words side by side are one flag', () => {
  assert.deepEqual(amber('and', 'use=0.23', 'an=0.75', 'ice', 'for', 'you', 'now'), [['use an', 'unclear']]);
});

test('a noisy line is one flag, and the line after it is left alone', () => {
  assert.deepEqual(amber('We=0.44', 'caught=0.18', 'static=0.22', 'at=0.12', 'front.', 'Take', 'fifty=0.7', 'now'), [
    ['We caught static at front.', 'line'], ['fifty', 'number'],
  ]);
  // three low words in a long line are not a noisy line
  const long = amber('a=0.5', 'b', 'c=0.5', 'd', 'e=0.5', 'f', 'g', 'h', 'i', 'j', 'k');
  assert.deepEqual(long.map((x) => x[1]), ['unclear', 'unclear', 'unclear']);
});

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

test('the second rule still has its own limit for each kind of word', () => {
  const second = (...list: string[]) => secondRule(w(...list)).map((f) => [list.slice(f.index, f.index + f.span).map((x) => x.split('=')[0]).join(' '), f.kind]);
  assert.deepEqual(second('at', 'eight', 'fifty,=0.93'), [['eight fifty,', 'time']]);
  assert.deepEqual(second('in', 'Room', 'Mania=0.74', '1114'), [['Mania', 'unclear']]);
  assert.deepEqual(second('the', 'mania=0.74', 'of', 'it'), []);
  assert.deepEqual(second('you', 'can=0.65', 'go'), [['can', 'negation']]);
});
