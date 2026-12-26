import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ask } from './ask.ts';
import { answer, around, BLANK, check, freeze, fromWords, hear, keyOf, lastEnd, lose, nothing, replay, saidAgain, settle, type Heard } from './lines.ts';
import { tag, toWords, type Word } from './risk.ts';

// piece(2, 'at 15=0.7 now') is a finished piece that starts at 2 s, half a second a word. No "=" means it scored 0.99.
const piece = (start: number, text: string) => ({
  start,
  words: text.split(' ').map((t, i): Word => ({ text: t.split('=')[0], confidence: Number(t.split('=')[1] ?? 0.99), start: start + i * 0.5, end: start + i * 0.5 + 0.5 })),
});
const shown = (h: Heard) => h.lines.map((l) => l.words.map((w) => w.text).join(' '));
const stream = (...pieces: ReturnType<typeof piece>[]) => pieces.reduce(hear, nothing);

test('pieces join into one line until a full stop', () => {
  assert.deepEqual(shown(stream(piece(0, 'the bus leaves'), piece(1.5, 'from gate 13. It is late'))), ['the bus leaves from gate 13.', 'It is late']);
});

test('words heard after an answer start a new line, and the answer stays as it was', () => {
  let h = stream(piece(0, 'go to room 15=0.7 on the left'));
  h = answer(h, 1, '3', '50');
  h = hear(h, piece(4, 'but never with alcohol'));
  assert.deepEqual(shown(h), ['go to room 15 on the left', 'but never with alcohol']);
  assert.deepEqual(h.lines.map((l) => l.said), [{ 3: '50' }, {}]);
});

test('a noisy line does not swallow the next words after it was answered', () => {
  let h = stream(piece(0, 'a=0.2 b=0.2 c=0.2 d=0.2'));
  h = check(h, h.lines[0].words, null);
  assert.equal(h.lines[0].marks[0].kind, 'line');
  h = answer(h, 1, '0', 'take it with food');
  h = hear(h, piece(2, 'but=0.3 never with alcohol'));
  assert.deepEqual(shown(h), ['a b c d', 'but never with alcohol']);
  assert.equal(h.lines[0].marks[0].span, 4); // the green answer still covers its own four words and no more
});

test('words that arrive while a card is open start a new line', () => {
  let h = freeze(stream(piece(0, 'room 15=0.7')), 1); // the card opens here
  h = hear(h, piece(1, 'on the second floor'));
  h = answer(h, 1, '1', '50');
  assert.deepEqual(shown(h), ['room 15', 'on the second floor']);
  assert.deepEqual(h.lines[0].said, { 1: '50' });
});

test('a repeat gets its own line, also when the card was opened on an older one', () => {
  let h = stream(piece(0, 'a b c. He has a'));
  h = hear(freeze(h, 1), piece(4, 'You can stand'));
  assert.deepEqual(shown(h), ['a b c.', 'He has a', 'You can stand']);
});

test('a line that is revised after the answer keeps its words and its answer, and only the new part is added', () => {
  let h = answer(stream(piece(0, 'it is in room 15=0.7')), 1, '4', '50');
  // the service sends the same sound again, heard differently, with more after it
  h = hear(h, piece(0, 'it was in room 60 on the left'));
  assert.deepEqual(shown(h), ['it is in room 15', 'on the left']);
  assert.deepEqual(h.lines[0].said, { 4: '50' });
});

test('a line nobody was asked about yet can still be revised', () => {
  assert.deepEqual(shown(stream(piece(0, 'it is in room 15'), piece(1.5, 'room 50 now'))), ['it is in room 50 now']);
  assert.deepEqual(shown(stream(piece(0, 'One. Two. Three'), piece(0.5, 'Four five'))), ['One.', 'Four five']);
});

test('an answer can be changed and taken back', () => {
  let h = stream(piece(0, 'take 50=0.7 milligrams'));
  h = answer(check(h, h.lines[0].words, null), 1, '1', '15');
  h = answer(h, 1, '1', '50');
  assert.deepEqual(h.lines[0].said, { 1: '50' });
  h = answer(h, 1, '1', null);
  assert.deepEqual(h.lines[0].said, {});
  assert.deepEqual(h.lines[0].marks.filter((m) => m.ask).map(keyOf), ['1']); // in doubt again, not quietly dropped
});

test('starting the mic again keeps every line and answer', () => {
  let h = settle(answer(stream(piece(0, 'room 15=0.7 is')), 1, '1', '50'));
  const base = lastEnd(h);
  h = hear(h, piece(base, 'open until 9'));
  assert.deepEqual(shown(h), ['room 15 is', 'open until 9']);
  assert.deepEqual(h.lines[0].said, { 1: '50' });
});

test('a line can be marked as said again', () => {
  assert.equal(saidAgain(stream(piece(0, 'a b')), 1, true).lines[0].again, true);
});

const words = (text: string): Word[] => text.split(' ').map((t) => ({ text: t.split('=')[0], confidence: Number(t.split('=')[1] ?? 0.99) }));
const context = (text: string, key: string, said: Record<string, string> = {}, second: string | null = null) => {
  const line = { ...fromWords(words(text), second === null ? null : words(second)).lines[0], said };
  return around(line, line.marks.find((f) => keyOf(f) === key)!).join(' ').replace(BLANK, '___');
};
test('the card shows the sentence with a blank where the word is', () => {
  assert.equal(context('Take 50=0.7 milligrams at eight fifty=0.8 and you can eat', '1'), 'Take ___ milligrams at ? and ...');
  assert.equal(context('Take 50=0.7 milligrams at eight fifty=0.8 and you can eat', '4'), 'Take ? milligrams at ___ and you can eat');
  assert.equal(context('Take 50=0.7 milligrams at eight fifty=0.8 and you can eat', '4', { 1: '50' }), 'Take 50 milligrams at ___ and you can eat');
  assert.equal(context('The bus leaves from day=0.8 13,=0.8 and you', '5'), '... bus leaves from day? ___ and you');
});

test('the card has a blank where only the second listener heard something', () => {
  assert.equal(context('in roommates at 11:14', '+2', {}, 'in room 80 at 11.14'.replace('room', 'roommates')), 'in roommates ___ at 11:14');
});

test('words show at once, and the marks come later without moving a word', () => {
  const first = piece(0, 'Your total is $38. Thank you');
  let h = hear(nothing, first);
  assert.deepEqual([shown(h), h.lines.flatMap((l) => l.marks)], [['Your total is $38.', 'Thank you'], []]);
  h = hear(h, piece(3, 'for waiting')); // more is heard before the second listener answers
  h = check(h, first.words, words('Your total is $13 thank you'));
  assert.deepEqual(shown(h), ['Your total is $38.', 'Thank you for waiting']);
  assert.deepEqual(h.lines[0].marks.map((m) => [m.index, m.options]), [[3, ['$38', '$13']]]);
});

test('a late second answer cannot touch a line that was answered, and still marks its other words', () => {
  const [a, b] = [piece(0, 'room 15=0.7 at'), piece(1.5, 'nine thirty now')];
  let h = check(hear(nothing, a), a.words, null);
  h = hear(h, b);
  h = answer(h, 1, '1', '50'); // the card was opened before the second piece was checked
  h = check(h, b.words, words('nine thirteen now'));
  assert.deepEqual(h.lines[0].said, { 1: '50' });
  assert.deepEqual(h.lines[0].marks.filter((m) => m.ask).map(keyOf), ['1', '3']);
});

test('a second answer over the same sound replaces the marks, adds none twice, and leaves an answered line alone', () => {
  const [a, b] = [piece(0, 'the bus leaves at 5AM'), piece(2.5, 'from gate 13 today')];
  let h = check(hear(nothing, a), a.words, words('the bus leaves at 9'));
  assert.deepEqual(h.lines[0].marks.filter((m) => m.ask).map((m) => m.options), [['5AM', '9']]);
  h = hear(h, b);
  const both = [...a.words, ...b.words];
  const heard = words('the bus leaves at 5 a.m. from gate 30 today');
  const newer = check(h, both, heard); // with more sound around it, the time was the same after all
  assert.deepEqual(newer.lines[0].marks.filter((m) => m.ask).map(keyOf), ['7']);
  assert.deepEqual(check(newer, both, heard), newer);
  const asked = check(answer(h, 1, '4', '6'), both, heard);
  assert.deepEqual(asked.lines[0].marks.filter((m) => m.ask).map(keyOf), ['4', '7']);
  assert.deepEqual(asked.lines[0].said, { 4: '6' });
});

test('an answer that comes in after a newer one leaves the words of the newer one alone', () => {
  const [a, b] = [piece(0, 'gate 13 now'), piece(1.5, 'room 15 then')];
  const both = [...a.words, ...b.words];
  let h = hear(hear(nothing, a), b);
  h = check(h, b.words, words('room 15 then')); // the newer one covered b alone
  h = check(h, both, words('gate 30 now room 50 then'), a.words.length);
  assert.deepEqual(h.lines[0].marks.filter((m) => m.ask).map(keyOf), ['1']);
});

test('words that were shown and dropped leave one mark, however often in a row', () => {
  let h = lose(lose(nothing));
  assert.deepEqual(h.lines.map((l) => [l.words.length, l.marks.map((m) => m.kind)]), [[0, ['lost']]]);
  h = hear(h, piece(3, 'the bus leaves'));
  assert.deepEqual(shown(h), ['', 'the bus leaves']);
  h = lose(lose(h)); // in the middle of a line it stands in the line
  h = hear(h, piece(6, 'from gate 13'));
  assert.deepEqual(shown(h), ['', 'the bus leaves from gate 13']);
  assert.deepEqual(h.lines[1].marks.map((m) => [m.kind, m.index]), [['lost', 3]]);
  h = check(h, h.lines[1].words, words('the bus leaves from gate 13')); // the second listener cannot take it away
  assert.deepEqual(h.lines[1].marks.filter((m) => m.ask).map((m) => [m.kind, m.index]), [['lost', 3]]);
  h = answer(h, 2, '+3', 'at nine');
  assert.deepEqual(h.lines[1].said, { '+3': 'at nine' });
  assert.equal(lose(h).lines.length, 3); // an answered line is closed, so the next loss gets its own place
});

test('a recording is replayed the way the page takes it in', () => {
  const [a, b] = [piece(0, 'the bus leaves at 5AM'), piece(5, 'from gate 13')];
  const h = replay([{ words: a.words, lost: false }, { words: [], lost: true }, { words: b.words, lost: false }],
    [{ from: 0, words: words('the bus leaves at 9') }, { from: 0, words: words('the bus leaves at 5 a.m. from gate 30') }]);
  assert.deepEqual(h.lines[0].marks.filter((m) => m.ask).map((m) => [m.kind, m.index]), [['lost', 5], ['number', 7]]);
});

test('cutting the captions into lines changes no flag on any saved clip', () => {
  for (const f of ['first', 'new', 'fresh', 'real']) {
    const load = (path: string) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8')).clips as { level: string; clip: string; words: Word[] }[];
    const again = load(`second/whisper-large-${f}.json`);
    for (const c of load(`heard-${f}.json`)) {
      const second = again.find((x) => x.level === c.level && x.clip === c.clip)!.words;
      for (const [heard, want] of [[second, ask(c.words, second)], [null, tag(c.words)]] as const) {
        let at = 0;
        const byLine = fromWords(c.words, heard).lines.flatMap((l) => {
          const got = l.marks.filter((m) => m.ask).map((m) => m.index + at);
          at += l.words.length;
          return got;
        });
        assert.deepEqual(byLine, want.map((m) => m.index), `${f} ${c.level} ${c.clip}`);
      }
    }
  }
});

test('typed text splits into lines too', () => {
  assert.deepEqual(shown(fromWords(toWords('Room 15. It opens at 9:15'))), ['Room 15.', 'It opens at 9:15']);
});
