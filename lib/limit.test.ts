import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLimiter } from './limit.ts';

test('a visitor gets so many starts in a window, and another visitor is not touched', () => {
  const allowed = makeLimiter(5, 1000);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((t) => allowed('a', t)), [true, true, true, true, true, false]);
  assert.equal(allowed('b', 7), true);
  assert.equal(allowed('a', 1001), true); // the first start has left the window
  assert.equal(allowed('a', 1001), false);
});
