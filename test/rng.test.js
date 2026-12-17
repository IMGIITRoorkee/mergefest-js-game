import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/engine/rng.js';

test('the same seed gives the same numbers', () => {
  const a = createRng(12345);
  const b = createRng(12345);
  const c = createRng(54321);

  const seqA = Array.from({ length: 10 }, () => a.next());
  const seqB = Array.from({ length: 10 }, () => b.next());
  const seqC = Array.from({ length: 10 }, () => c.next());

  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
});

test('int(a, b) stays within [a, b] over many draws', () => {
  const rng = createRng(99);
  const seen = new Set();
  for (let i = 0; i < 1000; i++) {
    const v = rng.int(-2, 4);
    assert.ok(Number.isInteger(v));
    assert.ok(v >= -2 && v <= 4, `out of bounds: ${v}`);
    seen.add(v);
  }
  assert.equal(seen.size, 7);
});

test('seeds 0 and negative numbers still work', () => {
  for (const seed of [0, -1, -42]) {
    const a = createRng(seed);
    const b = createRng(seed);
    const vals = Array.from({ length: 10 }, () => a.next());
    const copy = Array.from({ length: 10 }, () => b.next());

    assert.deepEqual(vals, copy);
    assert.ok(vals.every((v) => v >= 0 && v < 1));
    assert.ok(new Set(vals).size > 1, `seed ${seed} got stuck`);
  }
});
