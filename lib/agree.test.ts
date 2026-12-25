import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doubt, doubtMarks, pieces, sideBySide, tidy } from './agree.ts';
import { tag, type Word } from './risk.ts';

// w('take 50=0.7') makes caption words with scores. A word with no "=" scored 0.99.
const w = (text: string): Word[] => (text ? text.split(' ').map((x) => ({ text: x.split('=')[0], confidence: Number(x.split('=')[1] ?? 0.99) })) : []);
const flags = (first: string, second: string) => doubt(w(first), w(second)).map((f) => [w(first).slice(f.index, f.index + f.span).map((x) => x.text).join(' ') || `+${f.index}`, f.kind, f.options]);

test('both readings go into one spelling before they are compared', () => {
  assert.deepEqual(flags('Take fifteen milligrams at nine thirty', 'Take 15mg at 9.30'), []);
  assert.deepEqual(flags('at twelve forty and $4.50', 'at 1240 and 4.50'), []);
  assert.deepEqual(flags('you can eat first', 'you can eat 1st'), []);
  assert.deepEqual(tidy(w('2.50 mg at 2.50')).map((x) => x.text), ['2.50', 'mg', 'at', '2:50']); // before a unit it is a dose
  assert.deepEqual(pieces(w('two point five milligrams at 9 30')).map((x) => x.tok), ['2.5', 'milligrams', 'at', '930']);
});

test('point 1: a number the second listener heard differently is in doubt, however sure the first one was', () => {
  assert.deepEqual(flags('Your total is $38', 'Your total is $13'), [['$38', 'number', ['$38', '$13']]]);
  assert.deepEqual(flags('at eight fifty and', 'at 8.15 and'), [['eight fifty', 'time', ['8:50', '8:15', '8:40']]]);
  assert.deepEqual(flags('you can bring a bike', "you can't bring a bike"), [['can', 'negation', ['can', "can't"]]]);
  assert.deepEqual(flags('30 millimeters now', '30ml now'), [['millimeters', 'unit', ['millimeters', 'milliliters']]]);
});

test('point 2: a number, a unit or a can\'t the caption does not have', () => {
  assert.deepEqual(flags('We caught stand here', "We can't stand here"), [['caught', 'unclear', ['caught', "can't"]]]);
  assert.deepEqual(flags('in roommates at 11:14', 'in roommates 80 at 11.14'), [['+2', 'missing', ['80']]]);
  assert.deepEqual(flags('the class is late', 'the first class is late'), []); // an extra plain word is no reason to ask
});

test('point 3: another word only when nobody backs it and it scored low', () => {
  assert.deepEqual(flags('her thumb=0.4 at', 'her tongue at'), [['thumb', 'unclear', ['thumb', 'tongue']]]);
  assert.deepEqual(flags('her thumb=0.7 at', 'her tongue at'), []);
  assert.deepEqual(flags('the oven=0.3 is on', 'the oven is on'), []); // a low score that both agree on
  assert.deepEqual(flags('and rest=0.2 of=0.4 life', 'and whisk over life'), [['rest of', 'unclear', ['rest of', 'whisk over']]]); // side by side: one question
});

test('a line that is mostly noise is one flag, with the second reading of it as the choice', () => {
  const first = 'We=0.4 caught=0.2 static=0.2 tap=0.1 front.';
  assert.deepEqual(flags(first, 'You sat back over there'), [['We caught static tap front.', 'line', ['You sat back over there']]]);
});

test('when the second listener hears nothing, the one-line rule stands in', () => {
  const words = w('room 15=0.7 is open');
  assert.deepEqual(doubt(words, []), tag(words));
});

test('a caption with nothing in it stays empty, whatever the second listener claims', () => {
  assert.deepEqual(doubt([], w('Thank you for watching!')), []);
});

test('numbers both agree on get a thin line, and nothing is marked twice', () => {
  const got = doubtMarks(w('gate 13 at 9:15'), w('gate 30 at 9.15'));
  assert.deepEqual(got.map((f) => [f.index, f.ask]), [[1, true], [3, false]]);
});

test('side by side keeps every word of both readings once, in order', () => {
  const a = w('in roommates at 11:14');
  const b = w('in room 80 at 11.14');
  const pairs = sideBySide(a, tidy(b));
  assert.deepEqual(pairs.flatMap((p) => (p.a ? [p.a.tok] : [])), ['in', 'roommates', 'at', '1114']);
  assert.deepEqual(pairs.flatMap((p) => (p.b ? [p.b.tok] : [])), ['in', 'room', '80', 'at', '1114']);
});
