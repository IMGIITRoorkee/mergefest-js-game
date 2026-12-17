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

// Importing index.js registers the element once. Each test mounts a fresh board.
let Board;
async function mountBoard(t) {
  const frame = fakeFrames(t);
  let intersect;
  const canvas = new EventTarget();
  const root = { activeElement: null };

  canvas.getRootNode = () => root;
  canvas.getContext = () => null;
  canvas.setAttribute = () => {};
  canvas.focus = () => {
    root.activeElement = canvas;
  };
  canvas.children = [];
  canvas.classList = { add() {}, remove() {}, toggle() {} };
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  globalThis.HTMLElement = class {
    style = { setProperty() {} };
    getAttribute(name) { return name === 'seed' ? '40' : null; }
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
  board.shadowRoot = { querySelector: () => canvas };
  board.connectedCallback();
  return { board, canvas, frame, intersect };
}

test('scrolling off screen prevents moves and queued input until the board returns', async (t) => {
  const { board, canvas, intersect } = await mountBoard(t);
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
  canvas.focus();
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
  canvas.focus();
  assert.equal(up(), true);
  assert.deepEqual(state.queued, [0, -1]);
  board.disconnectedCallback();
});

test('scrolling off screen lets go of a held key, and coming back needs a fresh press', async (t) => {
  const { board, canvas, intersect } = await mountBoard(t);
  const { state } = board.game;

  function key(type) {
    const e = new Event(type, { cancelable: true });
    e.code = 'ArrowUp';
    window.dispatchEvent(e);
  }

  intersect(true);
  canvas.focus();
  key('keydown');
  assert.deepEqual(state.held, [0, -1]);

  intersect(false);
  assert.equal(state.held, null);

  key('keyup'); // Key release happens while the board is away.

  intersect(true);
  assert.equal(
    canvas.getRootNode().activeElement,
    canvas,
    'canvas focus should be restored when the board comes back'
  );
  assert.equal(state.held, null, 'the old key should not start walking again');
  assert.equal(state.mode, 'play', 'game should be in play mode');
  assert.equal(state.paused, false, 'game should not be paused');
  assert.equal(state.hurt, 0, 'game should not be hurt');
  assert.equal(state.holdLock, false, 'hold should not be locked');
  key('keydown');
  assert.deepEqual(state.held, [0, -1], 'a fresh press should hold again');

  board.disconnectedCallback();
  assert.equal(state.held, null);
});

test('the last hit finishes shaking before the game loop stops', async (t) => {
  const { board, frame, intersect } = await mountBoard(t);
  const { state } = board.game;
  intersect(true);
  board.game.start();
  state.lives = 1;
  state.level.lanes[state.player.row] = {
    type: 'road', kind: 'cycle', dir: 1, speed: 0,
    ents: [{ x: state.player.col, len: 1, phase: 0 }],
  };
  frame(0);
  frame(20);
  assert.equal(state.mode, 'over');
  const shake = state.shake;
  assert.ok(shake > 0);
  assert.equal(frame(40), 1);
  assert.ok(state.shake > 0 && state.shake < shake);

  for (let now = 60; now <= 500 && state.shake > 0; now += 20) {
    assert.equal(frame(now), 1);
  }
  assert.equal(state.shake, 0);
  assert.equal(frame(520), 0);
  board.game.restart();
  assert.equal(frame(540), 1);
  board.disconnectedCallback();
});
