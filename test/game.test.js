import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, secondsLeft, timeText, rushMeter, cgpa } from '../src/game/game.js';
import { COLS, ROWS, LIVES, START, WIN_PAUSE, HURT_TIME, CLOSES_IN, DINNER, CANTEEN, SNACKS, SOON, BUMP_GAP, RUSH_GAP, COUNTDOWN } from '../src/game/config.js';
import { PLACES } from '../src/data/places.js';
import en from '../src/i18n/en.js';
import { t } from '../src/i18n/t.js';

// Clears the board so a test can place exactly what it needs.
function emptyBoard(game) {
  for (const lane of game.state.level.lanes) {
    lane.match = null;
    lane.fielders = [];
    if (lane.ents) lane.ents = [];
    if (lane.snacks) lane.snacks = [];
    if (lane.trees) lane.trees = [];
    if (lane.blocks) lane.blocks = [];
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
  assert.match(t(over.text), /You reached day 1 with 0 points\. CGPA: 4\.0\.$/);
});

test('the game-over card turns the score into a CGPA, never past 10.0', () => {
  assert.equal(cgpa(0), '4.0');
  assert.equal(cgpa(2350), '6.4');
  assert.equal(cgpa(4000), '8.0');
  assert.equal(cgpa(6000), '10.0');
  assert.equal(cgpa(25000), '10.0');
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
  for (const l of game.state.level.lanes) if (l.blocks) l.blocks = [];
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
  emptyBoard(game); // the new seed may put a landmark on the first step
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
  const { time, bonus } = late.state.meal;
  assert.equal(bonus, -Math.round(CANTEEN.bill + CANTEEN.perSecond * (time - CLOSES_IN.early)));
  run(late, WIN_PAUSE + 0.2);
  assert.equal(late.state.day, 2, 'the canteen still counts: on to the next day');
  assert.equal(late.state.level.closed, false);
});

// One step from dinner, `late` seconds after the mess shut, with `score` points
// once the step itself is counted.
function lateDinner(late, score) {
  const game = createGame({ seed: 5 });
  emptyBoard(game);
  game.start();
  run(game, CLOSES_IN.early + 0.1);
  const { state } = game;
  Object.assign(state.player, { row: 1, fromRow: 1 });
  Object.assign(state, { furthest: 0, score, clock: state.level.closesAt + late });
  game.move(0, -1);
  return state;
}

test('the canteen bill starts at 40 and grows 4 points a second', () => {
  for (const [late, bill] of [[0, 40], [5, 60], [15, 100], [19.9, 120]]) {
    const { score, meal } = lateDinner(late, 500);
    assert.deepEqual([meal.place, meal.bonus, score], ['canteen', -bill, 500 - bill], `${late} s late`);
  }
});

test('the bill never takes more than the student has', () => {
  for (const had of [25, 0]) {
    const { score, meal } = lateDinner(5, had);
    assert.equal(score, 0);
    assert.equal(meal.bonus, had ? -had : 0);
  }
});

// A day with nothing to hit, left standing until the mess has been shut for
// `late` seconds.
function waitInTheCold(late, setUp = () => {}) {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => events.push({ type, data }) });
  emptyBoard(game);
  game.start();
  setUp(game.state);
  run(game, CLOSES_IN.early + late);
  return { game, state: game.state, of: (type) => events.filter((e) => e.type === type).map((e) => e.data) };
}

test('when the canteen shuts too, it costs a life and the next day starts', () => {
  const open = waitInTheCold(CANTEEN.opensFor - 0.5);
  assert.deepEqual([open.state.mode, open.state.day, open.state.lives], ['play', 1, LIVES]);
  assert.equal(secondsLeft(open.state), 1);

  const { game, state, of } = waitInTheCold(CANTEEN.opensFor + 0.5, (s) => (s.score = 70));
  assert.deepEqual([state.mode, state.day, state.lives, state.score], ['ready', 2, LIVES - 1, 70]);
  assert.deepEqual([state.clock, state.level.closed, state.player.row], [0, false, START.row]);
  assert.equal(of('hungry').length, 1);
  assert.equal(of('hungry')[0].place, 'hungry');
  assert.ok(Math.abs(of('hungry')[0].time - CLOSES_IN.early - CANTEEN.opensFor) < 0.05);
  assert.equal(of('arrive').length, 0);
  assert.equal(of('toast').at(-1)[0].id, 'hungry');
  assert.equal(of('day').at(-1).lives, LIVES - 1);
  // The new day has its own countdown, for the mess.
  assert.equal(secondsLeft(state), CLOSES_IN.early);
  emptyBoard(game);
  game.move(0, -1);
  assert.equal(state.mode, 'play');
});

test('a hungry night on the last life ends the run', () => {
  const { state, of } = waitInTheCold(CANTEEN.opensFor + 0.5, (s) => (s.lives = 1));
  assert.deepEqual([state.mode, state.lives, state.day], ['over', 0, 1]);
  assert.equal(of('hungry').length, 0, 'the last day is not a finished night');
  assert.equal(t(of('over')[0].text), 'The canteen shut. You went to bed hungry. You reached day 1 with 0 points. CGPA: 4.0.');
});

test('the last seconds count down twice: for the mess, then for the canteen', () => {
  const { of } = waitInTheCold(CANTEEN.opensFor + 0.5);
  assert.deepEqual(of('soon'), [SOON, SOON]);
  assert.deepEqual(of('tick'), [5, 4, 3, 2, 1, 5, 4, 3, 2, 1]);
});

test('a night that ends while the student lies flat starts the next day standing up', () => {
  const { game, state } = waitInTheCold(CANTEEN.opensFor - 0.5);
  Object.assign(state, { hurt: 5, hurtAt: { col: 7, row: 20, face: 0 } });
  run(game, 1);
  assert.deepEqual([state.day, state.hurt, state.hurtAt], [2, 0, null]);
  emptyBoard(game);
  game.move(0, -1);
  assert.equal(state.player.row, START.row - 1);
});

test('pausing stops the canteen closing too', () => {
  const { game, state } = waitInTheCold(5);
  const left = secondsLeft(state);
  game.pause();
  run(game, 60);
  assert.deepEqual([secondsLeft(state), state.day, state.lives], [left, 1, LIVES]);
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

test('cold coffee protects a rush through breakfast hops until its effect expires', () => {
  const game = createGame({ seed: 5, day: 3 });
  Object.assign(game.state, { mode: 'won', wait: 0 });
  game.step(1 / 60);
  assert.equal(game.state.level.morning, true);
  emptyBoard(game);
  game.state.level.lanes[ROWS - 2] = { type: 'grass', trees: [], blocks: [], tufts: [], snacks: [{ col: START.col, kind: 'coffee' }] };
  game.state.rush = { streak: 5, mult: 2, at: 0 };
  game.start();
  game.move(0, -1);
  stepFrames(game, 7);
  assert.equal(game.state.rush.at + RUSH_GAP, game.state.clock + SNACKS.coffee.seconds);
  run(game, RUSH_GAP + 0.2);
  assert.equal(game.state.rush.mult, 2);
  assert.equal(rushMeter(game.state.rush, game.state.clock).coffee > 0, true);
  game.move(0, -1);
  stepFrames(game, 7);
  assert.equal(rushMeter(game.state.rush, game.state.clock).coffee > 0, true, 'an interpolated hop keeps the original coffee deadline');
  run(game, game.state.rush.at + RUSH_GAP - game.state.clock + 0.1);
  assert.equal(game.state.rush.mult, 1, 'rush ends once the coffee effect and gap have both passed');
});

test('cold coffee does not preserve a rush that did not exist when it was collected', () => {
  const game = snackGame('coffee');
  game.state.furthest = START.row - 1;
  game.start();
  game.move(0, -1);
  stepFrames(game, 7);
  assert.equal(game.state.rush.streak, 0);
  run(game, RUSH_GAP + 0.1);
  assert.equal(game.state.rush.streak, 0, 'waiting does not start a rush');
  assert.equal(rushMeter(game.state.rush, game.state.clock), null);
});

test('a hit ends a rush while cold coffee is active', () => {
  const game = snackGame('coffee');
  game.state.rush = { streak: 5, mult: 2, at: 0 };
  game.start();
  game.move(0, -1);
  stepFrames(game, 7);
  assert.equal(rushMeter(game.state.rush, game.state.clock).coffee > 0, true);
  const row = game.state.player.row - 1;
  game.state.level.lanes[row] = { type: 'path', kind: 'monkey', dir: 1, speed: 0, ents: [{ x: START.col, len: 0.8, phase: 0 }], tufts: [] };
  game.move(0, -1);
  run(game, 0.2);
  assert.ok(game.state.card, 'the monkey still steals the card');
  assert.equal(game.state.lives, LIVES - 1);
  assert.equal(game.state.rush.mult, 1);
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

function listen(seed = 42) {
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

test('a monkey steals the ID card, stepping on it picks it up, and without it the mess sends you to the canteen', () => {
  const { game, of } = listen(7);
  emptyBoard(game);
  const pathRow = game.state.level.lanes.findIndex((l) => l.type === 'path');
  for (let i = 0; i < START.row - pathRow; i++) {
    game.move(0, -1);
    run(game, 0.2);
  }
  const lane = game.state.level.lanes[pathRow];
  Object.assign(lane, { kind: 'monkey', dir: 1, speed: 0, ents: [{ x: START.col, len: 0.8, phase: 0 }] });
  game.step(1 / 60);

  assert.equal(game.state.lives, LIVES - 1);
  assert.ok(game.state.card, 'card was dropped');
  assert.equal(of('card').length, 1);

  // Wait out hurt time, then walk to the dropped card and pick it up.
  run(game, HURT_TIME + 0.1);
  emptyBoard(game);
  for (const l of game.state.level.lanes) if (l.blocks) l.blocks = [];
  const { col, row } = game.state.card;
  for (let i = 0; i < COLS && game.state.player.col !== col; i++) {
    game.move(Math.sign(col - game.state.player.col), 0);
    run(game, 0.2);
  }
  for (let i = 0; i < ROWS && game.state.player.row !== row; i++) {
    game.move(0, Math.sign(row - game.state.player.row));
    run(game, 0.2);
  }
  assert.equal(game.state.card, null, 'card picked up');
  assert.equal(of('card').at(-1), null);
});

test('arriving at the mess without the ID card falls back to the canteen, unless already closed', () => {
  const { game } = listen(7);
  emptyBoard(game);
  game.state.card = { col: 1, row: 10 };
  walkToTheTop(game);
  assert.equal(game.state.meal.place, 'canteen');
  assert.equal(game.state.meal.noId, true);

  // If the mess already closed, the reason is 'late' (closing comes first).
  const late = listen(7).game;
  emptyBoard(late);
  late.state.card = { col: 1, row: 10 };
  late.state.level.closed = true;
  walkToTheTop(late);
  assert.equal(late.state.meal.place, 'canteen');
  assert.equal(late.state.meal.noId, undefined);
});

test('turned away for the ID card before the mess shuts, the canteen costs the plain bill', () => {
  const { game } = listen(7);
  emptyBoard(game);
  game.state.card = { col: 1, row: 10 };
  walkToTheTop(game);
  assert.ok(game.state.clock < game.state.level.closesAt, 'still before closing');
  assert.equal(game.state.meal.bonus, -CANTEEN.bill);
});

test('second monkey, closed mess, too little time, and non-monkey hits do not steal; new day and restart restore card', () => {
  const { game } = listen(7);
  const clearAll = () => {
    emptyBoard(game);
    for (const l of game.state.level.lanes) if (l.blocks) l.blocks = [];
  };
  clearAll();
  const pathRow = game.state.level.lanes.findIndex((l) => l.type === 'path');
  const hitByMonkey = () => {
    const lane = game.state.level.lanes[pathRow];
    for (let i = 0; i < ROWS && game.state.player.row > pathRow; i++) {
      game.move(0, -1);
      run(game, 0.2);
    }
    Object.assign(lane, { kind: 'monkey', dir: 1, speed: 0, ents: [{ x: game.state.player.col, len: 0.8, phase: 0 }] });
    game.step(1 / 60);
    run(game, HURT_TIME + 0.1);
    clearAll();
  };

  // First hit steals card; second hit with card already gone keeps existing drop.
  hitByMonkey();
  const first = { ...game.state.card };
  assert.ok(first);
  hitByMonkey();
  assert.deepEqual(game.state.card, first);

  // Next day restores the card.
  walkToTheTop(game);
  run(game, WIN_PAUSE + 0.2);
  assert.equal(game.state.card, null);

  // Too little time left: monkey does not steal.
  clearAll();
  game.move(0, -1);
  game.state.clock = game.state.level.closesAt - 0.5;
  hitByMonkey();
  assert.equal(game.state.card, null);

  // Restart restores the card even if it was missing.
  game.state.card = { col: 2, row: 6 };
  game.restart();
  assert.equal(game.state.card, null);
});

test('ID card drop is deterministic for the same seed and moves', () => {
  const play = () => {
    const { game } = listen(19);
    emptyBoard(game);
    const pathRow = game.state.level.lanes.findIndex((l) => l.type === 'path');
    for (let i = 0; i < START.row - pathRow; i++) {
      game.move(0, -1);
      run(game, 0.2);
    }
    Object.assign(game.state.level.lanes[pathRow], { kind: 'monkey', dir: 1, speed: 0, ents: [{ x: START.col, len: 0.8, phase: 0 }] });
    game.step(1 / 60);
    return game.state.card;
  };
  assert.deepEqual(play(), play());
});
