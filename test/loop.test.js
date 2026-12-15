import test from 'node:test';
import assert from 'node:assert/strict';
import { startLoop } from '../src/engine/loop.js';

function fakeFrames(t) {
  const frames = new Map();
  let id = 0;
  globalThis.requestAnimationFrame = (fn) => {
    frames.set(id, fn);
    return id++;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  return (now) => {
    const callbacks = [...frames.values()];
    frames.clear();
    for (const fn of callbacks) fn(now);
    return callbacks.length;
  };
}

test('restarting the loop skips stopped time and schedules only one frame', (t) => {
  const frame = fakeFrames(t);
  const steps = [];
  let draws = 0;
  const loop = startLoop({ step: (dt) => steps.push(dt), draw: () => draws++ });
  frame(0);
  frame(20);
  assert.deepEqual(steps, [1 / 60]);

  loop.stop();
  assert.equal(frame(1000), 0);
  assert.equal(draws, 2);
  loop.start();
  loop.start();
  assert.equal(frame(5000), 1);
  assert.equal(steps.length, 1);
  frame(5020);
  assert.deepEqual(steps, [1 / 60, 1 / 60]);
  assert.equal(draws, 4);
  loop.stop();
});

test('stopping during a step draws the final state without queuing another frame', (t) => {
  const frame = fakeFrames(t);
  let steps = 0;
  const draws = [];
  const loop = startLoop({
    step() {
      steps++;
      loop.stop();
    },
    draw: () => draws.push(steps),
  });
  frame(10);
  frame(110);
  assert.deepEqual(draws, [0, 1]);
  assert.equal(frame(130), 0);
  loop.start();
  frame(500);
  assert.deepEqual(draws, [0, 1, 1]);
  loop.stop();
});
