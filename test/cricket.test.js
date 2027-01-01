import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDay, hasRoute, isBlocked, blockerAt, advanceLanes, hitAt } from '../src/game/level.js';
import { advanceMatch, BALL_WARNING } from '../src/game/cricket.js';
import { createGame } from '../src/game/game.js';
import { createRng } from '../src/engine/rng.js';
import en from '../src/i18n/en.js';
import hi from '../src/i18n/hi.js';
import { createCuePicker } from '../src/audio/cue.js';
import { createSynth } from '../src/audio/synth.js';
import { phrase } from '../src/ui/announcer.js';

const DT = 1 / 60;
const field = (level) => level.lanes.find((l) => l.type === 'field');
const matchSeed = Array.from({ length: 100 }, (_, i) => i + 1).find((s) => field(generateDay(1, s))?.match);
const run = (game, ticks) => { for (let i = 0; i < ticks; i++) game.step(DT); };

test('matches occur on some days, never Thomso or morning; every formation leaves a route', () => {
  let matches = 0, empty = 0, thomso = 0;
  for (let day = 1; day <= 15; day++) for (let seed = 1; seed <= 100; seed++) {
    const level = generateDay(day, seed);
    const lane = field(level);
    if (!lane) {
      assert.ok(level.lanes.every((l) => !l.match));
      continue;
    }
    if (level.night === 'thomso') { thomso++; assert.ok(!lane.match); }
    assert.ok(!field(generateDay(day, seed, true)).match);
    if (!lane.match) { empty++; continue; }
    matches++;
    assert.ok(lane.fielders.length === 2);
    for (const offset of [0, 0.25, 0.5, 1]) {
      lane.match.shift = offset;
      assert.ok(hasRoute(level.lanes), `day ${day}, seed ${seed}, offset ${offset}`);
      assert.equal(Array.from({ length: 15 }, (_, c) => isBlocked(lane, c)).filter(Boolean).length, lane.fielders.length);
      for (const snack of lane.snacks || []) assert.ok(!isBlocked(lane, snack.col));
    }
  }
  assert.ok(matches > 200 && empty > 500 && thomso > 0);
});

test('fielders stop a move like trees without costing a life, and change tiles between balls', () => {
  const events = [];
  const game = createGame({ seed: matchSeed, onEvent: (type, data) => events.push([type, data]) });
  const lane = field(game.state.level);
  const col = lane.fielders[0];
  Object.assign(game.state.player, { col, fromCol: col, row: 12, fromRow: 12 });
  assert.equal(game.move(0, -1), 'blocked');
  assert.equal(blockerAt(lane, col), 'fielder');
  assert.equal(game.state.lives, 3);
  assert.ok(events.some(([type, data]) => type === 'toast' && data[0]?.id === 'bump.fielder'));
  advanceMatch(lane, 1);
  assert.equal(blockerAt(lane, col), null);
  assert.equal(blockerAt(lane, col + 1), 'fielder');
  assert.equal(hitAt(lane, col + 1), null);
});

test('every shot has a full visible warning, stays out during it, and never wraps', () => {
  const lane = field(generateDay(1, matchSeed));
  let time = 0, calledAt = -99, calls = 0, shots = 0, wasBall = false;
  const directions = [];
  for (let i = 0; i < 60 * 25; i++) {
    time += DT;
    advanceMatch(lane, DT, () => { calledAt = time; calls++; });
    if (lane.match.warning) assert.equal(lane.ents.length, 0);
    if (lane.ents.length && !wasBall) {
      shots++;
      directions.push(lane.ents[0].x < 7 ? 1 : -1);
      assert.ok(time - calledAt >= BALL_WARNING - DT - 1e-9);
    }
    wasBall = !!lane.ents.length;
    if (wasBall) {
      assert.ok(lane.ents[0].x >= 1.3 && lane.ents[0].x <= 13.3, 'ball stays between the players');
      assert.ok(time - calledAt < BALL_WARNING + 1.4);
    }
  }
  assert.equal(calls, 3);
  assert.equal(shots, 3);
  assert.deepEqual(directions, [1, -1, 1]);
});

test('a real ball hit has its own message; stepping off the field during the warning avoids it', () => {
  for (const leave of [false, true]) {
    const events = [];
    const game = createGame({ seed: matchSeed, onEvent: (type, data) => events.push([type, data]) });
    // Keep the real field schedule; remove traffic in its neighbours.
    game.state.level.lanes[10].ents = [];
    game.state.level.lanes[12].ents = [];
    Object.assign(game.state.player, { col: 7, fromCol: 7, row: 11, fromRow: 11 });
    game.start();
    run(game, 241);
    assert.ok(events.some(([type]) => type === 'ball'));
    if (leave) game.move(0, -1);
    run(game, 150);
    assert.equal(game.state.lives, leave ? 3 : 2);
    if (!leave) {
      assert.ok(events.some(([type, data]) => type === 'hit' && data === 'ball'));
      assert.ok(events.some(([type, data]) => type === 'toast' && data[0]?.id === 'hit.ball'));
    }
  }
});

test('ready, pause and countdown freeze cricket; replaying seed and moves repeats state and events', () => {
  const make = () => {
    const events = [];
    return { game: createGame({ seed: matchSeed, onEvent: (...event) => events.push(event) }), events };
  };
  const a = make(), b = make();
  for (const { game } of [a, b]) {
    const lane = field(game.state.level);
    run(game, 600);
    assert.equal(lane.match.time, 0);
    game.start();
    run(game, 250);
    game.pause();
    const frozen = structuredClone(lane);
    run(game, 120);
    game.resume();
    run(game, 60);
    assert.deepEqual(lane, frozen);
    run(game, 130);
    for (let i = 0; i < 200; i++) { if (i % 20 === 0) game.move(i % 40 ? -1 : 1, 0); game.step(DT); }
  }
  assert.deepEqual(a.game.state, b.game.state);
  assert.deepEqual(a.events, b.events);
});

test('match simulation consumes no random draws from the traffic stream', () => {
  const a = generateDay(1, matchSeed), b = structuredClone(a);
  delete field(b).match;
  delete field(b).fielders;
  const ar = createRng(42), br = createRng(42);
  for (let i = 0; i < 1200; i++) {
    advanceLanes(a.lanes, DT, ar);
    advanceLanes(b.lanes, DT, br);
  }
  assert.deepEqual(a.lanes.filter((l) => l.type !== 'field'), b.lanes.filter((l) => l.type !== 'field'));
  assert.equal(ar.next(), br.next());
});

test('the warning has spoken words and an audio cue that respects mute and pause', () => {
  assert.equal(phrase('ball'), 'Ball!');
  for (const words of [en, hi]) {
    assert.equal(words['hit.ball'].length, 3);
    assert.equal(words['bump.fielder'].length, 3);
    assert.ok(words['say.ball']);
  }
  const picker = createCuePicker();
  const state = { mode: 'play', paused: false };
  assert.equal(picker.pick('ball', undefined, state), 'ball');
  assert.equal(picker.pick('ball', undefined, { ...state, paused: true }), null);
  assert.equal(picker.pick('ball', undefined, state, true), null);
  picker.setMuted(true);
  assert.equal(picker.pick('ball', undefined, state), null);
});


test('the ball cue whistles without speaking over the announcer', (t) => {
  let tones = 0;
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const node = () => ({ gain: param, frequency: param, connect: (to) => to, start: () => tones++, stop() {} });
  class FakeAudio {
    state = 'running'; sampleRate = 100; currentTime = 0;
    createBuffer = (_, n) => ({ getChannelData: () => new Float32Array(n) });
    createBufferSource = node; createGain = node; createOscillator = node;
  }
  globalThis.window = { AudioContext: FakeAudio, speechSynthesis: { speak() { assert.fail('duplicate speech'); } } };
  t.after(() => delete globalThis.window);
  const synth = createSynth();
  synth.unlock();
  tones = 0;
  synth.play('ball');
  assert.ok(tones > 0);
});
