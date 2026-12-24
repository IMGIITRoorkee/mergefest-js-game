import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { inspect, describe, turns } from '../src/game/practice.js';
import { COLS, LIVES, ROWS, START, HOLD_STEP } from '../src/game/config.js';
import { hitAt, isBlocked, isPuddle, SIDES } from '../src/game/level.js';
import { startPractice } from '../src/practice.js';
import { KINDS } from '../src/game/kinds.js';
import { createRng } from '../src/engine/rng.js';
import english, { practiceWords } from '../src/i18n/en.js';
import hi from '../src/i18n/hi.js';
import { t } from '../src/i18n/t.js';
import { createAnnouncer } from '../src/ui/announcer.js';

function start() {
  const game = createGame({ seed: 42 });
  game.start();
  return { state: game.state, turn: turns(game) };
}

test('three waits at the first road open a gap on seed 42', () => {
  const { state, turn } = start();
  turn(-1, 0);
  turn(0, -1);
  const north = () => inspect(state, 0, -1).at(-1);
  assert.equal(north().id, 'danger');
  const lane = state.level.lanes[22];
  const before = lane.ents[0].x;
  for (let i = 0; i < 3; i++) turn(0, 0);
  assert.notEqual(lane.ents[0].x, before);
  assert.ok(Math.abs(state.clock - 5 * HOLD_STEP) < 1e-9);
  assert.deepEqual(north(), { id: 'incoming', kind: 'rickshaw', dir: -1, turns: 30 });
  turn(0, -1);
  assert.equal(state.player.row, 22);
  assert.equal(state.lives, 3);
});

test('waiting can cost a life even with both endpoints clear', () => {
  const { state, turn } = start();
  const lane = state.level.lanes[START.row];
  const { col } = START;
  Object.assign(lane, { kind: 'cycle', dir: 1, speed: 20, ents: [{ x: col - 2, len: 1, phase: 0 }] });
  assert.equal(hitAt(lane, col), null);
  assert.equal(inspect(state, 0, 0)[0].id, 'danger');
  turn(0, 0);
  assert.equal(hitAt(lane, col), null);
  assert.equal(state.lives, 2);
  assert.equal(describe(state).find(m => m.id === 'protection').turns, 6);
  for (let i = 0; i < 6; i++) turn(0, 0);
  assert.equal(state.lives, 2);
  assert.equal(state.safe, 0);
});

test('the tile being left can cause a hit before the hop reaches the next lane', () => {
  const { state, turn } = start();
  turn(-1, 0);
  const lane = state.level.lanes[START.row];
  Object.assign(lane, { kind: 'dog', dir: 1, speed: 3, ents: [{ x: 5.27, len: 1, phase: 0 }],
    nap: { sleeping: true, timer: 1 / 60 } });
  assert.equal(inspect(state, 0, -1)[0].id, 'danger');
  assert.equal(lane.nap.sleeping, true);
  turn(0, -1);
  assert.equal(state.lives, 2);
  assert.equal(state.player.col, START.col);
  assert.equal(state.player.row, START.row);
  turn(-1, 0);
  assert.equal(state.player.col, START.col - 1);
});

test('inspecting, including across nap transitions, cannot change state or future draws', () => {
  const a = start();
  const b = start();
  a.state.player.row = b.state.player.row = 6;
  a.state.safe = b.state.safe = 20;
  for (let i = 0; i < 85; i++) {
    const lane = a.state.level.lanes[5];
    const before = structuredClone(a.state);
    inspect(a.state, 0, -1);
    describe(a.state, true);
    assert.deepEqual(a.state, before);
    a.turn(0, 0);
    b.turn(0, 0);
    assert.deepEqual(lane.nap, b.state.level.lanes[5].nap);
  }
  assert.deepEqual(a.state, b.state);
});

test('arrival ends practice on day one even after closing', () => {
  for (const late of [false, true]) {
    const { state, turn } = start();
    if (late) while (!state.level.closed) turn(0, 0);
    state.player.row = 1;
    turn(0, -1);
    assert.equal(state.meal.place, late ? 'canteen' : 'mess');
    assert.equal(state.player.hop, 1);
    const done = structuredClone(state);
    for (let i = 0; i < 30; i++) turn(0, 0);
    assert.deepEqual(state, done);
  }
});

test('a monkey takes the ID card in a run but never in practice', () => {
  for (const practice of [false, true]) {
    const { state, turn } = start();
    state.practice = practice;
    Object.assign(state.level.lanes[START.row], { kind: 'monkey', dir: 1, speed: 0, ents: [{ x: START.col, len: 1, phase: 0 }] });
    turn(0, 0);
    assert.equal(state.lives, 2);
    assert.equal(state.card === null, practice);
  }
});

// Just enough of the page for startPractice: elements that take whatever is done to them.
function element() {
  return { style: {}, setAttribute() {}, append() {}, before() {}, focus() {}, replaceWith() {} };
}

// This seed has rain, Thomso night, a clear day, a power cut and fog on days 2 to 6.
const EVENTS = 35982;

// Practice mode, with what it says and a key to press.
function practise(context, seed = 42) {
  globalThis.document = { createElement: element };
  context.after(() => delete globalThis.document);
  const heard = [];
  const view = { canvas: element(), practice: element(), live: element(), hideToast() {}, announce() {} };
  const announcer = { handle: (type, words) => heard.push(t(words)), stop() {} };
  const practice = startPractice(view, announcer, createGame, seed, english, () => {}, () => {});
  const press = (code, shiftKey) => practice.walk.onkeydown({ code, shiftKey, preventDefault() {}, stopPropagation() {} });
  practice.repeat();
  return { get state() { return practice.state; }, heard, press };
}

test('practice says the canteen bill', (context) => {
  const { state, heard, press } = practise(context);
  state.card = { col: 1, row: 10 }; // turned away from the mess: the canteen
  state.level.lanes[1].trees = [];
  state.level.lanes[1].blocks = [];
  Object.assign(state.player, { row: 1, col: START.col, fromRow: 1, fromCol: START.col });
  press('ArrowUp');
  assert.match(heard.at(-1), /^No ID, no entry\. Canteen reached\. Dinner: .*\. Bill: 40 points\./);
});

test('practice ends when the canteen shuts, and says why', (context) => {
  const { state, heard, press } = practise(context);
  while (state.mode === 'play') press('Space');
  assert.equal(state.day, 1);
  assert.match(heard.at(-1), /^The canteen shut\. You went to bed hungry\. .*Practice over\./);
});

test('practice says which meal it is on reaching the mess', (context) => {
  const { state, heard, press } = practise(context);
  state.level.lanes[1].trees = [];
  state.level.lanes[1].blocks = [];
  Object.assign(state.player, { row: 1, col: START.col, fromRow: 1, fromCol: START.col });
  press('ArrowUp');
  assert.match(heard.at(-1), /^Mess reached\. Dinner: /);
});

// Puts the student one open step below the mess.
function nearMess(state) {
  Object.assign(state.level.lanes[1], { trees: [], blocks: [] });
  Object.assign(state.player, { row: 1, col: START.col, fromRow: 1, fromCol: START.col });
}

const ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowLeft', 'ArrowDown']; // in the order of SIDES

// Plays a day through to its end with keys, by looking only one turn ahead.
// Returns the keys.
function playDay(run) {
  const { state } = run;
  const { lanes } = state.level;
  // Steps to the mess from every tile, round trees and buildings.
  const steps = Array(ROWS * COLS).fill(Infinity);
  const queue = Array.from({ length: COLS }, (_, col) => [col, 0]);
  for (const [col] of queue) steps[col] = 0;
  for (const [col, row] of queue) {
    for (const [dc, dr] of SIDES) {
      const [c, r] = [col + dc, row + dr];
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS || isBlocked(lanes[r], c) || steps[r * COLS + c] < Infinity) continue;
      steps[r * COLS + c] = steps[row * COLS + col] + 1;
      queue.push([c, r]);
    }
  }
  const keys = [];
  const look = (dc, dr) => inspect(state, dc, dr).at(-1);
  while (state.mode === 'play') {
    const { col, row } = state.player;
    const far = ([dc, dr]) => steps[(row + dr) * COLS + col + dc];
    const moves = SIDES.map((side, i) => ({ side, key: ARROWS[i] }))
      .filter(({ side: [dc, dr] }) => !['obstruction', 'danger'].includes(look(dc, dr).id))
      .sort((a, b) => far(a.side) - far(b.side));
    const best = moves[0] && far(moves[0].side) < steps[row * COLS + col] ? moves[0].key : null;
    const key = best || (look(0, 0).id !== 'danger' || !moves[0] ? 'Space' : moves[0].key);
    keys.push(key);
    run.press(key);
  }
  return keys;
}

test('practice opens on day 1, with its mess and closing time', (context) => {
  const { state, heard } = practise(context);
  assert.equal(state.day, 1);
  assert.match(heard[0], /^Day 1\. \w+ mess, shuts in 15 seconds\. Start at LHC\. 1 to 9 pick the day\./);
});

test('a number key picks the day, until the first move or wait', (context) => {
  for (const first of ['ArrowLeft', 'Space']) {
    const run = practise(context);
    run.press('Digit9');
    assert.equal(run.state.day, 9);
    run.press('KeyI'); // looking round is not a move
    run.press('ArrowUp', true);
    run.press('Numpad4');
    assert.deepEqual(run.state.level, createGame({ seed: 42, day: 4 }).state.level);
    assert.match(run.heard.at(-1), new RegExp(`^Day 4\\. ${run.state.level.bhawan} mess, shuts in 10 seconds\\. LHC\\. Column 8`));
    run.press(first);
    const { state } = run;
    const said = run.heard.length;
    run.press('Digit2');
    run.press('KeyN');
    assert.equal(run.state, state);
    assert.equal(run.heard.length, said);
  }
});

test('N carries on to the next day after dinner, in the mess or the canteen', (context) => {
  const run = practise(context);
  run.press('Digit3');
  for (const closed of [false, true]) {
    const { day } = run.state;
    if (closed) while (!run.state.level.closed) run.press('Space');
    nearMess(run.state);
    run.press('ArrowUp');
    assert.match(run.heard.at(-1), new RegExp(`^${closed ? 'Canteen' : 'Mess'} reached\\..* N for day ${day + 1}, Q to exit\\.$`));
    run.press('Space');
    assert.equal(run.heard.at(-1), `N for day ${day + 1}, Q to exit.`);
    run.press('Digit1'); // too late to pick
    assert.equal(run.state.day, day);
    run.press('KeyN');
    assert.equal(run.state.day, day + 1);
    assert.equal(run.state.mode, 'play');
    assert.equal(run.state.lives, LIVES);
    assert.match(run.heard.at(-1), new RegExp(`^Day ${day + 1}\\. `));
  }
});

test('there is no next day after a lost one', (context) => {
  const run = practise(context);
  while (run.state.mode === 'play') run.press('Space');
  const { state } = run;
  run.press('KeyN');
  assert.equal(run.state, state);
  assert.match(run.heard.at(-1), /Q to exit\.$/);
  assert.doesNotMatch(run.heard.at(-1), /N for day/);
});

test('days 1 to 6 can be practised one after another, with the same keys giving the same practice', (context) => {
  const run = practise(context, EVENTS);
  const keys = [];
  for (let day = 1; day <= 6; day++) {
    assert.equal(run.state.day, day);
    keys.push(...playDay(run));
    assert.ok(run.state.meal, `day ${day} ended without dinner`);
    if (day === 6) break;
    keys.push('KeyN');
    run.press('KeyN');
  }
  const again = practise(context, EVENTS);
  for (const key of keys) {
    again.press('KeyI'); // asking changes nothing
    again.press('ArrowUp', true);
    again.press(key);
  }
  assert.deepEqual(again.state, run.state);
  const news = run.heard.filter((text) => text.startsWith('Day '));
  assert.deepEqual(again.heard.filter((text) => text.startsWith('Day ')), news);
  assert.equal(news.length, 6);
});

test('each event is part of the news of its day, and fog and the dark say what they change', (context) => {
  const run = practise(context, EVENTS);
  const news = (day) => {
    run.press(`Digit${day}`);
    return run.heard.at(-1);
  };
  assert.match(news(2), /^Day 2\. Vigyan mess, shuts in 15 seconds\. It's raining\. Puddles slide you one tile on\./);
  assert.match(news(3), /^Day 3\. Rajendra mess, shuts in 10 seconds\. It's Thomso night\. Groups of students cross LBS ground both ways\./);
  assert.match(news(4), /^Day 4\. \w+ mess, shuts in 10 seconds\. LHC\./);
  assert.match(news(5), /The power has gone\. The campus is dark for sighted players/);
  assert.match(news(6), /Fog has rolled in\. Sighted players see only the rows near them clearly\. You hear the same/);
});

test('fog hides nothing, in practice or from the announcer of a run', (t) => {
  const { state } = createGame({ seed: EVENTS, day: 6 });
  const clear = { ...state, level: { ...state.level, night: null } };
  assert.equal(state.level.night, 'fog');
  for (let row = 1; row < ROWS; row++) {
    Object.assign(state.player, { row, fromRow: row });
    assert.deepEqual(describe(state, true), describe(clear, true));
  }
  // A run on that day reads out the same things with the fog gone.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const heard = [true, false].map((foggy) => {
    const writes = [];
    const announcer = createAnnouncer((text) => writes.push(text));
    const game = createGame({ seed: EVENTS, day: 6, onEvent: (type, data) => type !== 'day' && announcer.handle(type, data) });
    if (!foggy) game.state.level.night = null;
    for (let i = 0; i < 900; i++) {
      if (i % 12 === 0) game.move(0, -1);
      game.step(1 / 60);
      t.mock.timers.tick(17);
    }
    return writes.filter(Boolean);
  });
  assert.ok(heard[0].length > 3);
  assert.deepEqual(heard[0], heard[1]);
});

test('status says where the puddles are, and a step onto one says it slides', (context) => {
  const run = practise(context, EVENTS);
  run.press('Digit2');
  const { state } = run;
  const { lanes } = state.level;
  const row = lanes.findLastIndex((lane) => lane.puddles?.length);
  const cols = lanes[row].puddles.map((c) => c + 1).sort((a, b) => a - b).join(', ');
  run.press('KeyI');
  assert.ok(run.heard.at(-1).includes(`Next puddles ${START.row - row} north, columns ${cols}.`), run.heard.at(-1));

  const col = lanes[row].puddles[0];
  Object.assign(state.player, { col, row: row + 1, fromCol: col, fromRow: row + 1 });
  state.safe = 9;
  run.press('ArrowUp', true);
  assert.match(run.heard.at(-1), /Puddle, slides you one tile on\./);
  run.press('ArrowUp');
  assert.deepEqual([state.player.col, state.player.row, state.player.hop], [col, row - 1, 1], 'the slide is over');
  assert.match(run.heard.at(-1), /^Slid on a puddle\. /);
  run.press('Space');
  assert.doesNotMatch(run.heard.at(-1), /Slid/);
});

test('status says how far the Thomso crowd is, and the crowd has a name', (context) => {
  const run = practise(context, EVENTS);
  run.press('Digit3');
  const { state } = run;
  const row = state.level.lanes.findIndex((lane) => lane.kind === 'crowd');
  run.press('KeyI');
  assert.ok(run.heard.at(-1).includes(`Thomso crowd ${START.row - row} north.`));
  Object.assign(state.player, { row: row + 1, fromRow: row + 1 });
  run.press('ArrowUp', true);
  assert.match(run.heard.at(-1), /Thomso crowd from the (left|right)/);
  Object.assign(state.player, { row: row - 1, fromRow: row - 1 });
  run.press('KeyI');
  assert.doesNotMatch(run.heard.at(-1), /Thomso crowd \d+ north/);
});

// Later days bring traffic that brakes and speeds up, puddles and crowds.
test('on every day, a step is a hit exactly when practice says so, and asking changes nothing', () => {
  let slides = 0;
  let hits = 0;
  let traffic = 0;
  for (const [day, seed] of [1, 2, 3, 4, 5, 6, 9].flatMap((d) => [EVENTS, 1, 2, 3, 12].map((s) => [d, s]))) {
    const game = createGame({ seed, day });
    const { state } = game;
    state.practice = true;
    game.start();
    const turn = turns(game);
    const rng = createRng(seed + day);
    for (let i = 0; i < 100; i++) {
      state.lives = LIVES;
      if (state.mode !== 'play' || state.level.closed) break;
      if (state.safe > 0) state.safe = 0;
      const row = rng.int(1, ROWS - 1);
      const col = rng.int(0, COLS - 1);
      if (isBlocked(state.level.lanes[row], col) || isPuddle(state.level.lanes[row], col)) continue;
      Object.assign(state.player, { row, col, fromRow: row, fromCol: col, hop: 1, slide: false });
      const step = rng.pick([...SIDES, [0, 0]]);
      const before = structuredClone(state);
      const says = inspect(state, ...step);
      describe(state, true);
      assert.deepEqual(state, before);
      if (says[0].id === 'obstruction') continue;
      turn(...step);
      if (state.meal) break;
      const hit = state.lives < LIVES;
      assert.equal(says.at(-1).id === 'danger', hit, `day ${day} seed ${seed} turn ${i}`);
      hits += hit;
      slides += says.some(({ id }) => id === 'puddle');
      traffic += Boolean(state.level.lanes[row + step[1]]?.traffic);
    }
  }
  assert.ok(hits > 50 && slides > 5 && traffic > 100, `${hits} hits, ${slides} slides, ${traffic} in traffic`);
});

test('everything that moves has a name in practice, in both languages', () => {
  for (const words of [practiceWords, hi]) {
    for (const kind of Object.keys(KINDS)) assert.ok(words[`kind.${kind}`], `no name for ${kind}`);
  }
});
