import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { availableParallelism } from 'node:os';
import { isMainThread, Worker, workerData } from 'node:worker_threads';
import { checkMargin, replayAndVerify, solveDay } from './solver.js';
import { generateDay } from '../src/game/level.js';
import { GUARD, MORNING_EVERY } from '../src/game/config.js';

const SEEDS = 100;
const DAYS = 15;

const WORKERS = Math.min(availableParallelism(), 8);

if (isMainThread) {
  test('a nominal win can still fail on an early departure, a late one or a late finish', () => {
    for (const [day, seed, route, failure, lastTick] of [
      [1, 2, 'UUUUURUUUUUULLLUURUUUUUULUUUUU', 'move 5 at tick 40, offset -2'],
      [3, 21, 'UUUU--UUUUL-LUUUUUUUU-LLUUUUUUUU', 'move 9 at tick 80, offset 2'],
      // After collecting chai, the mess closes at tick 1140.
      [1, 1, 'UUURUUUUURUUUUUULULLLUUUULUUUUU', 'move 31 at tick 1139, offset 1', 1139],
    ]) {
      const moves = Array.from(route, (dir, i) => ({
        tick: i * 10,
        dc: dir === 'L' ? -1 : dir === 'R' ? 1 : 0,
        dr: dir === 'U' ? -1 : 0,
      }));
      if (lastTick !== undefined) moves.at(-1).tick = lastTick;
      assert.ok(replayAndVerify(day, seed, moves).won);
      assert.equal(checkMargin(day, seed, moves), failure);
    }
  });

  test(`every day 1..${DAYS}, every morning, and every day with the guard forced on, survives a single early or late move across ${SEEDS} seeds`, async () => {
    await Promise.all(Array.from({ length: WORKERS }, async (_, i) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: i });
      const [code] = await once(worker, 'exit');
      assert.equal(code, 0);
    }));
  });
} else {
  for (let day = 1; day <= DAYS; day++) {
    for (let seed = workerData + 1; seed <= SEEDS; seed += WORKERS) {
      const result = solveDay(day, seed, { verifyMargin: true });
      assert.ok(result.won, `day ${day} seed ${seed}: ${result.failure ?? 'no route'}`);
      // A day that has the guard anyway was just solved with him.
      if (day >= GUARD.from && !generateDay(day, seed).lanes.some((lane) => lane.guard)) {
        const guarded = solveDay(day, seed, { verifyMargin: true, guard: true });
        assert.ok(guarded.won, `day ${day} seed ${seed} with the guard: ${guarded.failure ?? 'no route'}`);
      }
      if (day % MORNING_EVERY) continue;
      const morning = solveDay(day, seed, { verifyMargin: true, morning: true });
      assert.ok(morning.won, `morning ${day} seed ${seed}: ${morning.failure ?? 'no route'}`);
    }
  }
}
