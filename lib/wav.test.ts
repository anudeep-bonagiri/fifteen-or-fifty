import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Tape } from './wav.ts';

test('a piece is cut from the right moment, across chunks, as a WAV', () => {
  const tape = new Tape(10); // ten samples a second, to count by hand
  for (let c = 0; c < 5; c++) tape.add(Int16Array.from({ length: 10 }, (_, i) => c * 10 + i));
  const { wav, from } = tape.cut(1.5, 3.2);
  const samples = [...new Int16Array(wav.slice(44))];
  assert.equal(from, 1.5);
  assert.deepEqual([samples[0], samples[samples.length - 1], samples.length], [15, 31, 17]);
  assert.equal(new TextDecoder().decode(wav.slice(0, 4)), 'RIFF');
  assert.equal(new DataView(wav).getUint32(24, true), 10);
});

test('old sound is thrown away, and a cut never starts before what is left', () => {
  const tape = new Tape(10);
  for (let c = 0; c < 10; c++) tape.add(new Int16Array(10), 3);
  assert.ok(tape.chunks.length <= 4);
  assert.ok(tape.cut(0, 10).from >= 6);
});
