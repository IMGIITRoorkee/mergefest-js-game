import test from 'node:test';
import assert from 'node:assert/strict';
import { createNightSound } from '../src/audio/night.js';

function fakeCtx() {
  const log = { started: 0, stopped: 0 };
  const param = () => ({
    value: 0,
    setTargetAtTime() {},
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const node = () => ({
    gain: param(),
    frequency: param(),
    connect() {},
    start() { log.started++; },
    stop() { log.stopped++; },
  });
  return {
    log,
    currentTime: 0,
    sampleRate: 8000,
    createGain: node,
    createOscillator: node,
    createBufferSource: node,
    createBiquadFilter: node,
    createBuffer: (channels, length) => ({ getChannelData: () => new Float32Array(length) }),
  };
}

function make() {
  const ctx = fakeCtx();
  const timers = { set: 0, cleared: 0 };
  const night = createNightSound(() => ({ ctx, out: {} }), {
    setInterval: () => ++timers.set,
    clearInterval: () => { timers.cleared++; },
  });
  return { ctx, timers, night };
}

test('a night without an event is silent', () => {
  const { ctx, night } = make();
  night.setActive(true);
  night.setEvent(null);
  assert.equal(night.playing, false);
  assert.equal(ctx.log.started, 0);
});

test('each event has its own sound', () => {
  for (const id of ['rain', 'powercut', 'fog', 'thomso']) {
    const { night } = make();
    night.setActive(true);
    night.setEvent(id);
    assert.equal(night.playing, true, id);
  }
});

test('nothing plays until the game is active', () => {
  const { night } = make();
  night.setEvent('rain');
  assert.equal(night.playing, false);
  night.setActive(true);
  assert.equal(night.playing, true);
});

test('it stops when paused, hidden or muted, and comes back', () => {
  const { night } = make();
  night.setActive(true);
  night.setEvent('powercut');
  night.setActive(false);
  assert.equal(night.playing, false);
  night.setActive(true);
  assert.equal(night.playing, true);
});

test('game over silences it, and a new run can start it again', () => {
  const { night } = make();
  night.setActive(true);
  night.setEvent('fog');
  night.setEvent(null);
  assert.equal(night.playing, false);
  night.setEvent('rain');
  assert.equal(night.playing, true);
});

test('the same night again keeps playing without a restart', () => {
  const { ctx, night } = make();
  night.setActive(true);
  night.setEvent('rain');
  const started = ctx.log.started;
  night.setEvent('rain');
  night.setActive(true);
  assert.equal(ctx.log.started, started);
});

test('the next day swaps the sound and stops the old one', () => {
  const { ctx, night } = make();
  night.setActive(true);
  night.setEvent('rain');
  const started = ctx.log.started;
  night.setEvent('powercut');
  assert.equal(night.playing, true);
  assert.ok(ctx.log.started > started);
  assert.ok(ctx.log.stopped >= 1);
});

test('the Thomso timer stops with the sound', () => {
  const { timers, night } = make();
  night.setActive(true);
  night.setEvent('thomso');
  assert.equal(timers.set, 1);
  night.setActive(false);
  assert.equal(timers.cleared, 1);
});

test('it waits for the audio context to exist', () => {
  const ctx = fakeCtx();
  let audio = null;
  const night = createNightSound(() => audio, { setInterval: () => 1, clearInterval() {} });
  night.setActive(true);
  night.setEvent('rain');
  assert.equal(night.playing, false);
  audio = { ctx, out: {} };
  night.setActive(true);
  assert.equal(night.playing, true);
});

test('it never uses Math.random', () => {
  const original = Math.random;
  let calls = 0;
  Math.random = () => { calls++; return 0.5; };
  try {
    const { night } = make();
    night.setActive(true);
    for (const id of ['rain', 'powercut', 'fog', 'thomso']) night.setEvent(id);
  } finally {
    Math.random = original;
  }
  assert.equal(calls, 0);
});
