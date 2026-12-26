import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/engine/rng.js';
import { COLS, HOLD_STEP, START } from '../src/game/config.js';
import { createGame, playerPosition } from '../src/game/game.js';
import { createGhost, unsafe } from '../src/game/ghost.js';
import { advanceLanes, hitAt, isBlocked } from '../src/game/level.js';

const dt = 1 / 60;

test('the demo reaches the mess on at least 95 of 100 campuses without a hit', () => {
  const failed = [];
  for (let seed = 1; seed <= 100; seed++) {
    const game = createGame({ seed });
    // Traffic is already moving while the first prompt is on screen.
    for (let i = 0; i < 60; i++) game.step(dt);
    const { lanes } = game.state.level;
    const ghost = createGhost(lanes);
    let result;
    for (let tick = 0; tick < 40 * 60 && !result; tick++) {
      game.step(dt);
      result = ghost.step(dt);
      const p = ghost.player;
      const pos = playerPosition(p);
      assert.ok(!hitAt(lanes[Math.round(pos.row)], pos.col), `seed ${seed}, tick ${tick}`);
      assert.ok(p.col >= 0 && p.col < COLS && !isBlocked(lanes[p.row], p.col));
      assert.ok(Math.abs(p.row - p.fromRow) + Math.abs(p.col - p.fromCol) <= 1);
    }
    if (result !== 'arrived' || ghost.player.row !== 0 || ghost.player.hop !== 1) failed.push(seed);
  }
  assert.ok(failed.length <= 5, `failed seeds: ${failed}`);
});

test('the demo leaves the campus, events and next random draws unchanged on takeover', () => {
  const events = [[], []];
  const [game, control] = events.map(log => createGame({ seed: 42, onEvent: (...args) => log.push(args) }));
  const ghost = createGhost(game.state.level.lanes);
  for (let tick = 0; tick < 240; tick++) {
    game.step(dt);
    control.step(dt);
    ghost.step(dt);
  }
  assert.ok(ghost.player.row < START.row);
  assert.deepEqual(game.state, control.state);
  for (let tick = 0; tick < 300; tick++) {
    for (const run of [game, control]) {
      if (!tick) run.move(-1, 0);
      else if (!(tick % 12)) run.move(0, -1);
      run.step(dt);
    }
    assert.deepEqual(game.state, control.state);
  }
  game.restart();
  control.restart();
  assert.deepEqual(game.state, control.state);
  assert.deepEqual(events[0], events[1]);
});

test('the ghost waits on safe ground and gives up if the road never clears', () => {
  const { lanes } = createGame({ seed: 1 }).state.level;
  lanes[START.row - 1] = { ents: [{ x: 0, len: COLS }], speed: 0, dir: 1 };
  const ghost = createGhost(lanes);
  let result;
  for (let i = 0; i <= 40 * 60 && !result; i++) {
    result = ghost.step(dt);
    assert.equal(ghost.player.row, START.row);
  }
  assert.equal(result, 'timeout');
});

test('the forecast covers both wrap directions and every tick of changing dog naps', () => {
  const rng = createRng(121);
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 60; i++) {
      const lane = {
        dir, speed: 3.2, ents: [{ x: dir > 0 ? 15 : -2, len: 1, phase: 0 }],
        nap: i && { sleeping: i % 2 === 0, timer: rng.range(0, 1.6) },
      };
      const masks = Array.from({ length: 8 }, (_, w) => unsafe(lane, w));
      for (let tick = 0; tick < 8 * HOLD_STEP * 60; tick++) {
        advanceLanes([lane], dt, rng);
        const mask = masks[Math.floor(tick / (HOLD_STEP * 60))];
        for (let c = 0; c < COLS; c++) {
          if (hitAt(lane, c)) assert.ok(mask & (1 << (2 * c)));
          if (c + 1 < COLS && hitAt(lane, c + 0.5)) assert.ok(mask & (2 << (2 * c)));
        }
      }
    }
  }
});
