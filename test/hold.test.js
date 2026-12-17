import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { ROWS, START, HOLD_STEP, HOP_TIME } from '../src/game/config.js';

// An open board with no traffic, trees, snacks or puddles, so only the
// holding is being tested.
function openGame() {
  const game = createGame({ seed: 5 });
  for (const lane of game.state.level.lanes) {
    for (const key of ['ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[key]) lane[key] = [];
  }
  return game;
}

function run(game, seconds, dt = 1 / 60) {
  const frames = Math.round(seconds / dt);
  for (let i = 0; i < frames; i++) game.step(dt);
}

// A key press: the step it makes straight away, then the hold.
function press(game, dc, dr) {
  const result = game.move(dc, dr);
  game.hold(dc, dr);
  return result;
}

test('move says what came of it', () => {
  const game = openGame();
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [START.col], tufts: [] };
  assert.equal(game.move(0, -1), 'blocked');
  assert.equal(game.move(0, 1), 'blocked', 'the edge of the board');
  assert.equal(game.move(1, 0), 'moved');
  assert.equal(game.move(1, 0), 'queued', 'mid-hop');
  assert.deepEqual(game.state.queued, [1, 0]);
  game.state.paused = true;
  assert.equal(game.move(1, 0), 'rejected');
});

test('a move after the day is over is rejected', () => {
  const game = openGame();
  game.state.mode = 'over';
  assert.equal(game.move(0, -1), 'rejected');
});

test('a press steps at once and holding steps again every HOLD_STEP', () => {
  const game = openGame();
  assert.equal(press(game, 0, -1), 'moved');
  assert.equal(game.state.player.row, ROWS - 2);
  run(game, HOLD_STEP * 0.9);
  assert.equal(game.state.player.row, ROWS - 2, 'not yet');
  run(game, HOLD_STEP * 0.2);
  assert.equal(game.state.player.row, ROWS - 3);
  run(game, HOLD_STEP * 3);
  assert.equal(game.state.player.row, ROWS - 6);
});

test('a short press is one step, however long the game runs on', () => {
  const game = openGame();
  press(game, 0, -1);
  run(game, HOLD_STEP * 0.5);
  game.hold(null);
  run(game, 2);
  assert.equal(game.state.player.row, ROWS - 2);
});

test('holding walks as far as the same number of seconds, on any frame rate', () => {
  const rows = [1 / 30, 1 / 60, 1 / 120].map((dt) => {
    const game = openGame();
    press(game, 0, -1);
    run(game, 1.05, dt);
    return game.state.player.row;
  });
  assert.deepEqual(rows, [ROWS - 7, ROWS - 7, ROWS - 7]); // the press, then one step per 0.2 s
});

test('a press while hopping is queued, and holding adds no backlog to it', () => {
  const game = openGame();
  press(game, 0, -1);
  game.step(1 / 60);
  assert.ok(game.state.player.hop < 1);
  assert.equal(game.move(0, -1), 'queued'); // a second tap on top of the held one
  run(game, 0.5);
  assert.equal(game.state.queued, null);
  // Never more than one move waiting: nothing the hold does ever sets it.
  for (let i = 0; i < 120; i++) {
    game.step(1 / 60);
    assert.equal(game.state.queued, null);
  }
});

test('the same direction reported again does not restart the clock', () => {
  const game = openGame();
  press(game, 0, -1);
  run(game, HOLD_STEP * 0.6);
  game.hold(0, -1);
  run(game, HOLD_STEP * 0.5);
  assert.equal(game.state.player.row, ROWS - 3);
});

test('a new direction restarts the clock and does not step by itself', () => {
  const game = openGame();
  press(game, 0, -1);
  run(game, HOLD_STEP * 0.6);
  game.hold(1, 0);
  assert.equal(game.state.player.col, START.col);
  run(game, HOLD_STEP * 0.6);
  assert.equal(game.state.player.col, START.col, 'the clock started again');
  run(game, HOLD_STEP * 0.6);
  assert.equal(game.state.player.col, START.col + 1);
});

test('a step that falls due mid-hop waits for the hop, and is never queued', () => {
  const game = openGame();
  press(game, 0, -1);
  // Start a long hop for the held step to fall due in: pretend the hop is slow.
  game.state.holdT = HOLD_STEP - 1e-3;
  game.state.player.hop = 0; // mid-hop when the repeat falls due
  game.step(1 / 60);
  assert.equal(game.state.queued, null);
  assert.equal(game.state.player.row, ROWS - 2, 'still the same step, the repeat is waiting');
  assert.ok(game.state.holdT >= HOLD_STEP, 'and it stays due');
  run(game, HOP_TIME + 0.05);
  assert.equal(game.state.player.row, ROWS - 3, 'one step as soon as the hop ended');
  assert.equal(game.state.queued, null);
});

test('a repeat and the end of a hop on the same step: the queued move goes first', () => {
  const game = openGame();
  press(game, 0, -1);
  game.state.player.hop = 1 - 1e-6; // ends on the next step
  game.state.queued = [1, 0];
  game.state.holdT = HOLD_STEP; // falls due on the same step
  game.step(1 / 60);
  assert.equal(game.state.player.col, START.col + 1, 'the queued move');
  assert.equal(game.state.player.row, ROWS - 2, 'the repeat waits, busy hopping');
  assert.equal(game.state.queued, null);
});

test('a repeat and the end of a hop on the same step: with nothing queued it goes at once', () => {
  const game = openGame();
  press(game, 0, -1);
  game.state.player.hop = 1 - 1e-6;
  game.state.holdT = HOLD_STEP;
  game.step(1 / 60);
  assert.equal(game.state.player.row, ROWS - 3);
});

test('a late step keeps its lateness but never becomes a burst', () => {
  const game = openGame();
  press(game, 0, -1);
  game.state.holdT = HOLD_STEP * 3; // far behind
  game.state.player.hop = 1;
  game.step(1 / 60);
  assert.equal(game.state.player.row, ROWS - 3);
  assert.ok(game.state.holdT <= HOLD_STEP - HOP_TIME, 'not due again before the new hop could end');
  run(game, HOP_TIME - 1 / 60);
  assert.equal(game.state.player.row, ROWS - 3);
});
