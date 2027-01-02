import test from 'node:test';
import assert from 'node:assert/strict';
import { startLoop } from '../src/engine/loop.js';
import { COLS, COUNTDOWN, HOP_TIME, START, WIN_PAUSE } from '../src/game/config.js';
import { createGame } from '../src/game/game.js';
import { KINDS } from '../src/game/kinds.js';
import { SPAN } from '../src/game/level.js';
import { createRenderer } from '../src/render.js';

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
    draw: (alpha) => draws.push([steps, alpha]),
  });
  frame(10);
  frame(110);
  assert.deepEqual(draws, [[0, 0], [1, 1]]);
  assert.equal(frame(130), 0);
  loop.start();
  frame(500);
  assert.deepEqual(draws, [[0, 0], [1, 1], [1, 0]]);
  loop.stop();
});

test('traffic and the student draw between ticks at 60, 90 and 120 Hz, including a lane wrap', (t) => {
  const frame = fakeFrames(t);
  const tile = 40;
  const road = START.row - 2;
  const drawn = new Map();
  const ctx = new Proxy({
    translate(x, y) {
      if (!drawn.has(y)) drawn.set(y, []);
      drawn.get(y).push(x / tile);
    },
  }, {
    get: (target, key) => target[key] ?? (() => ({ addColorStop() {}, width: 10 })),
  });
  t.mock.method(Math, 'random', () => 0.5);
  globalThis.window = {};
  globalThis.document = { fonts: { status: 'loading' } };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  const xAt = (row) => drawn.get((row + 0.5) * tile) ?? [];

  for (const hz of [60, 90, 120]) {
    const game = createGame({ seed: 40 });
    const { state } = game;
    const { len } = KINDS.cycle;
    const left = -Math.max(...Object.values(KINDS).map((kind) => kind.len));
    state.level.lanes[road] = {
      type: 'road', kind: 'cycle', dir: 1, speed: 3,
      ents: [
        { x: 5, len, phase: 0 },
        { x: left + SPAN - 0.01, len, phase: 0 },
        { x: left + 0.01, len, phase: 0, dir: -1 },
      ],
    };
    const renderer = createRenderer({ getContext: () => ctx });
    // The first move shows a banner. Supply the theme for this DOM-free fixture.
    renderer.setAccent('#6435c9');
    renderer.resize({ width: COLS * tile, height: 240, dpr: 1 });
    const loop = startLoop({
      step(dt) {
        renderer.capture(state);
        game.step(dt);
      },
      draw: (alpha, elapsed) => renderer.draw(state, false, alpha, elapsed),
    });
    frame(0);
    game.move(1, 0);
    frame(1000 / hz);
    let playerX = START.col + 0.5;
    for (let i = Math.floor(hz / 60) + 1; i / hz < HOP_TIME; i++) {
      const time = i / hz;
      drawn.clear();
      frame(time * 1000);

      const [car] = xAt(road);
      assert.equal(xAt(road).length, 1, `${hz} Hz: wrapping cars stay outside the board`);
      assert.ok(Math.abs(car - (5 + len / 2 + 3 * (time - 1 / 60))) < 1e-9, `${hz} Hz: steady traffic speed`);
      const [student] = xAt(START.row);
      assert.ok(student > playerX && student < START.col + 1.5, `${hz} Hz: student advances each frame`);
      playerX = student;
    }
    loop.stop();
  }
});

// Importing index.js registers the element once. Each test mounts a fresh board.
let Board;
async function mountBoard(t, { daily = false, seed = '40', date = null } = {}) {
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
  canvas.dataset = {};
  canvas.style = {};
  canvas.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  document.createElement = tag => ({
    tag, style: {}, children: [],
    setAttribute(name, value) { this[name] = value; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
  });
  globalThis.HTMLElement = class {
    style = { setProperty() {} };
    getAttribute(name) { return name === 'seed' ? seed : null; }
    hasAttribute(name) { return this.getAttribute(name) !== null; }
  };
  globalThis.customElements = { get() {}, define(name, element) { Board = element; } };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  globalThis.IntersectionObserver = class {
    constructor(callback) {
      // A 470px board on an 800px screen, unless a test says otherwise.
      intersect = (isIntersecting, intersectionRatio = isIntersecting ? 1 : 0, screen = 800) =>
        callback([{ isIntersecting, intersectionRatio, boundingClientRect: { height: 470 }, rootBounds: { height: screen } }]);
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
  board.isConnected = true;
  const elements = new Map();
  board.getAttribute = name => name === 'seed' ? seed : name === 'date' ? date : daily && name === 'daily' ? '' : null;
  for (const key of ['result', 'overlay-btn', 'copy', 'replay', 'share', 'overlay-text', 'overlay-title', 'overlay']) {
    elements.set(`[data-el="${key}"]`, Object.assign(new EventTarget(), { focus() {}, textContent: '', hidden: true }));
  }
  elements.set('[data-el="runs"]', document.createElement('div'));
  board.shadowRoot = { querySelector: selector => elements.get(selector) ?? canvas, querySelectorAll: () => [] };
  await board.connectedCallback();
  return { board, canvas, frame, intersect };
}

test('daily retries reset crossings and only a new attempt changes the date', async (t) => {
  const midnight = Date.parse('2026-12-16T18:30:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: midnight - 1 });
  const { board } = await mountBoard(t, { daily: true, seed: null });
  const { state } = board.game;
  const seed = state.level.seed;
  const get = name => board.shadowRoot.querySelector(`[data-el="${name}"]`);
  const retry = () => get('overlay-btn').dispatchEvent(new Event('click'));
  function lose() {
    assert.equal(state.mode, 'ready');
    // The path ahead can be blocked, but the starting row is clear.
    board.game.move(1, 0);
    assert.equal(state.mode, 'play');
    state.lives = 1;
    // The first tick still checks the row the player is hopping from.
    state.level.lanes[state.player.fromRow] = {
      type: 'road', kind: 'cycle', dir: 1, speed: 0,
      ents: [{ x: state.player.fromCol, len: 1, phase: 0 }],
    };
    board.game.step(1 / 60);
    assert.equal(state.mode, 'over');
  }
  board.game.start();
  state.player.row = 1;
  state.clock = 9;
  board.game.move(0, -1);
  for (let i = 0; i < 600 && state.mode === 'won'; i++) board.game.step(1 / 60);
  lose();
  assert.match(get('result').textContent, /🍛 Mess 0:09$/);
  retry();
  assert.equal(state.level.seed, seed);
  t.mock.timers.tick(1);
  lose();
  assert.equal(state.level.seed, seed);
  assert.match(get('result').textContent, /2026-12-16\nDay 1 .*\nNo completed crossings\./);
  retry();
  assert.notEqual(state.level.seed, seed);
  assert.equal(get('copy').hidden, true);
  board.disconnectedCallback();
});

test('the game-over card keeps a fixed campus and calendar night after Run again', async (t) => {
  const { board } = await mountBoard(t, { date: '2026-11-08' });
  const { state } = board.game;
  const get = name => board.shadowRoot.querySelector(`[data-el="${name}"]`);
  const lose = () => {
    board.game.move(1, 0);
    assert.equal(state.mode, 'play');
    state.lives = 1;
    state.level.lanes[state.player.fromRow] = {
      type: 'road', kind: 'cycle', dir: 1, speed: 0,
      ents: [{ x: state.player.fromCol, len: 1, phase: 0 }],
    };
    board.game.step(1 / 60);
    assert.equal(state.mode, 'over');
  };

  const firstSeed = state.level.seed;
  assert.equal(state.level.night, 'diwali');
  const firstLevel = structuredClone(state.level);
  assert.equal(firstSeed, 40);
  lose();
  // Let the lazy game-over card render while the fake document is mounted.
  await import('../src/runs.js');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(get('runs').children[1].tag, 'ol');
  assert.match(get('overlay-text').textContent, /Campus #40\./);

  get('overlay-btn').dispatchEvent(new Event('click'));
  assert.equal(state.mode, 'ready');
  const secondSeed = state.level.seed;
  assert.equal(secondSeed, firstSeed);
  assert.equal(state.level.night, 'diwali');
  assert.deepEqual(state.level, firstLevel);
  lose();
  assert.match(get('overlay-text').textContent, new RegExp(`Campus #${firstSeed}\\.`));
  board.disconnectedCallback();
});

test('the game-over card updates to a new random campus after Run again', async (t) => {
  const { board } = await mountBoard(t, { seed: null });
  const { state } = board.game;
  const get = name => board.shadowRoot.querySelector(`[data-el="${name}"]`);
  const lose = () => {
    board.game.move(1, 0);
    state.lives = 1;
    state.level.lanes[state.player.fromRow] = {
      type: 'road', kind: 'cycle', dir: 1, speed: 0,
      ents: [{ x: state.player.fromCol, len: 1, phase: 0 }],
    };
    board.game.step(1 / 60);
    assert.equal(state.mode, 'over');
  };
  const firstSeed = state.level.seed;
  lose();
  get('overlay-btn').dispatchEvent(new Event('click'));
  const secondSeed = state.level.seed;
  assert.notEqual(secondSeed, firstSeed);
  lose();
  assert.match(get('overlay-text').textContent, new RegExp(`Campus #${secondSeed}\\.`));
  board.disconnectedCallback();
});

function press(code) {
  const key = new Event('keydown', { cancelable: true });
  key.code = code;
  window.dispatchEvent(key);
  return key.defaultPrevented;
}
const up = () => press('ArrowUp');

// Steps through the countdown, one animation frame at a time.
function countDown(frame, from) {
  let now = from;
  for (const end = now + (COUNTDOWN + 0.1) * 1000; now <= end; now += 20) frame(now);
  return now;
}

test('the board takes over swipes only during a run and releases them on pause and restart', async (t) => {
  const { board, canvas, intersect } = await mountBoard(t);
  intersect(true);
  assert.equal(canvas.style.touchAction, 'pan-y');
  board.game.move(1, 0);
  assert.equal(canvas.style.touchAction, 'none');
  board.game.pause();
  assert.equal(canvas.style.touchAction, 'pan-y');
  board.game.resume();
  assert.equal(canvas.style.touchAction, 'none');
  board.game.restart();
  assert.equal(canvas.style.touchAction, 'pan-y');
  board.disconnectedCallback();
});

test('the board keeps swipes through dinner and the start of day two', async (t) => {
  const { board, canvas, intersect } = await mountBoard(t);
  const { state } = board.game;
  intersect(true);
  board.game.start();
  state.player.row = 1;
  board.game.move(0, -1);
  assert.equal(state.mode, 'won');
  assert.equal(canvas.style.touchAction, 'none');

  for (let i = 0; i <= WIN_PAUSE * 60; i++) board.game.step(1 / 60);
  assert.equal(state.day, 2);
  assert.equal(state.mode, 'ready');
  assert.equal(canvas.style.touchAction, 'none');
  board.disconnectedCallback();
});

test('scrolling off screen prevents moves and queued input until the board returns', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
  const { state } = board.game;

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
  board.disconnectedCallback();
});

test('scrolling the board away pauses the run, which counts down before carrying on', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
  const { state } = board.game;
  intersect(true);
  canvas.focus();
  up();
  frame(0);
  frame(500);
  const clock = state.clock;

  intersect(false);
  assert.equal(state.paused, true);
  assert.equal(frame(600), 0, 'the loop stops behind the pause card');
  intersect(true);
  assert.equal(state.paused, true, 'coming back does not carry on by itself');
  assert.equal(frame(700), 0);
  assert.equal(up(), true);
  assert.equal(state.player.row, START.row - 1, 'a move on the pause card does nothing');

  press('KeyP');
  assert.equal(state.countdown, COUNTDOWN);
  assert.equal(frame(800), 1, 'the loop runs to count down');
  up();
  const now = countDown(frame, 820);
  assert.equal(state.player.row, START.row - 1, 'a move during the countdown does nothing');
  assert.equal(state.countdown, 0);
  assert.ok(state.clock > clock);
  frame(now + 200);
  up();
  assert.equal(state.player.row, START.row - 2);
  board.disconnectedCallback();
});

test('losing the window pauses a run, but not before the first step or after it is over', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
  const { state } = board.game;
  intersect(true);
  window.dispatchEvent(new Event('blur'));
  assert.equal(state.paused, false, 'nothing to pause before the first step');
  canvas.focus();
  up();
  document.activeElement = { tagName: 'IFRAME' };
  window.dispatchEvent(new Event('blur'));
  assert.equal(state.paused, false, 'a frame on the same page keeps the run going');
  delete document.activeElement;

  window.dispatchEvent(new Event('blur'));
  assert.equal(state.paused, true);
  const clock = state.clock;
  assert.equal(frame(100), 0, 'the loop stops behind the pause card');
  assert.equal(state.clock, clock);
  window.dispatchEvent(new Event('focus'));
  assert.equal(state.paused, true, 'coming back waits for Resume');

  board.game.resume();
  countDown(frame, 200);
  state.mode = 'over';
  window.dispatchEvent(new Event('blur'));
  assert.equal(state.paused, false, 'nothing to pause after the run is over');
  board.disconnectedCallback();
});

test('P, Esc, a hidden tab or a lost window during the countdown pauses again, and it restarts from 3', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
  const { state } = board.game;
  intersect(true);
  canvas.focus();
  up();
  const ways = {
    P: () => press('KeyP'),
    Esc: () => press('Escape'),
    'hidden tab': () => {
      document.hidden = true;
      document.dispatchEvent(new Event('visibilitychange'));
      document.hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
    },
    'lost window': () => window.dispatchEvent(new Event('blur')),
    'scrolled away': () => {
      intersect(false);
      intersect(true);
    },
  };
  let now = 0;
  board.game.pause();
  for (const [name, pauseAgain] of Object.entries(ways)) {
    press('KeyP');
    assert.equal(state.countdown, COUNTDOWN, `${name}: starts from 3`);
    for (const end = now + 1500; now <= end; now += 20) frame(now);
    assert.equal(Math.ceil(state.countdown), 2, `${name}: counting down`);
    pauseAgain();
    assert.equal(state.paused, true, `${name}: paused again`);
    assert.equal(state.countdown, 0, `${name}: countdown stopped`);
    assert.equal(frame(now), 0, `${name}: no loop behind the pause card`);
  }
  press('KeyP');
  assert.equal(state.countdown, COUNTDOWN);
  countDown(frame, now);
  assert.equal(state.paused, false);
  assert.equal(state.countdown, 0);
  board.disconnectedCallback();
});

test('scrolling off screen lets go of a held key, and coming back needs a fresh press', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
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
  intersect(true);
  assert.equal(state.held, null, 'the key from before does not start walking again');
  key('keyup'); // let go while the board was away: nobody heard it
  assert.equal(state.paused, true, 'scrolling away paused the run');
  press('KeyP');
  countDown(frame, 0);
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

test('a run pauses once less than half of the board is on screen', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
  const { state } = board.game;
  intersect(true);
  canvas.focus();
  up();
  frame(0);
  frame(500);
  intersect(true, 0.6);
  assert.equal(state.paused, false, 'most of the board still shows');
  intersect(true, 30 / 470);
  assert.equal(state.paused, true, 'only the top 30px show');
  board.disconnectedCallback();
});

test('a screen too short for half the board still plays with part of it off screen', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
  const { state } = board.game;
  intersect(true, 0.4, 200);
  canvas.focus();
  up();
  frame(0);
  frame(500);
  assert.equal(state.paused, false, 'all that fits of the board shows');
  assert.equal(state.player.row, START.row - 1);
  intersect(true, 0.2, 200);
  assert.equal(state.paused, true, 'half of what fits is not enough');
  board.disconnectedCallback();
});

test('removing the game closes its audio context, and a remount makes a new one', async (t) => {
  const { board } = await mountBoard(t);
  const contexts = [];
  window.AudioContext = class {
    state = 'running';
    sampleRate = 100;
    constructor() { contexts.push(this); }
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
    createBufferSource() { return { connect() {}, start() {} }; }
    close() {
      this.state = 'closed';
      return Promise.resolve();
    }
  };
  // A new board reads the mock when it is mounted.
  const remount = () => {
    board.disconnectedCallback();
    board.connectedCallback();
  };

  remount();
  remount(); // removed before anything unlocked the sound
  assert.equal(contexts.length, 0);
  press('ShiftLeft');
  remount();
  press('ShiftLeft');
  board.disconnectedCallback();
  assert.deepEqual(contexts.map((c) => c.state), ['closed', 'closed']);
});

test('watching a replay a second time clears holdLock from the first watch', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
  const { state } = board.game;
  const get = name => board.shadowRoot.querySelector(`[data-el="${name}"]`);
  intersect(true);
  canvas.focus();

  // Hold ArrowLeft so the run includes a held walk and ends with the key still held.
  let now = 0;
  frame(0);
  press('ArrowLeft');
  for (let i = 0; i < 20; i++) frame((now += 20));
  const walkedCol = state.player.col;
  assert.ok(walkedCol < START.col, 'held key walked left before ending');

  const endWithHit = () => {
    state.lives = 1;
    const minC = Math.min(state.player.fromCol, state.player.col);
    for (const r of [state.player.fromRow, state.player.row]) {
      state.level.lanes[r] = {
        type: 'road', kind: 'cycle', dir: 1, speed: 0,
        ents: [{ x: minC - 0.5, len: 2, phase: 0 }],
      };
    }
    board.game.step(1 / 60);
    assert.equal(state.mode, 'over');
    for (let i = 0; i < 30 && state.shake > 0; i++) frame((now += 20));
  };
  endWithHit();

  await import('../src/replay.js');
  await new Promise(resolve => setImmediate(resolve));

  const watchOnce = async () => {
    await new Promise(resolve => setImmediate(resolve));
    await get('replay').onclick();
    frame((now += 20));
    for (let i = 0; i < 20; i++) frame((now += 20));
    const midCol = state.player.col;
    endWithHit();
    return midCol;
  };

  assert.equal(await watchOnce(), walkedCol);
  assert.equal(await watchOnce(), walkedCol);
  board.disconnectedCallback();
});

test('a board without a seed attribute picks a random campus instead of campus 1', async (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const { board } = await mountBoard(t, { seed: null });
  assert.equal(board.game.state.level.seed, Math.floor(0.5 * 2147483646) + 1);
  board.disconnectedCallback();
});

test('resuming a paused replay continues the replay instead of starting a new run', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
  const { state } = board.game;
  const get = name => board.shadowRoot.querySelector(`[data-el="${name}"]`);
  intersect(true);
  canvas.focus();

  let now = 0;
  press('ArrowLeft');
  for (let i = 0; i < 10; i++) frame((now += 20));
  state.lives = 1;
  state.level.lanes[state.player.fromRow] = {
    type: 'road', kind: 'cycle', dir: 1, speed: 0,
    ents: [{ x: state.player.fromCol - 0.5, len: 2, phase: 0 }],
  };
  board.game.step(1 / 60);
  assert.equal(state.mode, 'over');

  await import('../src/replay.js');
  await new Promise(resolve => setImmediate(resolve));
  await get('replay').onclick();
  assert.equal(state.mode, 'ready');
  frame((now += 20));
  frame((now += 20));
  assert.equal(state.mode, 'play');

  board.game.pause();
  assert.equal(state.paused, true);
  get('overlay-btn').dispatchEvent(new Event('click'));
  assert.equal(state.paused, false);
  assert.equal(state.mode, 'play');
  board.disconnectedCallback();
});

test('pausing during a replay preserves held direction and queued move', async (t) => {
  const { board, canvas, frame, intersect } = await mountBoard(t);
  const { state } = board.game;
  const get = name => board.shadowRoot.querySelector(`[data-el="${name}"]`);
  intersect(true);
  canvas.focus();

  // Hold ArrowLeft, queue a move mid-hop, then end the run.
  let now = 0;
  frame(0);
  press('ArrowLeft');
  frame((now += 20));
  press('ArrowUp');
  for (let i = 0; i < 25; i++) frame((now += 20));
  const expected = { col: state.player.col, row: state.player.row };

  state.lives = 1;
  const minC = Math.min(state.player.fromCol, state.player.col);
  for (const r of [state.player.fromRow, state.player.row]) {
    state.level.lanes[r] = {
      type: 'road', kind: 'cycle', dir: 1, speed: 0,
      ents: [{ x: minC - 0.5, len: 2, phase: 0 }],
    };
  }
  board.game.step(1 / 60);
  assert.equal(state.mode, 'over');
  for (let i = 0; i < 30 && state.shake > 0; i++) frame((now += 20));

  await import('../src/replay.js');
  await new Promise(resolve => setImmediate(resolve));
  await get('replay').onclick();
  frame((now += 20));
  frame((now += 20));
  frame((now += 20));
  assert.ok(state.held, 'held direction is active in replay');
  assert.ok(state.queued, 'queued move is active in replay');

  // Pause and resume during the replay, then finish the remaining frames.
  board.game.pause();
  assert.equal(state.paused, true);
  assert.ok(state.held, 'held direction survives pause during replay');
  assert.ok(state.queued, 'queued move survives pause during replay');
  get('overlay-btn').dispatchEvent(new Event('click'));
  now = countDown(frame, now);
  for (let i = 0; i < 24; i++) frame((now += 20));

  assert.deepEqual({ col: state.player.col, row: state.player.row }, expected);
  board.disconnectedCallback();
});

test('Run again without a seed attribute picks a fresh random seed via Math.random', async (t) => {
  let r = 0.5;
  t.mock.method(Math, 'random', () => r);
  const { board, canvas, intersect } = await mountBoard(t, { seed: null });
  const { state } = board.game;
  const get = name => board.shadowRoot.querySelector(`[data-el="${name}"]`);
  intersect(true);
  canvas.focus();

  board.game.move(1, 0);
  state.lives = 1;
  state.level.lanes[state.player.fromRow] = {
    type: 'road', kind: 'cycle', dir: 1, speed: 0,
    ents: [{ x: state.player.fromCol - 0.5, len: 2, phase: 0 }],
  };
  board.game.step(1 / 60);
  assert.equal(state.mode, 'over');

  r = 0.25;
  get('overlay-btn').dispatchEvent(new Event('click'));
  assert.equal(state.level.seed, Math.floor(0.25 * 2147483646) + 1);
  board.disconnectedCallback();
});
