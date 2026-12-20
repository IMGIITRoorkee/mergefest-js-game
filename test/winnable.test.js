import test from 'node:test';
import assert from 'node:assert/strict';
import { solveDay } from './solver.js';
import { MESS_COUNTER, START } from '../src/game/config.js';

const SEEDS = 100;
const DAYS = 15;

test('the solver aims for the mess doorway on day 1, seed 5', () => {
  const result = solveDay(1, 5);
  assert.equal(result.won, true);
  const end = result.moves.reduce((p, move) => ({ col: p.col + move.dc, row: p.row + move.dr }), START);
  assert.equal(end.row, 0);
  assert.ok(end.col >= MESS_COUNTER - 3 && end.col < MESS_COUNTER);
});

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
