import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDay, isBlocked } from '../src/game/level.js';
import { COLS, ROWS } from '../src/game/config.js';
import { lampsAt, litSpots } from '../src/sprites/nights.js';

const LEFT = 0.2;
const RIGHT = COLS - 0.2;
const ROWS_ALL = Array.from({ length: ROWS }, (_, r) => r);

// The rule for which lamps stand, and so glow: a lamp lane has one at each
// edge, unless a tree or a landmark is on that edge tile.
test('a lamp stands at each free edge of a lamp lane, and nowhere else', () => {
  let hidden = 0;
  for (let seed = 1; seed <= 200; seed++) {
    for (const day of [1, 4, 8]) {
      for (const lane of generateDay(day, seed).lanes) {
        const want = [];
        if (lane.lamps && !isBlocked(lane, 0)) want.push(LEFT);
        if (lane.lamps && !isBlocked(lane, COLS - 1)) want.push(RIGHT);
        assert.deepEqual(lampsAt(lane), want);
        if (lane.lamps) hidden += 2 - want.length;
      }
    }
  }
  assert.ok(hidden > 100, 'the seeds should cover lamp tiles with something on them');
});

test('a tree or a landmark on the edge tile puts that lamp out', () => {
  const lane = { type: 'grass', lamps: true };
  assert.deepEqual(lampsAt(lane), [LEFT, RIGHT]);
  assert.deepEqual(lampsAt({ ...lane, trees: [0] }), [RIGHT]);
  assert.deepEqual(lampsAt({ ...lane, trees: [COLS - 1] }), [LEFT]);
  assert.deepEqual(lampsAt({ ...lane, blocks: [{ id: 'mgcl', col: 0, w: 3 }] }), [RIGHT]);
  assert.deepEqual(lampsAt({ ...lane, trees: [0], blocks: [{ id: 'gargi', col: COLS - 3, w: 3 }] }), []);
  assert.deepEqual(lampsAt({ type: 'grass', trees: [] }), []);
  assert.deepEqual(lampsAt(undefined), []);
});

// The examples from issue #112, on day 1.
test('seed 1 has no lamp by the APJ and Gargi tree, seed 10 none at MGCL', () => {
  const lampsOn = (seed, id) => lampsAt(generateDay(1, seed).lanes.find((l) => l.blocks && l.blocks.some((b) => b.id === id)));
  assert.deepEqual(lampsOn(1, 'apj'), [RIGHT]);
  assert.deepEqual(lampsOn(10, 'mgcl'), []);
  assert.deepEqual(lampsOn(7, 'apj'), []);
});

test('in a storm, the dark clears only around lamps that stand', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { lanes } = generateDay(1, seed);
    const lit = litSpots(lanes, ROWS_ALL, true);
    const unlit = litSpots(lanes, ROWS_ALL, false);
    const lampSpots = lit.length - unlit.length;
    assert.equal(lampSpots, lanes.reduce((n, lane) => n + lampsAt(lane).length, 0));
  }
});
