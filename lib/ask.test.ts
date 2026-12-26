import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, askMarks, lost, pieces, sideBySide, windowFrom } from './ask.ts';
import type { Word } from './risk.ts';

// w('take 50=0.7') makes caption words with scores. A word with no "=" scored 0.99.
const w = (text: string): Word[] => (text ? text.split(' ').map((x) => ({ text: x.split('=')[0], confidence: Number(x.split('=')[1] ?? 0.99) })) : []);
const flags = (first: string, second: string) => ask(w(first), w(second)).map((f) => [w(first).slice(f.index, f.index + f.span).map((x) => x.text).join(' ') || `+${f.index}`, f.kind, f.options]);

test('the same time, age or date in two spellings is no reason to ask', () => {
  assert.deepEqual(flags('Dundee at 5AM. On Sunday', 'Dundee at 5 a.m. On Sunday'), []);
  assert.deepEqual(flags('at 02:00PM today', 'at 2 p.m. today'), []);
  assert.deepEqual(flags('alarm at 06:30 AM now', 'alarm at 6.30am now'), []);
  assert.deepEqual(flags('the nineteenth at 2PM', 'the 19th at 2pm'), []);
  assert.deepEqual(flags('a seventy year old man', 'a 70-year-old man'), []);
  assert.deepEqual(flags('ten fifteen of them', '10-15 of them'), []);
  assert.deepEqual(flags('Take fifteen milligrams at nine thirty', 'Take 15mg at 9.30'), []);
  assert.deepEqual(flags('at twelve forty and $4.50', 'at 1240 and 4.50'), []);
  assert.deepEqual(pieces(w('it is 5AM.')).map((x) => [x.tok, x.from, x.to]), [['it', 0, 0], ['is', 1, 1], ['5', 2, 2], ['am', 2, 2]]);
});

test('point 1: a number, a time, a unit or a can\'t that Whisper heard differently, however sure nova-3 was', () => {
  assert.deepEqual(flags('Your total is $38', 'Your total is $13'), [['$38', 'number', ['$38', '$13']]]);
  assert.deepEqual(flags('alarm at 5AM', 'alarm at 9 a.m.'), [['5AM', 'number', ['5AM', '9']]]);
  assert.deepEqual(flags('you can bring a bike', "you can't bring a bike"), [['can', 'negation', ['can', "can't"]]]);
  assert.deepEqual(flags('30 millimeters now', '30ml now'), [['millimeters', 'unit', ['millimeters', 'milliliters']]]);
});

test('a number both heard is left alone, also when it scored low', () => {
  assert.deepEqual(flags('room 15=0.4 is open', 'room 15 is open'), []);
});

test('point 2: another word needs both signals, no second reading of it and a score under 0.8', () => {
  assert.deepEqual(flags('her thumb=0.7 at', 'her tongue at'), [['thumb', 'unclear', ['thumb', 'tongue']]]);
  assert.deepEqual(flags('her thumb=0.85 at', 'her tongue at'), []);
  assert.deepEqual(flags('the oven=0.3 is on', 'the oven is on'), []);
});

test('point 3: something the caption does not have', () => {
  assert.deepEqual(flags('in roommates at 11:14', 'in roommates 80 at 11.14'), [['+2', 'missing', ['80']]]);
  assert.deepEqual(flags('the class is late', 'the first class is late'), []); // one plain word is not enough
  assert.deepEqual(flags('the class', 'the class is very late'), [['+2', 'gap', ['is very late']]]);
  assert.equal(ask(w('the class'), w('the class is very late'))[0].adds, 1); // it shows as one mark, not as Whisper's words
});

test('point 4: when Whisper hears nothing, every line in that sound is asked for again', () => {
  assert.deepEqual(flags('Set the alarm. It is late', ''), [['Set the alarm.', 'line', []], ['It is late', 'line', []]]);
});

test('point 5 has nothing to choose from, and an empty caption is never filled by Whisper', () => {
  assert.deepEqual([lost(2).kind, lost(2).index, lost(2).options], ['lost', 2, []]);
  assert.deepEqual(ask([], w('Thank you for watching!')), []);
});

test('a line that is mostly noise is one flag, with the second reading of it as the choice', () => {
  assert.deepEqual(flags('We=0.4 caught=0.2 static=0.2 tap=0.1 front.', 'You sat back over there'), [['We caught static tap front.', 'line', ['You sat back over there']]]);
});

test('numbers both agree on get a thin line, and nothing is marked twice', () => {
  assert.deepEqual(askMarks(w('gate 13 at 9:15'), w('gate 30 at 9.15')).map((f) => [f.index, f.ask]), [[1, true], [3, false]]);
});

test('side by side keeps every word of both readings once, in order', () => {
  const pairs = sideBySide(w('in roommates at 11:14AM'), w('in room 80 at 11.14 a.m.'));
  assert.deepEqual(pairs.flatMap((p) => (p.a ? [p.a.tok] : [])), ['in', 'roommates', 'at', '1114', 'am']);
  assert.deepEqual(pairs.flatMap((p) => (p.b ? [p.b.tok] : [])), ['in', 'room', '80', 'at', '1114', 'am']);
});

test('Whisper hears a piece with the one before it, unless that one is far away or the two are too long', () => {
  const at = (...p: [number, number][]) => p.map(([start, seconds]) => ({ start, seconds }));
  assert.equal(windowFrom(at([0, 4]), 0), 0);
  assert.equal(windowFrom(at([0, 4], [4, 3]), 1), 0);
  assert.equal(windowFrom(at([0, 4], [7, 3]), 1), 1); // three seconds of silence between them
  assert.equal(windowFrom(at([0, 9], [9, 5]), 1), 1);
  assert.equal(windowFrom(at([0, 4], [4, 4], [8, 4]), 2), 1); // never more than one back
});
