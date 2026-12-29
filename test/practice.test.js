import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { inspect, describe, turns } from '../src/game/practice.js';
import { START, HOLD_STEP } from '../src/game/config.js';
import { hitAt } from '../src/game/level.js';
import { startPractice } from '../src/practice.js';
import english from '../src/i18n/en.js';
import { t } from '../src/i18n/t.js';
import { createCuePicker } from '../src/audio/cue.js';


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

// Practice mode on seed 42, with what it says and a key to press.
function practise(context) {
  globalThis.document = { createElement: element };
  context.after(() => delete globalThis.document);
  const heard = [];
  const view = { canvas: element(), practice: element(), live: element(), hideToast() {}, announce() {} };
  const announcer = { handle: (type, words) => heard.push(t(words)), stop() {} };
  const practice = startPractice(view, announcer, createGame, 42, english, () => {}, () => {});
  const press = (code) => practice.walk.onkeydown({ code, preventDefault() {}, stopPropagation() {} });
  return { state: practice.state, heard, press };
}

test('practice has no cycle stand, since nothing would say where it is', (context) => {
  assert.ok(createGame({ seed: 42 }).state.level.cycleStand);
  assert.equal(practise(context).state.level.cycleStand, null);
});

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

test('practice plays the right sounds for a step, a hit, snacks, dogs, directional traffic, and reaching the mess', (context) => {
  const timers = [];
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  globalThis.setTimeout = (fn) => {
    timers.push(fn);
    return timers.length;
  };
  globalThis.clearTimeout = (id) => {
    timers[id - 1] = null;
  };
  globalThis.document = { createElement: element, hidden: false };
  context.after(() => {
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
    delete globalThis.document;
  });

  const played = [];
  let silenced = 0;
  let unlocked = 0;
  let now = 1000;
  const cues = createCuePicker({ now: () => (now += 2000) });
  const synth = {
    play: (cue, dir) => played.push(dir === undefined ? [cue] : [cue, dir]),
    silence: () => { silenced += 1; },
  };
  const view = { canvas: element(), practice: element(), live: element(), hideToast() {}, announce() {} };
  const announcer = { handle() {}, stop() {} };
  const practice = startPractice(view, announcer, createGame, 42, english, () => {}, () => {}, null, { 
    cues, 
    synth,
    unlock: () => { unlocked += 1; },
  });
  const press = (code) => {
    practice.walk.onkeydown({ code, preventDefault() {}, stopPropagation() {} });
    while (timers.length) timers.shift()?.();
  };

    for (let r = 1; r < practice.state.level.lanes.length; r++) {
    practice.state.level.lanes[r] = { type: 'grass', area: 'campus', ents: [], snacks: [], trees: [], blocks: [] };
  }
  Object.assign(practice.state.player, { row: 3, col: START.col, fromRow: 3, fromCol: START.col });


  // 1. Ordinary step
  played.length = 0;
  press('ArrowUp');
  assert.equal(unlocked, 2);
  assert.deepEqual(played, [['hop']]);

  // 2. Snack pickup
  played.length = 0;
  practice.state.level.lanes[1].snacks = [{ col: practice.state.player.col, kind: 'samosa' }];
  press('ArrowUp');
  assert.deepEqual(played, [['hop'], ['crunch']]);

  // 3. Directional traffic warning
  played.length = 0;
  Object.assign(practice.state.player, { row: 3, fromRow: 3 });
  const roadRow = 2;
  Object.assign(practice.state.level.lanes[roadRow], {
    type: 'road',
    kind: 'cycle',
    dir: -1,
    speed: 4,
    ents: [{ x: practice.state.player.col + 4, len: 1, phase: 0, look: 0 }],
  });
  press('Space');
  assert.deepEqual(played, [['bell', -1]]);

  // 4. Waking dog barks
  played.length = 0;
  Object.assign(practice.state.player, { row: 3, col: START.col, fromRow: 3, fromCol: START.col });
  practice.state.level.lanes[2] = { type: 'grass', area: 'campus', ents: [], snacks: [], trees: [], blocks: [] };
  practice.state.level.lanes[1] = {
    type: 'track',
    kind: 'dog',
    dir: 1,
    speed: 1,
    ents: [],
    nap: { sleeping: true, timer: 0.01 },
  };
  press('Space');
  assert.deepEqual(played, [['bark']]);

  // 5. Hit by vehicle + waking dog in the same turn (no pile-up: only hop + highest-priority hit)
  played.length = 0;
  practice.state.level.lanes[2] = {
    type: 'road',
    kind: 'rickshaw',
    dir: 1,
    speed: 0,
    ents: [{ x: START.col - 0.5, len: 2, phase: 0, look: 0 }],
  };
  practice.state.level.lanes[1].nap = { sleeping: true, timer: 0.01 };
  press('ArrowUp');
  assert.deepEqual(played, [['hop'], ['hit']]);

  // 5b. Cricket ball warning + tick in the same turn (ball priority 4 beats tick priority 1)
  played.length = 0;
  Object.assign(practice.state.player, { row: 3, col: START.col, fromRow: 3, fromCol: START.col });
  practice.state.level.lanes[2] = {
    type: 'grass',
    area: 'campus',
    ents: [],
    snacks: [],
    trees: [],
    blocks: [],
    match: { time: 3.95, warning: false, shift: 0 },
  };
  practice.state.level.lanes[1] = { type: 'grass', area: 'campus', ents: [], snacks: [], trees: [], blocks: [] };
  practice.state.clock = Math.ceil(practice.state.clock) - 0.01;
  press('Space');
  assert.deepEqual(played, [['ball']]);

  // 6. Reaching the mess
  played.length = 0;
  practice.state.safe = 0;
  for (let r = 1; r < practice.state.level.lanes.length; r++) {
    practice.state.level.lanes[r] = { type: 'grass', area: 'campus', ents: [], snacks: [], trees: [], blocks: [] };
  }
  Object.assign(practice.state.player, { row: 1, col: START.col, fromRow: 1, fromCol: START.col });
  press('ArrowUp');
  assert.deepEqual(played, [['hop'], ['messBell']]);

  // 7. Leaving practice silences audio
  press('KeyQ');
  assert.ok(silenced >= 1);
});
