import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { generateDay, isBlocked } from '../src/game/level.js';
import { CYCLE_TIME, HOP_TIME, HOLD_STEP, ROWS, START } from '../src/game/config.js';
import { t } from '../src/i18n/t.js';

function gameWithStand(events = []) {
  const game = createGame({ seed: 18, onEvent: (type, data) => events.push({ type, data }) });
  for (const lane of game.state.level.lanes) lane.ents = [];
  game.state.level.cycleStand = { col: START.col, row: START.row - 1 };
  game.move(0, -1);
  return game;
}

test('a cycle stand is deterministic, free on grass, absent on breakfasts, and keeps main days intact', () => {
  for (let seed = 1; seed <= 100; seed++) {
    for (let day = 1; day <= 15; day++) {
      const level = generateDay(day, seed);
      assert.deepEqual(level.cycleStand, generateDay(day, seed).cycleStand);
      if (level.cycleStand) {
        const { col, row } = level.cycleStand;
        assert.ok(row > 0 && row < ROWS - 1);
        assert.equal(level.lanes[row].type, 'grass');
        assert.equal(isBlocked(level.lanes[row], col), false);
        assert.equal(Boolean(level.lanes[row].snacks?.some((snack) => snack.col === col)), false);
      }
      assert.equal(generateDay(day, seed, true).cycleStand, undefined);
    }
  }
});

test('stepping on the stand starts a five second ride and halves hop time', () => {
  const game = gameWithStand();
  assert.equal(game.state.cycle, CYCLE_TIME);
  game.step(HOP_TIME / 2);
  assert.equal(game.state.player.hop, 1);
  assert.equal(game.state.player.row, START.row - 1);
  game.move(0, -1);
  game.step(HOP_TIME / 2);
  assert.equal(game.state.player.hop, 1);
});

test('holding repeats at half interval while riding, and blockers still stop movement', () => {
  const game = gameWithStand();
  game.step(HOP_TIME / 2);
  assert.equal(game.state.player.hop, 1);
  game.hold(0, -1);
  game.step(HOLD_STEP / 2);
  assert.equal(game.state.player.row, START.row - 2);
  assert.equal(game.state.player.hop, 0);
  game.step(HOP_TIME / 2);
  game.state.level.lanes[START.row - 3].trees = [START.col];
  game.move(0, -1);
  assert.equal(game.state.player.row, START.row - 2);
  assert.ok(game.state.cycle > 0);
});

test('buildings block the rider and puddles still slide a landed ride hop', () => {
  const blocked = gameWithStand();
  blocked.step(HOP_TIME / 2);
  blocked.state.level.lanes[START.row - 2].blocks = [{ id: 'apj', col: START.col, w: 1 }];
  blocked.move(0, -1);
  assert.equal(blocked.state.player.row, START.row - 1);
  assert.ok(blocked.state.cycle > 0);

  const puddle = gameWithStand();
  puddle.step(HOP_TIME / 2);
  puddle.state.level.lanes[START.row - 2].puddles = [START.col];
  puddle.move(0, -1);
  puddle.step(HOP_TIME / 2);
  assert.equal(puddle.state.player.row, START.row - 3);
  assert.equal(puddle.state.player.slide, true);
  assert.ok(puddle.state.cycle > 0);
});

test('a hit returns the cycle immediately and timeout announces exactly once', () => {
  const events = [];
  const game = gameWithStand(events);
  const lane = game.state.level.lanes[START.row - 1];
  Object.assign(lane, { kind: 'cycle', dir: 1, speed: 0, ents: [{ x: START.col, len: 1 }] });
  game.step(1 / 60);
  assert.equal(game.state.cycle, 0);
  assert.equal(game.state.lives, 2);
  assert.ok(events.some(({ type, data }) => type === 'toast' && data.some((m) => m.id === 'cycleReturned')));

  const timeoutEvents = [];
  const timeout = gameWithStand(timeoutEvents);
  timeout.step(CYCLE_TIME);
  timeout.step(1 / 60);
  assert.equal(timeout.state.cycle, 0);
  assert.equal(timeoutEvents.filter(({ type, data }) => type === 'toast' && data.some((m) => m.id === 'cycleReturned')).length, 1);
  assert.equal(t([{ id: 'cycleReturned' }]), 'Cycle returned');
});

test('ride hops keep building the usual rush', () => {
  const game = gameWithStand();
  game.step(HOP_TIME / 2);
  assert.equal(game.state.rush.streak, 1);
  game.move(0, -1);
  game.step(HOP_TIME / 2);
  assert.equal(game.state.rush.streak, 2);
});
