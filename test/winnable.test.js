import test from 'node:test';
import assert from 'node:assert/strict';
import { solveDay } from './solver.js';
import { MORNING_EVERY } from '../src/game/config.js';

const SEEDS = 100;
const DAYS = 15;

test(`every day 1..${DAYS} is winnable across ${SEEDS} seeds`, () => {
  const failures = [];
  for (let day = 1; day <= DAYS; day++) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const res = solveDay(day, seed);
      if (!res.won) failures.push(`day ${day} seed ${seed}`);
    }
  }
  assert.deepEqual(failures, [], `unwinnable days: ${failures.slice(0, 10).join(', ')}`);
});

test(`every morning up to day ${DAYS} is winnable across ${SEEDS} seeds`, () => {
  const failures = [];
  for (let day = MORNING_EVERY; day <= DAYS; day += MORNING_EVERY) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      if (!solveDay(day, seed, { morning: true }).won) failures.push(`day ${day} seed ${seed}`);
    }
  }
  assert.deepEqual(failures, [], `unwinnable mornings: ${failures.slice(0, 10).join(', ')}`);
});
