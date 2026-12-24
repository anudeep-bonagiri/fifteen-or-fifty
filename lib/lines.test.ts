import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { answer, around, BLANK, freeze, fromWords, hear, lastEnd, nothing, saidAgain, settle, type Heard } from './lines.ts';
import { marks, tag, toWords, type Word } from './risk.ts';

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
  h = answer(h, 1, 3, '50');
  h = hear(h, piece(4, 'but never with alcohol'));
  assert.deepEqual(shown(h), ['go to room 15 on the left', 'but never with alcohol']);
  assert.deepEqual(h.lines.map((l) => l.said), [{ 3: '50' }, {}]);
});

test('a noisy line does not swallow the next words after it was answered', () => {
  let h = stream(piece(0, 'a=0.2 b=0.2 c=0.2 d=0.2'));
  assert.equal(tag(h.lines[0].words)[0].kind, 'line');
  h = answer(h, 1, 0, 'take it with food');
  h = hear(h, piece(2, 'but=0.3 never with alcohol'));
  assert.deepEqual(shown(h), ['a b c d', 'but never with alcohol']);
  assert.equal(tag(h.lines[0].words)[0].span, 4); // the green answer still covers its own four words and no more
});

test('words that arrive while a card is open start a new line', () => {
  let h = freeze(stream(piece(0, 'room 15=0.7')), 1); // the card opens here
  h = hear(h, piece(1, 'on the second floor'));
  h = answer(h, 1, 1, '50');
  assert.deepEqual(shown(h), ['room 15', 'on the second floor']);
  assert.deepEqual(h.lines[0].said, { 1: '50' });
});

test('a line that is revised after the answer keeps its words and its answer, and only the new part is added', () => {
  let h = answer(stream(piece(0, 'it is in room 15=0.7')), 1, 4, '50');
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
  let h = answer(stream(piece(0, 'take 50=0.7 milligrams')), 1, 1, '15');
  h = answer(h, 1, 1, '50');
  assert.deepEqual(h.lines[0].said, { 1: '50' });
  h = answer(h, 1, 1, null);
  assert.deepEqual(h.lines[0].said, {});
  assert.deepEqual(tag(h.lines[0].words).map((f) => f.index), [1]); // in doubt again, not quietly dropped
});

test('starting the mic again keeps every line and answer', () => {
  let h = settle(answer(stream(piece(0, 'room 15=0.7 is')), 1, 1, '50'));
  const base = lastEnd(h);
  h = hear(h, piece(base, 'open until 9'));
  assert.deepEqual(shown(h), ['room 15 is', 'open until 9']);
  assert.deepEqual(h.lines[0].said, { 1: '50' });
});

test('a line can be marked as said again', () => {
  assert.equal(saidAgain(stream(piece(0, 'a b')), 1, true).lines[0].again, true);
});

const context = (text: string, index: number, said: Record<number, string> = {}) => {
  const h = fromWords(text.split(' ').map((t) => ({ text: t.split('=')[0], confidence: Number(t.split('=')[1] ?? 0.99) })));
  const line = { ...h.lines[0], said };
  const m = marks(line.words);
  return around(line, m, m.find((f) => f.index === index)!).join(' ').replace(BLANK, '___');
};
test('the card shows the sentence with a blank where the word is', () => {
  assert.equal(context('Take 50=0.7 milligrams at eight fifty=0.8 and you can eat', 1), 'Take ___ milligrams at ? and ...');
  assert.equal(context('Take 50=0.7 milligrams at eight fifty=0.8 and you can eat', 4), 'Take ? milligrams at ___ and you can eat');
  assert.equal(context('Take 50=0.7 milligrams at eight fifty=0.8 and you can eat', 4, { 1: '50' }), 'Take 50 milligrams at ___ and you can eat');
  assert.equal(context('The bus leaves from day=0.8 13,=0.8 and you', 5), '... bus leaves from day? ___ and you');
});

test('cutting the captions into lines changes no flag on any saved clip', () => {
  for (const f of ['first', 'new', 'fresh']) {
    const file = new URL(`../data/heard-${f}.json`, import.meta.url);
    if (!existsSync(file)) continue;
    for (const c of JSON.parse(readFileSync(file, 'utf8')).clips as { words: Word[] }[]) {
      let at = 0;
      const byLine = fromWords(c.words).lines.flatMap((l) => {
        const got = tag(l.words).map((m) => ({ ...m, index: m.index + at }));
        at += l.words.length;
        return got;
      });
      assert.deepEqual(byLine, tag(c.words));
    }
  }
});

test('typed text splits into lines too', () => {
  assert.deepEqual(shown(fromWords(toWords('Room 15. It opens at 9:15'))), ['Room 15.', 'It opens at 9:15']);
});
