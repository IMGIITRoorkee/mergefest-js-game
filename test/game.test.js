import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, timeText, rushMeter } from '../src/game/game.js';
import { createRace } from '../src/game/race.js';
import { COLS, ROWS, LIVES, START, WIN_PAUSE, CLOSES_IN, DINNER, SNACKS, SOON, BUMP_GAP, RUSH_GAP, COUNTDOWN } from '../src/game/config.js';
import { PLACES } from '../src/data/places.js';
import en from '../src/i18n/en.js';
import { t } from '../src/i18n/t.js';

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

test('the first step of the first run shows the day banner, and the day is announced once', () => {
  const days = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => type === 'day' && days.push(data) });
  emptyBoard(game);
  assert.equal(game.state.banner, null);

  game.move(0, -1);
  run(game, 0.1);
  assert.equal(t(game.state.banner.says), `Day 1: ${game.state.level.bhawan} mess`);
  assert.equal(days.length, 1);

  // Like "Run again": a restart shows it straight away, and the first step
  // after it doesn't show or announce it a second time.
  game.restart();
  const shown = game.state.banner;
  assert.equal(days.length, 2);
  game.move(0, -1);
  assert.equal(game.state.banner, shown);
  assert.equal(days.length, 2);
});

test('a tree blocks the way', () => {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [START.col], tufts: [] };
  game.move(0, -1);
  assert.equal(game.state.player.row, ROWS - 1);
});

// Sets up a game with a tree or a landmark right in front of the student.
function bumpGame(what) {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => events.push({ type, data }) });
  emptyBoard(game);
  const lane = { type: 'grass', trees: [], blocks: [], tufts: [] };
  if (what === 'tree') lane.trees.push(START.col);
  else lane.blocks.push({ id: what, w: PLACES[what].w, col: START.col });
  game.state.level.lanes[ROWS - 2] = lane;
  return { game, events };
}

test('walking into a tree or a landmark sends a bump with what it was, and a toast', () => {
  for (const what of ['tree', ...Object.keys(PLACES).filter((id) => PLACES[id].w)]) {
    const { game, events } = bumpGame(what);
    game.move(0, -1);
    assert.equal(game.state.player.row, ROWS - 1, `${what} blocks the way`);
    assert.deepEqual(events.filter((e) => e.type === 'bump'), [{ type: 'bump', data: what }]);
    const toast = events.find((e) => e.type === 'toast');
    assert.ok(en[`bump.${what}`].includes(t(toast.data)), `${what} has its own lines`);
  }
});

test('a bump toast shows at most once every two seconds', () => {
  const { game, events } = bumpGame('mgcl');
  const count = (type) => events.filter((e) => e.type === type).length;
  game.move(0, -1);
  run(game, 0.5);
  game.move(0, -1);
  run(game, 0.5);
  game.move(0, -1);
  assert.equal(count('bump'), 3, 'every bump still counts');
  assert.equal(count('toast'), 1, 'holding the key against the wall does not spam');
  run(game, BUMP_GAP);
  game.move(0, -1);
  assert.equal(count('toast'), 2, 'a new toast once the wait is over');
});

test('walking off the edge of the board is silent', () => {
  const { game, events } = bumpGame('mgcl');
  game.start();
  for (let i = 0; i < COLS; i++) {
    game.move(1, 0);
    run(game, 0.15);
  }
  game.move(0, 1);
  assert.equal(game.state.player.col, COLS - 1);
  assert.deepEqual(events.filter((e) => e.type === 'bump' || e.type === 'toast'), []);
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
  assert.equal(game.state.mode, 'ready');
  assert.equal(game.state.player.row, ROWS - 1);
  assert.ok(events.includes('day'));
});

function stepFrames(game, frames) {
  for (let i = 0; i < frames; i++) game.step(1 / 60);
}

test('an e-rickshaw can clear the road before the student hops into its lane', () => {
  const game = createGame({ seed: 40 });
  game.move(0, -1);
  stepFrames(game, 10);
  game.move(0, -1);
  stepFrames(game, 7);
  assert.equal(game.state.lives, LIVES);
  assert.equal(game.state.player.row, START.row - 2);
});

test('entering the same road one frame earlier results in a hit after crossing halfway', () => {
  const game = createGame({ seed: 40 });
  game.move(0, -1);
  stepFrames(game, 9);
  game.move(0, -1);
  game.step(1 / 60);
  assert.equal(game.state.lives, LIVES);
  game.step(1 / 60);
  assert.equal(game.state.lives, LIVES - 1);
  assert.equal(game.state.hurtAt.row, START.row - 2);
});

test('an e-rickshaw can still hit the student in the lane being left', () => {
  const game = createGame({ seed: 23 });
  game.move(0, -1);
  stepFrames(game, 10);
  game.move(0, -1);
  stepFrames(game, 20);
  assert.equal(game.state.lives, LIVES);
  game.move(0, -1);
  game.step(1 / 60);
  assert.equal(game.state.lives, LIVES - 1);
  assert.equal(game.state.hurtAt.row, START.row - 2);
});

test('a sideways hop checks the current position between columns', () => {
  const game = createGame({ seed: 5 });
  const { player, level } = game.state;
  level.lanes[player.row] = {
    type: 'road', kind: 'cycle', dir: 1, speed: 0,
    ents: [{ x: START.col + 1.3, len: 1, phase: 0 }],
  };
  game.move(1, 0);
  stepFrames(game, 2);
  assert.equal(game.state.lives, LIVES);
  game.step(1 / 60);
  assert.equal(game.state.lives, LIVES - 1);
  assert.ok(game.state.hurtAt.col > START.col && game.state.hurtAt.col < START.col + 1);
});

test('an e-buggy among the e-rickshaws hits like itself', () => {
  const said = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => type === 'toast' && said.push(t(data)) });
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
  assert.equal(t(over.title), 'Out of lives');
});

test('a new day waits for the first step', () => {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  walkToTheTop(game);
  run(game, WIN_PAUSE + 0.2);
  assert.equal(game.state.day, 2);
  assert.equal(game.state.mode, 'ready');
  const lane = game.state.level.lanes.find((item) => item.speed > 0 && item.ents?.length);
  assert.ok(lane, 'new day has moving traffic');
  const before = lane.ents[0].x;
  run(game, 2);
  assert.equal(game.state.clock, 0);
  assert.equal(game.state.mode, 'ready');
  assert.notEqual(lane.ents[0].x, before);
  game.move(0, -1);
  run(game, 0.2);
  assert.equal(game.state.mode, 'play');
  assert.ok(game.state.clock > 0);
});

test('a restart waits for the first step', () => {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type) => events.push(type) });
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = {
    type: 'path', kind: 'monkey', dir: 1, speed: 0,
    ents: [{ x: START.col, len: 1, phase: 0, look: 0 }], tufts: [],
  };
  for (let i = 0; i < LIVES; i++) {
    game.move(0, -1);
    run(game, 2.5);
  }
  assert.equal(game.state.mode, 'over');
  events.length = 0;
  game.restart();
  assert.equal(game.state.day, 1);
  assert.equal(game.state.mode, 'ready');
  assert.ok(events.includes('restart'));
  assert.ok(!events.includes('start'));
  run(game, 2);
  assert.equal(game.state.clock, 0);
  game.move(0, -1);
  run(game, 0.2);
  assert.ok(game.state.clock > 0);
});

test('pause does nothing while waiting to start', () => {
  const game = createGame({ seed: 5 });
  game.pause();
  assert.equal(game.state.paused, false);
});

test('a press against the edge or a tree does not start the day', () => {
  for (const day of [1, 2]) {
    const events = [];
    const game = createGame({ seed: 5, day, onEvent: (type) => events.push(type) });
    emptyBoard(game);
    game.move(0, 1); // off the bottom of the board
    run(game, 2);
    assert.equal(game.state.mode, 'ready');
    assert.equal(game.state.clock, 0);
    game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [START.col], blocks: [], tufts: [] };
    game.move(0, -1); // into a tree
    run(game, 2);
    assert.equal(game.state.mode, 'ready');
    assert.equal(game.state.clock, 0);
    assert.ok(!events.includes('start'));
    game.state.level.lanes[ROWS - 2].trees = [];
    game.move(0, -1); // a real step starts it
    run(game, 0.2);
    assert.equal(game.state.mode, 'play');
    assert.ok(game.state.clock > 0);
  }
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
  run(game, COUNTDOWN + 1);
  assert.ok(game.state.clock > 0.9);
});

test('a paused run counts down 3, 2, 1 with the traffic, the clock and moves standing still', () => {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => events.push(data === undefined ? type : `${type} ${data}`) });
  emptyBoard(game);
  const lane = game.state.level.lanes.find((l) => l.ents);
  lane.ents = [{ x: 3, len: 1, phase: 0 }];
  lane.speed = 2;
  game.move(0, -1);
  run(game, 1);
  const { clock } = game.state;
  const row = game.state.player.row;
  const x = lane.ents[0].x;

  game.pause();
  events.length = 0;
  game.resume();
  assert.equal(game.state.countdown, COUNTDOWN);
  game.move(0, -1);
  run(game, COUNTDOWN - 0.1);
  game.move(0, -1);
  assert.equal(game.state.clock, clock, 'the clock stands still');
  assert.equal(lane.ents[0].x, x, 'so does the traffic');
  assert.equal(game.state.player.row, row, 'moves during the countdown do not count');
  assert.equal(game.state.queued, null);
  assert.deepEqual(events, ['countdown 3', 'countdown 2', 'countdown 1']);

  run(game, 0.2);
  assert.deepEqual(events.slice(3), ['resume']);
  assert.equal(game.state.countdown, 0);
  assert.ok(game.state.clock > clock);
  assert.notEqual(lane.ents[0].x, x);
  game.move(0, -1);
  assert.equal(game.state.player.row, row - 1, 'after the countdown, moves count again');
});

test('pausing during the countdown stops it, and the next one starts from 3', () => {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => events.push(data === undefined ? type : `${type} ${data}`) });
  game.start();
  game.pause();
  game.resume();
  run(game, 1.5);
  assert.equal(Math.ceil(game.state.countdown), 2);
  events.length = 0;
  game.pause();
  assert.equal(game.state.paused, true);
  assert.equal(game.state.countdown, 0);
  run(game, 5);
  assert.deepEqual(events, ['pause'], 'no countdown and no resume while paused');
  game.resume();
  assert.equal(game.state.countdown, COUNTDOWN);
  run(game, COUNTDOWN + 0.1);
  assert.deepEqual(events, ['pause', 'countdown 3', 'countdown 2', 'countdown 1', 'resume']);
});

test('nothing pauses before the first step or after the run is over', () => {
  const game = createGame({ seed: 5 });
  game.pause();
  assert.equal(game.state.paused, false);
  game.state.mode = 'over';
  game.pause();
  assert.equal(game.state.paused, false);
});

test('pausing twice is one pause, and resuming when not paused does nothing', () => {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => events.push(data === undefined ? type : `${type} ${data}`) });
  game.resume();
  game.start();
  events.length = 0;
  game.pause();
  game.pause();
  game.resume();
  game.resume();
  run(game, COUNTDOWN + 0.1);
  assert.deepEqual(events, ['pause', 'countdown 3', 'countdown 2', 'countdown 1', 'resume']);
  assert.equal(game.state.paused, false);
});

test('a restart after pausing comes back unpaused', () => {
  const game = createGame({ seed: 5 });
  game.start();
  game.pause();
  game.restart();
  assert.equal(game.state.paused, false);
  assert.equal(game.state.mode, 'ready'); // a restart waits for the first step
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

// Walks into a monkey on the first path lane until the run is over, with the
// score left exactly as the test set it (the hops earn no new-ground points).
function loseAllLives(game) {
  emptyBoard(game);
  game.state.furthest = 0;
  game.state.level.lanes[ROWS - 2] = { type: 'path', kind: 'monkey', dir: 1, speed: 0, ents: [{ x: START.col, len: 1, phase: 0, look: 0 }], tufts: [] };
  for (let i = 0; i < LIVES; i++) {
    game.move(0, -1);
    run(game, 2.5);
  }
}

test('a run that beats the best says so', () => {
  let over = null;
  const game = createGame({ seed: 5, best: 500, onEvent: (type, data) => type === 'over' && (over = data) });
  game.state.score = 600;
  loseAllLives(game);
  assert.equal(over.newBest, true);
  assert.equal(over.best, 600);
});

test('a run that does not beat the best, or only ties it, is not a new best', () => {
  for (const score of [200, 500]) {
    let over = null;
    const game = createGame({ seed: 5, best: 500, onEvent: (type, data) => type === 'over' && (over = data) });
    game.state.score = score;
    loseAllLives(game);
    assert.equal(over.newBest, false);
    assert.equal(over.best, 500);
  }
});

test('the next run is measured against the best just set', () => {
  let over = null;
  const game = createGame({ seed: 5, best: 0, onEvent: (type, data) => type === 'over' && (over = data) });
  game.state.score = 300;
  loseAllLives(game);
  assert.equal(over.newBest, true);

  game.restart();
  game.state.score = 100;
  loseAllLives(game);
  assert.equal(over.newBest, false);
  assert.equal(over.best, 300);
});

function snackGame(kind) {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [], blocks: [], tufts: [], snacks: [{ col: START.col, kind }] };
  return game;
}

test('a hit on the path leaves the chai and the points on the grass ahead', () => {
  function result(last) {
    const { game, of } = listen(41);
    for (let t = 0; t < 71; t++) {
      if ([0, 7, 14, last].includes(t)) game.move(0, -1);
      game.step(1 / 60);
    }
    const { hurtAt, level, lives, score, furthest } = game.state;
    return {
      hit: hurtAt?.row, lives, score, furthest,
      chai: level.lanes[20].snacks.length, closesAt: level.closesAt, pickups: of('snack').length,
    };
  }
  assert.deepEqual(result(62), { hit: undefined, lives: 3, score: 40, furthest: 20, chai: 0, closesAt: 19, pickups: 1 });
  const missed = { hit: 21, lives: 2, score: 30, furthest: 21, chai: 1, closesAt: 15, pickups: 0 };
  assert.deepEqual(result(63), missed);
  assert.deepEqual(result(64), missed);
});

test('a samosa is picked up on landing before a queued move starts', () => {
  const game = snackGame('samosa');
  game.move(0, -1);
  stepFrames(game, 6);
  assert.equal(game.state.score, 0);
  assert.equal(game.state.level.lanes[ROWS - 2].snacks.length, 1);
  game.move(0, -1);
  stepFrames(game, 1);
  assert.equal(game.state.score, 10 + 50);
  assert.equal(game.state.level.lanes[ROWS - 2].snacks.length, 0);
  assert.equal(game.state.player.row, ROWS - 3);
});

test('chai keeps the mess open a little longer', () => {
  const game = snackGame('chai');
  const before = game.state.level.closesAt;
  game.move(0, -1);
  stepFrames(game, 7);
  assert.equal(game.state.level.closesAt, before + SNACKS.chai.seconds);
});

test('a hit on the landing frame takes priority over a spare life', () => {
  const game = snackGame('life');
  const lane = game.state.level.lanes[ROWS - 2];
  game.state.lives = 1;
  game.move(0, -1);
  stepFrames(game, 6);
  Object.assign(lane, { type: 'field', kind: 'crowd', dir: 1, speed: 0, ents: [{ x: START.col, len: 1, phase: 0 }] });
  game.step(1 / 60);
  assert.equal(game.state.mode, 'over');
  assert.equal(game.state.score, 0);
  assert.equal(lane.snacks.length, 1);
});

test('a spare life comes back after a hit, but never past three', () => {
  const game = snackGame('life');
  game.state.lives = 2;
  game.move(0, -1);
  stepFrames(game, 7);
  assert.equal(game.state.lives, 3);
  const full = snackGame('life');
  full.move(0, -1);
  stepFrames(full, 7);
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
    run(game, 0.15);
    scores.push(game.state.score - before);
  }
  assert.deepEqual(scores, [10, 10, 10, 20, 20]);
  run(game, 1);
  const before = game.state.score;
  game.move(0, -1);
  stepFrames(game, 7);
  assert.equal(game.state.score - before, 10, 'a pause ends the rush');
});

// A clear board and `steps` quick steps forward, 0.15 s apart.
function rushGame(steps) {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  for (const lane of game.state.level.lanes) if (lane.blocks) lane.blocks = [];
  for (let i = 0; i < steps; i++) {
    game.move(0, -1);
    if (i < steps - 1) run(game, 0.15);
  }
  stepFrames(game, 7);
  return game;
}

test('a rush ends the moment its time runs out, not on the next step', () => {
  const game = rushGame(5);
  assert.equal(game.state.rush.mult, 2);
  const frames = Math.floor(RUSH_GAP * 60) - 1;
  for (let i = 0; i < frames; i++) game.step(1 / 60);
  assert.equal(game.state.rush.mult, 2, 'still on just before RUSH_GAP');
  for (let i = 0; i < 3; i++) game.step(1 / 60);
  assert.equal(game.state.rush.mult, 1, 'over once RUSH_GAP has passed');
  assert.equal(game.state.rush.streak, 0);
});

test('a hit ends a rush straight away', () => {
  const game = rushGame(5);
  const row = game.state.player.row - 1;
  game.state.level.lanes[row] = {
    type: 'road',
    kind: 'cycle',
    dir: 1,
    speed: 0,
    ents: [{ x: START.col, len: 1, phase: 0, look: 0 }],
    tufts: [],
  };
  run(game, 0.15);
  game.move(0, -1);
  run(game, 0.05);
  assert.equal(game.state.lives, LIVES - 1);
  assert.equal(game.state.rush.mult, 1);
  assert.equal(game.state.rush.streak, 0);
});

test('a new day starts without a rush', () => {
  const game = rushGame(ROWS - 1);
  assert.equal(game.state.mode, 'won');
  assert.equal(game.state.rush.mult, 3, 'ran all the way in one rush');
  run(game, WIN_PAUSE + 0.2);
  assert.equal(game.state.day, 2);
  assert.equal(game.state.rush.mult, 1);
  assert.equal(game.state.rush.streak, 0);
});

test('the rush meter shows the multiplier, steps to the next one and time left', () => {
  assert.equal(rushMeter({ streak: 1, mult: 1, at: 0 }, 0), null, 'one step is not a rush yet');
  assert.deepEqual(rushMeter({ streak: 3, mult: 1, at: 2 }, 2), { mult: 1, steps: 3, max: false, left: 1 });
  assert.deepEqual(rushMeter({ streak: 6, mult: 2, at: 2 }, 2), { mult: 2, steps: 2, max: false, left: 1 });
  assert.deepEqual(rushMeter({ streak: 11, mult: 3, at: 2 }, 2), { mult: 3, steps: 4, max: true, left: 1 });
  const half = rushMeter({ streak: 5, mult: 2, at: 2 }, 2 + RUSH_GAP / 2);
  assert.ok(Math.abs(half.left - 0.5) < 1e-9);
  assert.equal(rushMeter({ streak: 5, mult: 2, at: 2 }, 3).left, 0);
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
  const game = createGame({ seed: 5, onEvent: (type, data) => type === 'toast' && said.push(t(data)) });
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
  assert.deepEqual(of('area'), ['mgcl', 'road', 'thomason', 'lbs', 'gate']);
  assert.equal(of('arrive').length, 1, 'the top row is an arrival, not an area');
});

test('going back to the start after a hit is not a new area', () => {
  const { game, of } = listen();
  emptyBoard(game);
  for (const lane of game.state.level.lanes) if (lane.blocks) lane.blocks = [];
  const row = game.state.level.lanes.findLastIndex((lane) => lane.area === 'mgcl');
  game.state.level.lanes[row].ents = [{ x: START.col, len: 1, phase: 0, look: 0 }];
  game.state.level.lanes[row].speed = 0;
  while (game.state.player.row > row) {
    game.move(0, -1);
    run(game, 0.15);
  }
  run(game, 1);
  assert.equal(game.state.player.row, START.row);
  assert.equal(of('hit').length, 1);
  assert.deepEqual(of('area'), ['mgcl']);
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
    stepFrames(game, 7);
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

// Keep the seeded campus and clock, with an empty route for race scenarios.
function raceOnClearCampus(options) {
  const race = createRace({ seed: 5, ...options });
  emptyBoard(race);
  for (const lane of race.state.level.lanes) {
    if (lane.blocks) lane.blocks = [];
    if (lane.puddles) lane.puddles = [];
  }
  race.start();
  stepFrames(race, 60 * COUNTDOWN);
  return race;
}

function roadWithCycle(col, speed = 0) {
  return {
    type: 'road',
    kind: 'cycle',
    dir: 1,
    speed,
    ents: [{ x: col, len: 1, phase: 0 }],
  };
}

function putAtFinishApproach(student) {
  Object.assign(student.player, { row: 1, fromRow: 1 });
  student.furthest = 1;
}

test('two students can move on the same tick and hold keys independently', () => {
  const race = raceOnClearCampus();
  const [first, second] = race.state.students;
  const lane = roadWithCycle(0, 3);
  race.state.level.lanes[2] = lane;

  race.move(2, 1, 0);
  race.hold(2, 1, 0);
  race.move(1, 0, -1);
  race.hold(1, 0, -1);
  assert.equal(first.player.row, START.row);
  assert.equal(second.player.col, START.col);
  stepFrames(race, 1);
  assert.equal(first.player.row, START.row - 1);
  assert.equal(second.player.col, START.col + 1);
  assert.equal(race.state.clock, 1 / 60);
  assert.equal(lane.ents[0].x, 3 / 60, 'the shared traffic moves once');

  race.hold(2, null);
  stepFrames(race, 16);
  assert.equal(first.player.row, START.row - 2);
  assert.equal(second.player.col, START.col + 1, 'releasing P2 leaves P1 walking');
  assert.equal(first.lives, LIVES);
  assert.equal(second.lives, LIVES);
});

test('a mid-hop turn is queued separately for each student', () => {
  const race = raceOnClearCampus();
  const [first, second] = race.state.students;
  race.move(1, 0, -1);
  race.move(2, 0, -1);
  stepFrames(race, 1);
  race.move(2, 1, 0);
  race.move(1, -1, 0);
  stepFrames(race, 1);
  assert.deepEqual(first.queued, [-1, 0]);
  assert.deepEqual(second.queued, [1, 0]);
  stepFrames(race, 5);
  assert.equal(first.player.col, START.col - 1);
  assert.equal(second.player.col, START.col + 1);
  assert.equal(first.queued, null);
  assert.equal(second.queued, null);
});

test('a hit knocks down only the student it touches', () => {
  const hits = [];
  const race = raceOnClearCampus({ onEvent(type, data, player) {
    if (type === 'hit') hits.push({ kind: data, player });
  } });
  const [first, second] = race.state.students;
  race.state.level.lanes[START.row - 1] = roadWithCycle(START.col);

  race.move(1, 0, -1);
  race.move(2, 1, 0);
  stepFrames(race, 9);
  assert.deepEqual(hits, [{ kind: 'cycle', player: 1 }]);
  assert.equal(first.lives, LIVES - 1);
  assert.equal(first.hurtAt.row, START.row - 1);
  assert.ok(first.shake > 0);
  assert.equal(second.lives, LIVES);
  assert.equal(second.shake, 0);
  assert.equal(race.move(1, 0, -1), 'rejected');

  race.move(2, 0, -1);
  stepFrames(race, 9);
  assert.equal(second.player.row, START.row - 1);
  assert.equal(second.player.col, START.col + 1);
  assert.equal(second.score, 10);
  assert.ok(first.hurt > 0);
  stepFrames(race, 60);
  assert.equal(first.player.row, START.row, 'only P1 respawns');
  assert.ok(first.safe > 0);
  assert.equal(second.player.row, START.row - 1);
  assert.equal(second.safe, 0);
});

test('students can share a tile and alternate priority for same-tick snacks', () => {
  const pickups = [];
  const race = raceOnClearCampus({ onEvent(type, data, player) {
    if (type === 'snack') pickups.push({ kind: data.kind, player });
  } });
  const [first, second] = race.state.students;
  const lanes = [race.state.level.lanes[START.row - 1], race.state.level.lanes[START.row - 2]];
  for (const lane of lanes) lane.snacks = [{ col: START.col, kind: 'samosa' }];

  for (const lane of lanes) {
    race.move(2, 0, -1);
    race.move(1, 0, -1);
    stepFrames(race, 9);
    assert.equal(first.player.row, second.player.row);
    assert.equal(first.player.col, second.player.col);
    assert.deepEqual(lane.snacks, []);
  }

  assert.deepEqual(pickups, [{ kind: 'samosa', player: 1 }, { kind: 'samosa', player: 2 }]);
  assert.equal(first.score, 20 + SNACKS.samosa.points);
  assert.equal(second.score, first.score);
});

test('the earlier landing takes a snack and chai extends the shared deadline once', () => {
  const pickups = [];
  const race = raceOnClearCampus({ onEvent(type, data, player) {
    if (type === 'snack') pickups.push({ ...data, player });
  } });
  const { level } = race.state;
  level.lanes[START.row - 1].snacks = [{ col: START.col, kind: 'chai' }];
  const deadline = level.closesAt;

  race.move(2, 0, -1);
  stepFrames(race, 2);
  race.move(1, 0, -1);
  stepFrames(race, 9);

  assert.deepEqual(pickups, [{ kind: 'chai', seconds: SNACKS.chai.seconds, player: 2 }]);
  assert.equal(level.closesAt, deadline + SNACKS.chai.seconds);
});

test('a spare life only restores the student who picks it up', () => {
  const race = raceOnClearCampus();
  const [first, second] = race.state.students;
  first.lives--;
  second.lives--;
  race.state.level.lanes[START.row - 1].snacks = [{ col: START.col, kind: 'life' }];

  race.move(2, 0, -1);
  stepFrames(race, 9);
  assert.equal(first.lives, LIVES - 1);
  assert.equal(second.lives, LIVES);
});

test('pausing clears both players’ moves and freezes the shared clock through the countdown', () => {
  const race = raceOnClearCampus();
  const lane = roadWithCycle(0, 3);
  race.state.level.lanes[2] = lane;
  for (const player of [1, 2]) {
    race.move(player, 0, -1);
    race.hold(player, 0, -1);
  }
  race.pause();
  stepFrames(race, 60);
  assert.equal(race.state.clock, 0);
  assert.equal(lane.ents[0].x, 0);
  race.resume();
  assert.equal(race.state.countdown, COUNTDOWN);
  assert.equal(race.move(2, 0, -1), 'rejected');
  stepFrames(race, 60 * COUNTDOWN);
  assert.equal(race.state.clock, 0);
  assert.equal(lane.ents[0].x, 0);
  stepFrames(race, 15);
  assert.ok(Math.abs(race.state.clock - 15 / 60) < 1e-9);
  for (const { player, queued, held } of race.state.students) {
    assert.equal(player.row, START.row);
    assert.equal(queued, null);
    assert.equal(held, null);
  }
});

test('the first student to finish wins the race and the solo record is left alone', () => {
  const events = [];
  const race = raceOnClearCampus({ best: 999, onEvent(type, data) {
    if (type === 'raceOver' || type === 'over') events.push({ type, data });
  } });
  race.move(1, 0, -1);
  stepFrames(race, 9);
  for (let row = START.row - 1; row > 0; row--) {
    race.move(1, 0, -1);
    race.move(2, 0, -1);
    stepFrames(race, 9);
  }
  const { result } = race.state;
  assert.equal(race.state.mode, 'over');
  assert.equal(result.winner, 1);
  assert.equal(result.reason, 'finish');
  assert.equal(result.place, 'mess');
  assert.equal(result.time, race.state.clock);
  assert.deepEqual(result.scores, race.state.students.map(({ score }) => score));
  assert.equal(race.state.students[1].player.row, 1);
  assert.equal(race.state.best, 999);
  assert.deepEqual(events, [{ type: 'raceOver', data: result }]);
  stepFrames(race, 60);
  assert.equal(race.state.clock, result.time);
  assert.equal(race.move(2, 0, -1), 'rejected');
});

test('same-tick arrivals draw and the canteen counts after the mess shuts', () => {
  const race = raceOnClearCampus({ day: 5 });
  const level = race.state.level;
  level.closesAt = 0;
  stepFrames(race, 1);
  for (const student of race.state.students) putAtFinishApproach(student);
  race.move(2, 0, -1);
  race.move(1, 0, -1);
  stepFrames(race, 6);
  assert.equal(race.state.result, null, 'an unfinished hop is not an arrival');
  stepFrames(race, 1);
  assert.equal(race.state.result.winner, null);
  assert.equal(race.state.result.place, 'canteen');
  assert.equal(race.state.result.reason, 'finish');
  assert.deepEqual(race.state.result.scores, [10 + DINNER.canteen, 10 + DINNER.canteen]);

  race.restart();
  assert.equal(race.state.level.seed, level.seed);
  assert.equal(race.state.level.day, level.day);
  assert.equal(race.state.countdown, COUNTDOWN);
  assert.equal(race.state.result, null);
  assert.deepEqual(race.state.students.map(({ lives, score }) => [lives, score]), [[LIVES, 0], [LIVES, 0]]);
});

test('losing the last life gives the race to the remaining student', () => {
  const race = raceOnClearCampus();
  race.state.students[0].lives = 1;
  race.state.level.lanes[START.row - 1] = roadWithCycle(START.col);
  race.move(1, 0, -1);
  race.move(2, 1, 0);
  stepFrames(race, 9);
  assert.equal(race.state.result.winner, 2);
  assert.equal(race.state.result.reason, 'elimination');
  assert.equal(race.state.result.place, null);
  assert.deepEqual(race.state.students.map(({ lives }) => lives), [0, LIVES]);
});

test('simultaneous elimination of both students is a draw', () => {
  const race = raceOnClearCampus();
  for (const student of race.state.students) student.lives = 1;
  race.state.level.lanes[START.row - 1] = roadWithCycle(START.col);
  race.move(2, 0, -1);
  race.move(1, 0, -1);
  stepFrames(race, 9);
  assert.equal(race.state.result.winner, null);
  assert.equal(race.state.result.reason, 'elimination');
  assert.deepEqual(race.state.students.map(({ lives }) => lives), [0, 0]);
});

test('a last-life hit stops shaking after the race ends', () => {
  const race = raceOnClearCampus();
  const student = race.state.students[0];
  student.lives = 1;
  race.state.level.lanes[START.row - 1] = roadWithCycle(START.col);
  race.move(1, 0, -1);
  stepFrames(race, 9);
  assert.equal(race.state.mode, 'over');
  assert.ok(student.shake > 0);
  stepFrames(race, 60);
  assert.equal(student.shake, 0);
  assert.equal(race.state.clock, race.state.result.time);
});
