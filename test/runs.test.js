import test from 'node:test';
import assert from 'node:assert/strict';
import { recordRun, PREFIX } from '../src/runs.js';
import { BEST_KEY, loadBest } from '../src/best.js';

function storage() {
  return Object.create({
    getItem(key) { return this[key]; },
    setItem(key, value) { this[key] = value; },
    removeItem(key) { delete this[key]; },
  });
}

const run = (n, score) => ({ key: PREFIX + n + ':1', score, day: 2, date: '2026-12-22' });

test('keeps five scores after reload, with newer ties first and no invented legacy run', () => {
  const store = storage();
  store.setItem(BEST_KEY, '999');
  const save = (n, score) => recordRun(() => store, run(n, score));
  [10, 40, 0, 30, 50, 20].forEach((score, i) => save(i, score));
  const tied = save(10, 30);
  assert.deepEqual(tied, [run(4, 50), run(1, 40), run(10, 30), run(3, 30), run(5, 20)]);
  assert.deepEqual(save(11, 0), tied);
  assert.equal(Object.keys(store).length, 6);
  assert.equal(loadBest(() => store), 999);
});

test('two tabs finishing during the same write preserve both scores', () => {
  const store = storage();
  const write = store.setItem;
  store.setItem = function (key, value) {
    this.setItem = write;
    recordRun(() => this, run(2, 50));
    write.call(this, key, value);
  };
  recordRun(() => store, run(1, 30));
  assert.deepEqual(recordRun(() => store, run(3, 10)), [run(2, 50), run(1, 30), run(3, 10)]);
});

test('skips damaged JSON and invalid entries without losing good scores', () => {
  const store = storage();
  const good = run(1, 20);
  recordRun(() => store, good);
  store[PREFIX + 'broken'] = '{';
  for (const [i, change] of [{ score: '90' }, { score: -1 }, { day: 0 }, { date: '2026-02-31' }].entries()) {
    store[PREFIX + 'bad' + i] = JSON.stringify({ ...good, ...change });
  }
  assert.deepEqual(recordRun(() => store, run(2, 0)), [good, run(2, 0)]);
});

test('blocked reads and failed writes keep scores in memory', () => {
  const blocked = () => { throw new Error('denied'); };
  const first = recordRun(blocked, run(1, 5));
  const store = storage();
  store.setItem = blocked;
  assert.deepEqual(recordRun(() => store, run(2, 9), first), [run(2, 9), run(1, 5)]);
});
