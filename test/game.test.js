import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, timeText } from '../src/game/game.js';
import { ROWS, LIVES, START, WIN_PAUSE, CLOSES_IN, DINNER, SNACKS, SOON } from '../src/game/config.js';

// Clears the board so a test can place exactly what it needs.
function emptyBoard(game) {
  for (const lane of game.state.level.lanes) {
    if (lane.ents) lane.ents = [];
    if (lane.snacks) lane.snacks = [];
    if (lane.trees) lane.trees = [];
  }
}

function run(game, seconds) {
  for (let t = 0; t < seconds; t += 1 / 60) game.step(1 / 60);
}

test('the first move starts the game', () => {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  assert.equal(game.state.mode, 'ready');
  game.move(0, -1);
  assert.equal(game.state.mode, 'play');
  assert.equal(game.state.player.row, ROWS - 2);
});

test('a tree blocks the way', () => {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [START.col], tufts: [] };
  game.move(0, -1);
  assert.equal(game.state.player.row, ROWS - 1);
});

test('reaching the mess scores and starts the next day', () => {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type) => events.push(type) });
  emptyBoard(game);
  for (const lane of game.state.level.lanes) if (lane.blocks) lane.blocks = [];
  for (let i = 0; i < ROWS - 1; i++) {
    game.move(0, -1);
    run(game, 0.15);
  }
  assert.equal(game.state.mode, 'won');
  assert.ok(game.state.score >= 10 * (ROWS - 1) + 100);
  assert.ok(events.includes('arrive'));
  assert.equal(game.state.meal.bhawan, game.state.level.bhawan);
  run(game, WIN_PAUSE + 0.2);
  assert.equal(game.state.day, 2);
  assert.equal(game.state.mode, 'play');
  assert.equal(game.state.player.row, ROWS - 1);
  assert.ok(events.includes('day'));
});

test('an e-buggy among the e-rickshaws hits like itself', () => {
  const said = [];
  const game = createGame({ seed: 5, onEvent: (type, text) => type === 'toast' && said.push(text) });
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = {
    type: 'road',
    kind: 'rickshaw',
    dir: 1,
    speed: 0,
    ents: [{ x: START.col - 1, len: 2.6, phase: 0, look: 0, kind: 'buggy' }],
    tufts: [],
  };
  game.move(0, -1);
  run(game, 0.05);
  assert.equal(game.state.lives, LIVES - 1);
  assert.match(said[0], /e-buggy/);
});

test('getting hit costs a life and sends you back to the start', () => {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = {
    type: 'road',
    kind: 'cycle',
    dir: 1,
    speed: 0,
    ents: [{ x: START.col, len: 1, phase: 0, look: 0 }],
    tufts: [],
  };
  game.move(0, -1);
  run(game, 0.05);
  assert.equal(game.state.lives, LIVES - 1);
  assert.equal(game.state.player.row, ROWS - 2, 'lies flat where they were hit');
  game.move(0, -1);
  assert.equal(game.state.player.row, ROWS - 2, 'cannot move while knocked down');
  run(game, 1);
  assert.equal(game.state.player.row, ROWS - 1);
});

test('running out of lives ends the run', () => {
  let over = null;
  const game = createGame({ seed: 5, onEvent: (type, data) => type === 'over' && (over = data) });
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = {
    type: 'path',
    kind: 'monkey',
    dir: 1,
    speed: 0,
    ents: [{ x: START.col, len: 1, phase: 0, look: 0 }],
    tufts: [],
  };
  for (let i = 0; i < LIVES; i++) {
    game.move(0, -1);
    run(game, 2.5);
  }
  assert.equal(game.state.mode, 'over');
  assert.equal(over.title, 'Out of lives');
});

test('the mess shuts after its countdown, but the run goes on', () => {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type) => events.push(type) });
  emptyBoard(game);
  const { closesAt } = game.state.level;
  assert.equal(closesAt, CLOSES_IN.early);
  game.start();
  run(game, closesAt - 0.5);
  assert.equal(game.state.level.closed, false);
  run(game, 1);
  assert.equal(game.state.level.closed, true);
  assert.ok(events.includes('closed'));
  assert.equal(game.state.mode, 'play');
});

test('the stopwatch reads minutes and seconds', () => {
  assert.equal(timeText(0), '0:00');
  assert.equal(timeText(7.9), '0:07');
  assert.equal(timeText(62), '1:02');
});

function walkToTheTop(game) {
  for (const lane of game.state.level.lanes) if (lane.blocks) lane.blocks = [];
  for (let i = 0; i < ROWS - 1; i++) {
    game.move(0, -1);
    run(game, 0.15);
  }
}

test('in time, dinner is in the mess; too late, it is the canteen', () => {
  const early = createGame({ seed: 5 });
  emptyBoard(early);
  walkToTheTop(early);
  assert.equal(early.state.meal.place, 'mess');
  assert.ok(early.state.meal.bonus > DINNER.mess);

  const late = createGame({ seed: 5 });
  emptyBoard(late);
  late.start();
  run(late, CLOSES_IN.early + 1);
  walkToTheTop(late);
  assert.equal(late.state.mode, 'won');
  assert.equal(late.state.meal.place, 'canteen');
  assert.equal(late.state.meal.bonus, DINNER.canteen);
  run(late, WIN_PAUSE + 0.2);
  assert.equal(late.state.day, 2, 'the canteen still counts: on to the next day');
  assert.equal(late.state.level.closed, false);
});

test('pausing stops the clock', () => {
  const game = createGame({ seed: 5 });
  game.start();
  game.pause();
  run(game, 5);
  assert.equal(game.state.clock, 0);
  game.resume();
  run(game, 1);
  assert.ok(game.state.clock > 0.9);
});

test('a high score carries over', () => {
  let best = null;
  const game = createGame({ seed: 5, best: 500, onEvent: (type, data) => type === 'over' && (best = data.best) });
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = { type: 'path', kind: 'monkey', dir: 1, speed: 0, ents: [{ x: START.col, len: 1, phase: 0, look: 0 }], tufts: [] };
  for (let i = 0; i < LIVES; i++) {
    game.move(0, -1);
    run(game, 2.5);
  }
  assert.equal(game.state.mode, 'over');
  assert.equal(best, 500);
});

function snackGame(kind) {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [], blocks: [], tufts: [], snacks: [{ col: START.col, kind }] };
  return game;
}

test('a samosa is worth points, and is eaten once', () => {
  const game = snackGame('samosa');
  game.move(0, -1);
  assert.equal(game.state.score, 10 + 50);
  assert.equal(game.state.level.lanes[ROWS - 2].snacks.length, 0);
});

test('chai keeps the mess open a little longer', () => {
  const game = snackGame('chai');
  const before = game.state.level.closesAt;
  game.move(0, -1);
  assert.ok(game.state.level.closesAt > before + 3);
});

test('a spare life comes back after a hit, but never past three', () => {
  const game = snackGame('life');
  game.state.lives = 2;
  game.move(0, -1);
  assert.equal(game.state.lives, 3);
  const full = snackGame('life');
  full.move(0, -1);
  assert.equal(full.state.lives, LIVES);
  assert.equal(full.state.score, 10 + 100);
});

test('quick steps forward build a rush that doubles the points', () => {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  for (const lane of game.state.level.lanes) if (lane.blocks) lane.blocks = [];
  const scores = [];
  for (let i = 0; i < 5; i++) {
    const before = game.state.score;
    game.move(0, -1);
    scores.push(game.state.score - before);
    run(game, 0.15);
  }
  assert.deepEqual(scores, [10, 10, 10, 20, 20]);
  run(game, 1);
  const before = game.state.score;
  game.move(0, -1);
  assert.equal(game.state.score - before, 10, 'a pause ends the rush');
});

test('after two days the mess shuts sooner, and traffic speeds up 5% a day', async () => {
  const { dayDifficulty } = await import('../src/game/config.js');
  assert.equal(dayDifficulty(1).closesIn, CLOSES_IN.early);
  assert.equal(dayDifficulty(2).closesIn, CLOSES_IN.early);
  assert.equal(dayDifficulty(3).closesIn, CLOSES_IN.later);
  assert.equal(dayDifficulty(1).speed, 1);
  assert.ok(Math.abs(dayDifficulty(2).speed - 1.05) < 1e-9);
  assert.ok(Math.abs(dayDifficulty(3).speed - 1.1025) < 1e-9);

  const said = [];
  const game = createGame({ seed: 5, onEvent: (type, text) => type === 'toast' && said.push(text) });
  for (let day = 1; day <= 2; day++) {
    emptyBoard(game);
    walkToTheTop(game);
    run(game, WIN_PAUSE + 0.2);
  }
  assert.equal(game.state.day, 3);
  assert.equal(game.state.level.closesAt, CLOSES_IN.later);
  assert.match(said.at(-1), /10 seconds/);
});

function listen(seed = 5) {
  const events = [];
  const game = createGame({ seed, onEvent: (type, data) => events.push({ type, data }) });
  const of = (type) => events.filter((e) => e.type === type).map((e) => e.data);
  return { game, events, of };
}

test('each new part of campus is an event, but not every step', () => {
  const { game, of } = listen();
  emptyBoard(game);
  walkToTheTop(game);
  assert.deepEqual(of('area'), ['MGCL', 'the main road', 'the Main Building', 'LBS ground', 'the bhawan gate']);
  assert.equal(of('arrive').length, 1, 'the top row is an arrival, not an area');
});

test('going back to the start after a hit is not a new area', () => {
  const { game, of } = listen();
  emptyBoard(game);
  for (const lane of game.state.level.lanes) if (lane.blocks) lane.blocks = [];
  const row = game.state.level.lanes.findLastIndex((lane) => lane.area === 'MGCL');
  game.state.level.lanes[row].ents = [{ x: START.col, len: 1, phase: 0, look: 0 }];
  game.state.level.lanes[row].speed = 0;
  while (game.state.player.row > row) {
    game.move(0, -1);
    run(game, 0.15);
  }
  run(game, 1);
  assert.equal(game.state.player.row, START.row);
  assert.equal(of('hit').length, 1);
  assert.deepEqual(of('area'), ['MGCL']);
});

test('the countdown running low is said once, and again if chai pushed it back', () => {
  const { game, of } = listen();
  emptyBoard(game);
  game.start();
  run(game, CLOSES_IN.early - SOON - 0.2);
  assert.deepEqual(of('soon'), []);
  run(game, 1);
  assert.deepEqual(of('soon'), [SOON]);

  game.state.level.lanes[ROWS - 2].snacks = [{ col: START.col, kind: 'chai' }];
  game.move(0, -1);
  run(game, SNACKS.chai.seconds - 1.2);
  assert.deepEqual(of('soon'), [SOON]);
  run(game, 1);
  assert.deepEqual(of('soon'), [SOON, SOON]);
});

test('a snack event says what the snack gave', () => {
  const eat = (kind, change = () => {}) => {
    const { game, of } = listen();
    emptyBoard(game);
    game.state.level.lanes[ROWS - 2].snacks = [{ col: START.col, kind }];
    change(game.state);
    game.move(0, -1);
    return of('snack');
  };
  assert.deepEqual(eat('samosa'), [{ kind: 'samosa', points: SNACKS.samosa.points }]);
  assert.deepEqual(eat('chai'), [{ kind: 'chai', seconds: SNACKS.chai.seconds }]);
  assert.deepEqual(eat('chai', (s) => (s.level.closed = true)), [{ kind: 'chai' }]);
  assert.deepEqual(eat('life'), [{ kind: 'life', points: SNACKS.life.points }]);
  assert.deepEqual(eat('life', (s) => (s.lives = LIVES - 1)), [{ kind: 'life', lives: LIVES }]);
});

test('every day starts with an event, the first one and a new run too', () => {
  const { game, of } = listen();
  for (let day = 1; day <= 2; day++) {
    emptyBoard(game);
    walkToTheTop(game);
    run(game, WIN_PAUSE + 0.2);
  }
  assert.deepEqual(of('day').map((d) => [d.day, d.closesAt, d.sooner]), [
    [1, CLOSES_IN.early, false],
    [2, CLOSES_IN.early, false],
    [3, CLOSES_IN.later, true],
  ]);
  game.restart();
  assert.deepEqual(of('day').at(-1), { day: 1, bhawan: game.state.level.bhawan, closesAt: CLOSES_IN.early, sooner: false });
});
