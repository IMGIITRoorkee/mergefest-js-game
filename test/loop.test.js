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

test('scrolling off screen prevents moves and queued input until the board returns', async (t) => {
  fakeFrames(t);
  let Board, intersect;
  const canvas = new EventTarget();
  canvas.getContext = () => null;
  canvas.setAttribute = () => {};
  canvas.classList = { add() {}, remove() {} };
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  globalThis.HTMLElement = class {
    style = { setProperty() {} };
    getAttribute(name) { return name === 'seed' ? '40' : null; }
    attachShadow() { return { querySelector: () => canvas }; }
  };
  globalThis.customElements = { get() {}, define(name, element) { Board = element; } };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  globalThis.IntersectionObserver = class {
    constructor(callback) {
      intersect = (isIntersecting) => callback([{ isIntersecting }]);
    }
    observe() {}
    disconnect() {}
    takeRecords() { return []; }
  };
  t.after(() => {
    for (const key of ['window', 'document', 'HTMLElement', 'customElements', 'ResizeObserver', 'IntersectionObserver']) {
      delete globalThis[key];
    }
  });

  await import('../src/index.js');
  const board = new Board();
  board.connectedCallback();
  const { state } = board.game;
  function up() {
    const key = new Event('keydown', { cancelable: true });
    key.code = 'ArrowUp';
    window.dispatchEvent(key);
    return key.defaultPrevented;
  }

  intersect(false);
  assert.equal(up(), false);
  assert.equal(state.mode, 'ready');
  intersect(true);
  assert.equal(up(), true);
  assert.equal(state.mode, 'play');
  assert.equal(state.player.hop, 0);
  assert.equal(state.queued, null);
  intersect(false);
  assert.equal(up(), false);
  canvas.dispatchEvent(new Event('pointerdown'));
  canvas.dispatchEvent(new Event('pointerup'));
  assert.equal(state.queued, null);
  intersect(true);
  assert.equal(up(), true);
  assert.deepEqual(state.queued, [0, -1]);
  board.disconnectedCallback();
});
