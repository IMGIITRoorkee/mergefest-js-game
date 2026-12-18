import test from 'node:test';
import assert from 'node:assert/strict';
import { dailySeed, istDate, resultText, runOptions } from '../src/game/daily.js';

const midnight = Date.parse('2026-12-15T18:30:00Z');

test('the share text pairs the meal order with completed stopwatch times only', () => {
  const meals = [{ place: 'mess', time: 9.8 }, { place: 'mess', time: 11 }, { place: 'canteen', time: 16 }];
  assert.equal(resultText(20261216, { day: 4, score: 1230 }, meals),
    'Cross to the Mess · 16 Dec 2026\nDay 4 · 1,230 pts\n🍛🍛🍜 (Mess, Mess, Canteen)\n⏱ 0:09 0:11 0:16');
});

test('a first-day loss has no invented meals or times', () => {
  assert.equal(resultText(20270101, { day: 1, score: 0 }, []),
    'Cross to the Mess · 1 Jan 2027\nDay 1 · 0 pts\nNo completed crossings.');
});

test('the daily date changes exactly at midnight in Kolkata', () => {
  assert.equal(istDate(midnight - 1), 20261215);
  assert.equal(istDate(midnight), 20261216);
  assert.equal(istDate(Date.parse('2026-12-31T18:30:00Z')), 20270101);
});

test('the same IST day gives the same mixed seed until the next midnight', () => {
  const day = 86400000;
  assert.equal(dailySeed(20261216), 671394215);
  const run = runOptions(0, true, midnight);
  assert.deepEqual(run, { date: 20261216, seed: 671394215 });
  assert.deepEqual(runOptions(0, true, midnight + day - 1), run);
  assert.notEqual(runOptions(0, true, midnight + day).seed, run.seed);
});

test('a custom seed has no daily date, even with daily enabled', () => {
  assert.deepEqual(runOptions(42, true, midnight), { seed: 42 });
  assert.deepEqual(runOptions(42, false, midnight), { seed: 42 });
});

test('without a valid seed only daily mode supplies a fixed campus', () => {
  for (const seed of [0, -1, NaN, Infinity]) {
    assert.deepEqual(runOptions(seed, false, midnight), {});
    assert.equal(runOptions(seed, true, midnight).date, 20261216);
  }
});
