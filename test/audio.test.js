import test from 'node:test';
import assert from 'node:assert/strict';
import { createCuePicker, COOLDOWNS } from '../src/audio/cue.js';
import { createGame } from '../src/game/game.js';
import { ROWS, START, CLOSES_IN } from '../src/game/config.js';

const playState = { mode: 'play', paused: false };

test('cue picker maps each game event to a distinct sound cue', () => {
  let now = 1000;
  const cues = createCuePicker({ now: () => (now += 2000) });

  assert.equal(cues.pick('hop', undefined, playState), 'hop');
  for (const kind of ['cycle', 'rickshaw', 'buggy', 'scooter']) {
    assert.equal(cues.pick('traffic', { kind }, playState), kind === 'cycle' ? 'bell' : 'horn');
    assert.equal(cues.pick('hit', kind, playState), 'hit');
  }
  assert.equal(cues.pick('hit', 'dog', playState), 'bark');
  assert.equal(cues.pick('hit', 'monkey', playState), 'monkey');
  assert.equal(cues.pick('hit', 'jogger', playState), 'hit');
  assert.equal(cues.pick('wake', undefined, playState), 'bark');
  assert.equal(cues.pick('snack', { kind: 'samosa', points: 50 }, playState), 'crunch');
  assert.equal(cues.pick('snack', { kind: 'chai', seconds: 4 }, playState), 'chai');
  assert.equal(cues.pick('snack', { kind: 'life', lives: 3 }, playState), 'life');
  assert.equal(cues.pick('rush', 2, playState), 'rush');
  assert.equal(cues.pick('tick', 5, playState), 'tick');
  assert.equal(cues.pick('thunder', undefined, playState), 'thunder');
  assert.equal(cues.pick('closed', undefined, playState), 'closed');
  assert.equal(cues.pick('hungry', { time: 35 }, playState), 'closed');
  assert.equal(cues.pick('arrive', { place: 'mess' }, { mode: 'won', paused: false }), 'messBell');
  assert.equal(cues.pick('arrive', { place: 'canteen' }, { mode: 'won', paused: false }), 'canteenSizzle');
  assert.equal(cues.pick('over', {}, { mode: 'over', paused: false }), 'over');
});

// Plays a real game up to one step onto a lane, and lists the sounds it made.
function soundsOn(lane) {
  const played = [];
  const cues = createCuePicker();
  const game = createGame({
    seed: 5,
    onEvent(type, data) {
      const cue = cues.pick(type, data, game.state);
      if (cue) played.push(cue);
    },
  });
  for (const l of game.state.level.lanes) Object.assign(l, { ents: [], snacks: [], trees: [], blocks: [], nap: null });
  Object.assign(game.state.level.lanes[ROWS - 2], lane);
  game.move(0, -1);
  for (let i = 0; i < 20; i++) game.step(1 / 60);
  return played;
}

test('each snack plays its own sound in a real game', () => {
  const eat = (kind) => soundsOn({ snacks: [{ col: START.col, kind }] });
  assert.deepEqual(eat('samosa'), ['hop', 'crunch']);
  assert.deepEqual(eat('chai'), ['hop', 'chai']);
  assert.deepEqual(eat('life'), ['hop', 'life']);
});

test('a hit plays one sound', () => {
  const by = (kind) => soundsOn({ kind, dir: 1, speed: 0, ents: [{ x: START.col, len: 1, phase: 0, look: 0 }] });
  assert.deepEqual(by('rickshaw'), ['hop', 'hit']);
  assert.deepEqual(by('cycle'), ['hop', 'hit']);
  assert.deepEqual(by('jogger'), ['hop', 'hit']);
});

test('bells and horns share a cooldown without silencing a hit', () => {
  let now = 0;
  const cues = createCuePicker({ now: () => now });
  const warn = (kind) => cues.pick('traffic', { kind }, playState);
  assert.equal(warn('cycle'), 'bell');
  now = COOLDOWNS.traffic - 1;
  assert.equal(warn('scooter'), null);
  assert.equal(cues.pick('hit', 'cycle', playState), 'hit');
  now++;
  assert.equal(warn('buggy'), 'horn');
  assert.equal(warn('cycle'), null);
});

test('silent warnings do not consume the next audible warning', () => {
  const cues = createCuePicker({ now: () => 0 });
  const warn = (state, hidden) => cues.pick('traffic', { kind: 'cycle' }, state, hidden);
  for (const mode of ['ready', 'won', 'over']) assert.equal(warn({ mode }), null);
  assert.equal(warn({ ...playState, paused: true }), null);
  assert.equal(warn(playState, true), null);
  cues.setMuted(true);
  assert.equal(warn(playState), null);
  cues.setMuted(false);
  assert.equal(warn(playState), 'bell');
});

test('nothing plays before first move, while paused, hidden, or muted', () => {
  let now = 1000;
  const cues = createCuePicker({ now: () => (now += 2000) });

  assert.equal(cues.pick('wake', undefined, { mode: 'ready', paused: false }), null);
  assert.equal(cues.pick('hop', undefined, { mode: 'play', paused: true }), null);
  assert.equal(cues.pick('hop', undefined, playState, true), null);

  cues.setMuted(true);
  assert.equal(cues.isMuted(), true);
  assert.equal(cues.pick('hop', undefined, playState, false), null);
  cues.setMuted(false);
  assert.equal(cues.pick('hop', undefined, playState, false), 'hop');
});

test('cooldowns prevent the same sound from spamming', () => {
  let now = 1000;
  const cues = createCuePicker({ now: () => now });

  assert.equal(cues.pick('hop', undefined, playState), 'hop');
  now += COOLDOWNS.hop - 10;
  assert.equal(cues.pick('hop', undefined, playState), null);
  now += 15;
  assert.equal(cues.pick('hop', undefined, playState), 'hop');
});

test('game emits hop, wake, hit, and last-5-second tick events', () => {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => events.push([type, data]) });
  for (const lane of game.state.level.lanes) {
    if (lane.ents) lane.ents = [];
    if (lane.snacks) lane.snacks = [];
    if (lane.trees) lane.trees = [];
  }
  game.state.level.lanes[ROWS - 3] = {
    type: 'track',
    kind: 'dog',
    dir: 1,
    speed: 1,
    ents: [],
    nap: { sleeping: true, timer: 0.05 },
    tufts: [],
  };
  game.state.level.lanes[5] = {
    type: 'track',
    kind: 'dog',
    dir: 1,
    speed: 1,
    ents: [],
    nap: { sleeping: true, timer: 0.05 },
    tufts: [],
  };

  game.move(0, -1);
  assert.ok(events.some(([t]) => t === 'hop'));

  for (let t = 0; t < CLOSES_IN.early; t += 1 / 60) game.step(1 / 60);

  const wakes = events.filter(([t]) => t === 'wake');
  assert.equal(wakes.length > 0, true);
  // Only the nearby dog lane (ROWS - 3) should wake-bark, not row 5.
  const farOnly = createGame({ seed: 5, onEvent: (t) => t === 'wake' && farWakes.push(t) });
  const farWakes = [];
  for (const lane of farOnly.state.level.lanes) {
    if (lane.ents) lane.ents = [];
    if (lane.nap) delete lane.nap;
  }
  farOnly.state.level.lanes[5] = {
    type: 'track',
    kind: 'dog',
    dir: 1,
    speed: 1,
    ents: [],
    nap: { sleeping: true, timer: 0.05 },
    tufts: [],
  };
  farOnly.move(0, -1);
  farOnly.step(0.1);
  assert.equal(farWakes.length, 0);
  const ticks = events.filter(([t]) => t === 'tick').map(([, d]) => d);
  assert.deepEqual(ticks, [5, 4, 3, 2, 1]);
  assert.ok(events.some(([t]) => t === 'closed'));
});
