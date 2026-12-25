import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { ROWS, START, HOLD_STEP, HOP_TIME, HURT_TIME, SAFE_TIME, WIN_PAUSE, COUNTDOWN } from '../src/game/config.js';

// An open board with no traffic, trees, snacks or puddles, so only the
// holding is being tested.
function openGame() {
  const game = createGame({ seed: 5 });
  for (const lane of game.state.level.lanes) {
    for (const key of ['fielders', 'ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[key]) lane[key] = [];
    lane.match = null;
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

// ---- Stopping, the lock, and walking into things ----

function listen() {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => events.push({ type, data }) });
  for (const lane of game.state.level.lanes) {
    for (const key of ['fielders', 'ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[key]) lane[key] = [];
    lane.match = null;
  }
  const count = (type) => events.filter((e) => e.type === type).length;
  return { game, events, count };
}

// A standing monkey one step in front of the student.
function monkeyAhead(game) {
  game.state.level.lanes[ROWS - 2] = {
    type: 'path',
    kind: 'monkey',
    dir: 1,
    speed: 0,
    ents: [{ x: START.col, len: 1, phase: 0, look: 0 }],
    tufts: [],
  };
}

// The student hit and flat on the ground, with the up key still held down.
function hitWhileHolding() {
  const ctx = listen();
  monkeyAhead(ctx.game);
  press(ctx.game, 0, -1);
  run(ctx.game, 0.1);
  assert.ok(ctx.game.state.hurt > 0, 'got hit');
  return ctx;
}

test('being hit stops the walking, and the key must be let go first', () => {
  const { game } = hitWhileHolding();
  const { state } = game;
  assert.equal(state.held, null);
  assert.equal(state.holdLock, true);
  run(game, HURT_TIME + 0.1);
  assert.ok(state.hurt <= 0);
  assert.deepEqual([state.player.col, state.player.row], [START.col, START.row], 'back at the start');
  game.hold(0, -1); // the game is told again that the key is down
  run(game, SAFE_TIME + 1);
  assert.deepEqual([state.player.col, state.player.row], [START.col, START.row], 'and it stays there');
  game.hold(null);
  assert.equal(state.holdLock, false);
  state.level.lanes[ROWS - 2] = { type: 'grass', trees: [], tufts: [] }; // the monkey has gone home
  assert.equal(press(game, 0, -1), 'moved');
  run(game, HOLD_STEP * 2.1);
  assert.equal(state.player.row, ROWS - 4, 'a fresh press walks again');
});

test('a key pressed while lying flat starts nothing', () => {
  const { game } = hitWhileHolding();
  game.hold(null);
  assert.equal(press(game, 0, -1), 'rejected');
  assert.equal(game.state.held, null);
  run(game, HURT_TIME + SAFE_TIME + 1);
  assert.equal(game.state.player.row, ROWS - 1);
});

test('another key pressed during the lock steps once but does not start walking', () => {
  const { game } = hitWhileHolding();
  run(game, HURT_TIME + 0.1);
  assert.equal(press(game, 1, 0), 'moved'); // the press itself still counts
  assert.equal(game.state.held, null);
  assert.equal(game.state.holdLock, true, 'one key was not enough to clear the lock');
  run(game, 2);
  assert.equal(game.state.player.col, START.col + 1);
});

test('letting go of the newest key during the lock does not bring the older one back', () => {
  const { game } = hitWhileHolding();
  run(game, HURT_TIME + 0.1);
  game.hold(1, 0); // newest key down: ignored
  game.hold(0, -1); // let go of it, back to the older key: ignored too
  run(game, 2);
  assert.deepEqual([game.state.player.col, game.state.player.row], [START.col, START.row]);
  game.hold(null);
  assert.equal(game.state.holdLock, false);
});

test('the last life lost ends the walking too', () => {
  const { game } = listen();
  game.state.lives = 1;
  monkeyAhead(game);
  press(game, 0, -1);
  run(game, 0.1);
  assert.equal(game.state.mode, 'over');
  assert.equal(game.state.held, null);
  assert.equal(game.state.holdLock, true);
  game.hold(0, -1);
  assert.equal(game.state.held, null, 'nothing starts on a finished game');
});

test('a restart keeps the lock while the key is still down, and is clear otherwise', () => {
  const { game } = listen();
  game.state.lives = 1;
  monkeyAhead(game);
  press(game, 0, -1);
  run(game, 0.1);
  game.restart();
  for (const lane of game.state.level.lanes) Object.assign(lane, { match: null, fielders: [], trees: [], blocks: [], ents: [], snacks: [], puddles: [] });
  game.hold(0, -1);
  assert.equal(game.state.held, null, 'the key from the last run does not walk the new one');
  game.hold(null);
  assert.equal(press(game, 0, -1), 'moved');
  assert.deepEqual(game.state.held, [0, -1]);

  const clean = listen().game; // nothing held at all
  clean.restart();
  assert.equal(clean.state.holdLock, false);
});

test('reaching the mess stops the walking, and the next day starts standing still', () => {
  const { game } = listen();
  const p = game.state.player;
  Object.assign(p, { row: 2, fromRow: 2 });
  press(game, 0, -1);
  run(game, HOLD_STEP * 1.2);
  assert.equal(game.state.mode, 'won');
  assert.equal(game.state.held, null);
  assert.equal(game.state.holdLock, true);
  game.hold(0, -1); // the key is still down through dinner
  run(game, WIN_PAUSE + 1);
  assert.equal(game.state.day, 2);
  assert.deepEqual([game.state.player.col, game.state.player.row], [START.col, START.row]);
  assert.equal(game.state.held, null);
  game.hold(null);
  for (const lane of game.state.level.lanes) Object.assign(lane, { trees: [], blocks: [], ents: [], snacks: [], puddles: [] });
  press(game, 0, -1);
  run(game, HOLD_STEP * 1.2);
  assert.equal(game.state.player.row, ROWS - 3, 'a new press walks on day 2');
});

test('pausing stops the walking, and resuming does not start it again', () => {
  const { game } = listen();
  press(game, 0, -1);
  game.pause();
  assert.equal(game.state.held, null);
  assert.equal(game.state.holdLock, true);
  game.resume();
  run(game, COUNTDOWN); // the countdown before the run carries on
  game.hold(0, -1); // the key is still down
  run(game, 2);
  assert.equal(game.state.player.row, ROWS - 2);
  game.hold(null);
  press(game, 0, -1);
  run(game, HOLD_STEP * 1.2);
  assert.equal(game.state.player.row, ROWS - 4);
});

test('releasing a key during a pause is enough: the next press walks', () => {
  const { game } = listen();
  press(game, 0, -1);
  game.pause();
  game.hold(null); // let go while paused
  game.resume();
  run(game, COUNTDOWN); // the countdown before the run carries on
  press(game, 0, -1);
  run(game, HOLD_STEP * 1.2);
  assert.equal(game.state.player.row, ROWS - 4);
});

test('pausing with nothing held does not lock anything', () => {
  const { game } = listen();
  game.move(0, -1);
  game.pause();
  game.resume();
  run(game, COUNTDOWN); // the countdown before the run carries on
  assert.equal(game.state.holdLock, false);
  run(game, 0.3);
  press(game, 0, -1);
  run(game, HOLD_STEP * 1.2);
  assert.equal(game.state.player.row, ROWS - 4);
});

test('a key pressed while paused starts nothing', () => {
  const { game } = listen();
  game.move(0, -1);
  game.pause();
  assert.equal(game.move(0, -1), 'rejected');
  game.hold(0, -1);
  assert.equal(game.state.held, null);
});

test('a held tap that is blocked is one bump and one toast, however long it is held', () => {
  const { game, count } = listen();
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [START.col], tufts: [] };
  assert.equal(press(game, 0, -1), 'blocked');
  run(game, 5);
  assert.equal(count('bump'), 1);
  assert.equal(count('toast'), 1);
  assert.equal(game.state.holdT, 0, 'not even counting');
});

test('walking into a tree part of the way stops there, with one bump', () => {
  const { game, count } = listen();
  game.state.level.lanes[ROWS - 4] = { type: 'grass', trees: [START.col], tufts: [] };
  press(game, 0, -1);
  run(game, 5);
  assert.equal(game.state.player.row, ROWS - 3);
  assert.equal(count('bump'), 1);
  assert.equal(count('hop'), 2);
});

test('a landmark and the edge of the board stop it the same way', () => {
  const { game, count } = listen();
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [], blocks: [{ id: 'mgcl', w: 4, col: START.col }], tufts: [] };
  press(game, 0, -1);
  run(game, 3);
  assert.equal(count('bump'), 1);

  const edge = listen();
  Object.assign(edge.game.state.player, { col: 0, fromCol: 0 });
  assert.equal(press(edge.game, -1, 0), 'blocked');
  run(edge.game, 3);
  assert.equal(edge.game.state.player.col, 0);
  assert.equal(edge.game.state.holdT, 0);
});

test('a blocked direction stays stopped, but another direction walks, and so does a new press', () => {
  const { game, count } = listen();
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [START.col], tufts: [] };
  press(game, 0, -1);
  run(game, 1);
  assert.equal(count('bump'), 1);
  press(game, 1, 0); // a second key: the newest wins
  run(game, HOLD_STEP * 2.2);
  assert.equal(game.state.player.col, START.col + 3);
  game.hold(0, -1); // let go of it: back to up, open from three columns over
  run(game, HOLD_STEP * 1.2);
  assert.equal(game.state.player.row, ROWS - 2, 'up is open from the new column');
  game.hold(null);
  game.state.level.lanes[ROWS - 3] = { type: 'grass', trees: [game.state.player.col], tufts: [] };
  press(game, 0, -1);
  run(game, 1);
  assert.equal(count('bump'), 2, 'a fresh press tries again, once');
});

test('letting go and pressing again against a tree tries once more', () => {
  const { game, count } = listen();
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [START.col], tufts: [] };
  press(game, 0, -1);
  game.hold(null);
  press(game, 0, -1);
  run(game, 3);
  assert.equal(count('bump'), 2);
});

test('a slide that ends at a tree is one bump, even when the key is held', () => {
  const { game, count } = listen();
  const row = 18;
  const col = START.col;
  game.state.level.lanes[row].puddles = [col];
  game.state.level.lanes[row - 1].trees = [col];
  Object.assign(game.state.player, { row: row + 1, fromRow: row + 1, col, fromCol: col });
  press(game, 0, -1);
  run(game, 4);
  assert.deepEqual([game.state.player.col, game.state.player.row], [col, row], 'stopped on the puddle');
  assert.equal(count('bump'), 1);
  assert.equal(count('hop'), 1);
});

test('the walk goes straight on across a slide', () => {
  const { game } = listen();
  const row = 18;
  game.state.level.lanes[row].puddles = [START.col];
  Object.assign(game.state.player, { row: row + 1, fromRow: row + 1 });
  press(game, 0, -1);
  run(game, 0.6);
  assert.ok(game.state.player.row <= row - 2, 'slid one on, then kept walking');
  assert.equal(game.state.queued, null);
});

test('holding while the student is safe at the start still walks', () => {
  const { game } = hitWhileHolding();
  run(game, HURT_TIME + 0.05);
  assert.ok(game.state.safe > 0);
  game.hold(null);
  press(game, 0, -1);
  run(game, HOLD_STEP * 1.2);
  assert.equal(game.state.player.row, ROWS - 3);
});

test('the lock needs a held key to exist: a first press after a day change walks', () => {
  const { game } = listen();
  Object.assign(game.state.player, { row: 1, fromRow: 1 });
  game.move(0, -1); // arrives with no key held
  assert.equal(game.state.holdLock, false);
  run(game, WIN_PAUSE + 0.5);
  for (const lane of game.state.level.lanes) Object.assign(lane, { trees: [], blocks: [], ents: [], snacks: [], puddles: [] });
  press(game, 0, -1);
  run(game, HOLD_STEP * 1.2);
  assert.equal(game.state.player.row, ROWS - 3);
});
