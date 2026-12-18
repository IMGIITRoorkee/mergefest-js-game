import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDay } from '../src/game/level.js';
import { LIVES, START, SNACKS } from '../src/game/config.js';
import { BEST_KEY } from '../src/best.js';

const RUN = 'cross-to-the-mess:day:2';
const DAY = 86400000;
let Board;

// Mount the actual element with a shared store. Only the page and clock are fake.
async function browser(t) {
  const data = new Map();
  const tabs = new Set();
  const storage = {
    getItem(key) {
      if (this.readError === key) throw Error('read denied');
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      if (this.writeError === key) throw Error('quota');
      data.set(key, String(value));
    },
    removeItem(key) { data.delete(key); },
  };
  const location = { reloads: 0, reload() { this.reloads++; } };
  const globals = {
    location, window: Object.assign(new EventTarget(), { location }), document: new EventTarget(),
    localStorage: storage, crypto: undefined,
    HTMLElement: class {
      style = { setProperty() {} };
      getAttribute(key) { return key === 'seed' ? this.seed : null; }
    },
    customElements: { get() {}, define(name, element) { Board = element; } },
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class {
      constructor(fn) { this.show = fn; }
      observe() { this.show([{ isIntersecting: true }]); }
      disconnect() {}
      takeRecords() { return []; }
    },
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
  };
  t.after(() => {
    for (const board of tabs) board.disconnectedCallback();
  });
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  if (process.env.RUN_DIST) await import('../dist/cross-to-the-mess.js');
  else await import('../src/index.js');

  function open(seed = 3) {
    const board = new Board();
    board.seed = seed;
    const nodes = new Map();
    function node(key) {
      if (!nodes.has(key)) nodes.set(key, Object.assign(new EventTarget(), {
        getContext() {}, focus() {}, setAttribute() {}, children: [], hidden: true,
        classList: { add() {}, remove() {}, toggle() {} },
      }));
      return nodes.get(key);
    }
    board.shadowRoot = { querySelector: selector => node(selector.split('"')[1]) };
    board.connectedCallback();
    tabs.add(board);
    return {
      game: board.game, state: board.game.state, node,
      offered: () => !node('overlay').hidden && !node('new').hidden,
      click: (key = 'overlay-btn') => node(key).dispatchEvent(new Event('click')),
      close() { board.disconnectedCallback(); tabs.delete(board); },
    };
  }
  return { open, data, storage, location };
}

function hit(tab) {
  const { state, game } = tab;
  const { player, lives } = state;
  state.hurt = state.safe = 0;
  player.hop = 1;
  state.level.lanes[player.row] = {
    type: 'road', kind: 'cycle', dir: 1, speed: 0,
    ents: [{ x: player.col, len: 1, phase: 0 }],
  };
  game.step(1 / 60);
  assert.equal(state.lives, lives - 1);
}

function finish(tab) {
  while (tab.state.lives) hit(tab);
  assert.equal(tab.state.mode, 'over');
  return tab.node('overlay-text').textContent;
}

// Skip the trip, keeping the game's real scoring and dinner transitions.
function arrive({ game, state }) {
  state.hurt = 0;
  Object.assign(state.player, { row: 1, hop: 1 });
  game.move(0, -1);
  assert.equal(state.mode, 'won');
  return state.score;
}

function snack(tab, kind) {
  const item = tab.state.level.lanes[23].snacks[0];
  assert.equal(item.kind, kind);
  tab.state.player.col = item.col;
  tab.game.move(0, -1);
}

test('arrival saves the next day before dinner ends and freezes the exact regenerated board until a choice', async t => {
  const { open, data } = await browser(t);
  const a = open();
  assert.equal(data.has(RUN), false);
  const score = arrive(a);
  assert.equal(+data.get(BEST_KEY), score);
  a.close();
  const b = open();
  assert.ok(b.offered());
  assert.equal(b.state.score, score);
  assert.equal(b.state.day, 2);
  assert.ok(b.state.level.night);
  assert.deepEqual(b.state.level, generateDay(2, 3));
  window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowUp' }));
  assert.equal(b.state.mode, 'ready');
  assert.equal(b.state.held, null);
  b.click();
  assert.equal(b.state.mode, 'play');
  assert.equal(b.state.clock, 0);
  assert.equal(b.state.player.row, START.row);
  assert.deepEqual(b.state.level, generateDay(2, 3));
  b.game.pause();
  assert.equal(b.node('new').hidden, true);
  b.click();
  assert.ok(b.state.countdown > 0);
});

test('a full-life heart stays spent after damage and multiple reloads', async t => {
  const { open, data } = await browser(t);
  const a = open();
  const score = arrive(a);
  a.close();
  const b = open();
  b.click();
  snack(b, 'life');
  assert.equal(b.state.score, score + 10 + SNACKS.life.points);
  assert.equal(+data.get(BEST_KEY), b.state.score);
  hit(b);
  b.close();
  for (let i = 0; i < 3; i++) {
    const tab = open();
    tab.click();
    assert.equal(tab.state.lives, LIVES - 1);
    assert.equal(tab.state.score, score);
    assert.equal(tab.state.level.lanes[23].snacks.length, 0);
    tab.state.player.col = 0;
    tab.game.move(0, -1);
    assert.equal(tab.state.lives, LIVES - 1);
    assert.equal(tab.state.score, score + 10);
    tab.close();
  }
});

test('a healing heart restores one missing life exactly once', async t => {
  const { open } = await browser(t);
  const a = open();
  a.game.start();
  hit(a);
  const score = arrive(a);
  a.close();
  const b = open();
  b.click();
  assert.equal(b.state.lives, LIVES - 1);
  snack(b, 'life');
  assert.equal(b.state.lives, LIVES);
  assert.equal(b.state.score, score + 10);
  b.close();
  const c = open();
  c.click();
  assert.equal(c.state.lives, LIVES);
  assert.equal(c.state.level.lanes[23].snacks.length, 0);
  hit(c);
  c.close();
  const d = open();
  assert.equal(d.state.lives, LIVES - 1);
  assert.equal(d.state.level.lanes[23].snacks.length, 0);
});

test('samosa points never accumulate on replay, chai and its time reset together', async t => {
  const { open, data } = await browser(t);
  for (const [seed, kind] of [[6, 'samosa'], [1, 'chai']]) {
    const a = open(seed);
    const score = arrive(a);
    a.close();
    for (let i = 0; i < 3; i++) {
      const b = open(seed);
      b.click();
      assert.equal(b.state.score, score);
      const level = generateDay(2, seed);
      assert.deepEqual(b.state.level, level);
      snack(b, kind);
      assert.equal(+data.get(RUN).split(',')[5], 0);
      assert.equal(b.state.score, score + 10 + (SNACKS[kind].points || 0));
      assert.equal(b.state.level.closesAt, level.closesAt + (SNACKS[kind].seconds || 0));
      assert.ok(+data.get(BEST_KEY) >= b.state.score);
      b.close();
    }
  }
});

test('new run clears day progress, retains best and respects fixed seed on both restart paths', async t => {
  const { open, data } = await browser(t);
  const a = open();
  const score = arrive(a);
  a.close();
  assert.equal(open(4).offered(), false);
  const b = open();
  b.click('new');
  assert.equal(b.state.day, 1);
  assert.equal(b.state.score, 0);
  assert.equal(b.state.lives, LIVES);
  assert.equal(b.state.best, score);
  assert.deepEqual(b.state.level, generateDay(1, 3));
  assert.equal(open().state.day, 1);
  assert.doesNotMatch(finish(b), /New best/);
  assert.equal(data.has(RUN), false);
  assert.equal(open().offered(), false);
  b.click();
  assert.equal(b.state.mode, 'play');
  assert.deepEqual(b.state.level, generateDay(1, 3));
});

test('unseeded play restores the saved campus without crypto or randomUUID', async t => {
  const { open } = await browser(t);
  const a = open(null);
  a.game.start();
  const level = structuredClone(a.state.level);
  a.close();
  Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
  const b = open(null);
  assert.ok(b.offered());
  b.click();
  assert.deepEqual(b.state.level, level);
});

test('unfinished record is immediate, announced once on loss, and a tie is silent', async t => {
  const { open, data } = await browser(t);
  const a = open();
  a.game.move(0, -1);
  const score = a.state.score;
  assert.ok(score > 0);
  assert.equal(+data.get(BEST_KEY), score);
  assert.match(finish(a), /New best/);
  a.click();
  a.game.move(0, -1);
  assert.equal(a.state.score, score);
  assert.doesNotMatch(finish(a), /New best/);
});

test('an external record beats a provisional best even if this run later ties it', async t => {
  const { open, data } = await browser(t);
  const a = open();
  a.game.move(0, -1);
  data.set(BEST_KEY, '900');
  a.state.score = 900;
  assert.doesNotMatch(finish(a), /New best/);
  assert.equal(a.state.best, 900);
  assert.equal(data.get(BEST_KEY), '900');
});

test('held steps, queued moves and automatic slides all settle immediately', async t => {
  const { open, data } = await browser(t);
  const a = open();
  for (let row = 20; row <= 23; row++) a.state.level.lanes[row] = { type: 'grass' };
  a.state.level.lanes[23].puddles = [START.col];
  a.game.move(0, -1);
  assert.equal(a.game.move(0, -1), 'queued');
  for (let i = 0; i < 7; i++) a.game.step(1 / 60);
  assert.equal(a.state.player.row, 22);
  assert.equal(+data.get(BEST_KEY), 20);
  for (let i = 0; i < 7; i++) a.game.step(1 / 60);
  assert.equal(a.state.player.row, 21);
  assert.equal(+data.get(BEST_KEY), 30);
  a.game.hold(0, -1);
  for (let i = 0; i < 12; i++) a.game.step(1 / 60);
  assert.equal(a.state.player.row, 20);
  assert.equal(+data.get(BEST_KEY), 50);
});

test('two pending cards in the same millisecond cannot reclaim, replace or erase a changed save', async t => {
  const { open, data, location } = await browser(t);
  const now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const a = open();
  a.game.start();
  const initial = data.get(RUN);
  const b = open();
  const c = open();
  const d = open();
  b.click();
  assert.notEqual(data.get(RUN), initial);
  hit(b);
  const current = data.get(RUN);
  c.click();
  d.click('new');
  assert.equal(location.reloads, 2);
  assert.equal(c.state.mode, 'ready');
  assert.equal(d.state.mode, 'ready');
  assert.equal(data.get(RUN), current);
  window.dispatchEvent(Object.assign(new Event('storage'), { key: RUN, newValue: initial }));
  hit(a);
  finish(a);
  assert.equal(data.get(RUN), current);
  assert.equal(open().state.lives, LIVES - 1);
  finish(b);
  assert.equal(data.has(RUN), false);
});

test('two already-open boards can play locally, only the first saves, both compete for best', async t => {
  const { open, data } = await browser(t);
  const a = open();
  const b = open();
  a.game.start();
  const current = data.get(RUN);
  b.game.move(0, -1);
  assert.equal(data.get(RUN), current);
  assert.equal(+data.get(BEST_KEY), b.state.score);
  const score = arrive(b);
  assert.equal(+data.get(BEST_KEY), score);
  assert.equal(data.get(RUN), current);
  assert.doesNotMatch(finish(a), /New best/);
  assert.equal(data.has(RUN), false);
  assert.equal(+data.get(BEST_KEY), score);
});

test('stale held movement and slides cannot restore a save removed by the other tab', async t => {
  const { open, data } = await browser(t);
  const a = open();
  a.state.level.lanes[23] = { type: 'grass', puddles: [START.col] };
  a.state.level.lanes[22] = { type: 'grass', snacks: [{ col: START.col, kind: 'life' }] };
  a.state.level.lanes[21] = { type: 'grass' };
  a.game.move(0, -1);
  a.game.hold(0, -1);
  const b = open();
  b.click();
  finish(b);
  assert.equal(data.has(RUN), false);
  for (let i = 0; i < 15; i++) a.game.step(1 / 60);
  assert.equal(a.state.player.row, 21);
  assert.equal(a.state.score, 130);
  assert.equal(data.has(RUN), false);
  assert.equal(+data.get(BEST_KEY), 130);
});

test('age limit includes exactly one day, and is checked again at the choice', async t => {
  const { open, location } = await browser(t);
  let time = Date.now();
  t.mock.method(Date, 'now', () => time);
  const a = open();
  a.game.start();
  a.close();
  time += DAY;
  const b = open();
  assert.ok(b.offered());
  time++;
  b.click();
  assert.equal(location.reloads, 1);
  assert.equal(b.state.mode, 'ready');
  assert.equal(open().offered(), false);
  time -= DAY + 2;
  assert.equal(open().offered(), false);
});

test('the old v1 JSON checkpoint is ignored, even for the same seed', async t => {
  const { open, data } = await browser(t);
  const legacy = JSON.stringify({
    runId: 'tab-a', seed: 3, day: 2, score: 350, lives: 2,
    usedLifeRows: [], version: 1, savedAt: Date.now(),
  });
  data.set('cross-to-the-mess:run', legacy);
  for (const key of [null, RUN]) {
    if (key) data.set(key, legacy);
    const tab = open(3);
    assert.equal(tab.offered(), false);
    assert.equal(tab.state.day, 1);
    assert.equal(tab.state.score, 0);
    assert.equal(tab.state.lives, LIVES);
    tab.close();
  }
});

test('malformed fields, unsafe ranges and extra data are ignored', async t => {
  const { open, data } = await browser(t);
  const a = open();
  a.game.start();
  a.close();
  const raw = data.get(RUN);
  const bad = ['', 'null', 'undefined', '{', '[]', raw + ',0', raw.slice(1), '0'.repeat(5000)];
  const fields = raw.split(',');
  for (const [i, value] of [[0, 'NaN'], [1, -1], [1, 2 ** 32], [2, 0], [2, 1.5],
    [3, -1], [3, 2 ** 53], [3, ''], [4, 0], [4, LIVES + 1], [5, 2 ** 25], [6, 'oops']]) {
    bad.push(fields.with(i, value).join());
  }
  for (const text of bad) {
    data.set(RUN, text);
    const b = open(null);
    assert.equal(b.offered(), false, text.slice(0, 60));
    b.game.move(0, -1);
    assert.equal(b.state.mode, 'play');
    b.close();
  }
});

test('a blocked localStorage getter allows play, game over and another run', async t => {
  const { open } = await browser(t);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked'); } });
  const a = open();
  a.game.move(0, -1);
  assert.ok(a.state.best > 0);
  assert.match(finish(a), /New best/);
  a.click();
  assert.equal(a.state.mode, 'play');
});

test('temporary failures do not lower another best or take over a changed slot', async t => {
  const { open, data, storage } = await browser(t);
  const a = open();
  a.game.start();
  data.set(BEST_KEY, '2000');
  storage.readError = BEST_KEY;
  a.game.move(0, -1);
  assert.equal(data.get(BEST_KEY), '2000');
  storage.readError = RUN;
  hit(a);
  storage.readError = null;
  const b = open();
  b.click('new');
  const current = data.get(RUN);
  finish(a);
  assert.equal(data.get(RUN), current);
  assert.equal(data.get(BEST_KEY), '2000');
  assert.equal(a.state.best, 2000);
});

test('after a failed write the next successful checkpoint saves the current lives', async t => {
  const { open, storage } = await browser(t);
  const a = open();
  a.game.start();
  storage.writeError = RUN;
  hit(a);
  storage.writeError = null;
  hit(a);
  a.close();
  const b = open();
  assert.ok(b.offered());
  assert.equal(b.state.lives, 1);
});

test('day seven matches generated traffic, landmarks, menus, snacks and night for twenty seeds', async t => {
  const { open, data } = await browser(t);
  const nights = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    data.delete(RUN);
    let a = open(seed);
    for (let day = 1; day < 7; day++) {
      assert.equal(a.state.day, day);
      arrive(a);
      a.close();
      a = open(seed);
      assert.ok(a.offered());
      a.click();
    }
    const expected = generateDay(7, seed);
    nights.add(expected.night);
    assert.deepEqual(a.state.level, expected);
    a.close();
  }
  assert.ok(nights.size > 1);
});

test('an old Run again card cannot overwrite a new checkpoint', async t => {
  const { open, data, location } = await browser(t);
  const a = open();
  a.game.start();
  finish(a);
  const b = open();
  b.game.start();
  hit(b);
  const saved = data.get(RUN);
  a.click();
  assert.equal(location.reloads, 1);
  assert.equal(data.get(RUN), saved);
  assert.equal(open().state.lives, 2);
});

test('even an edit preserving revision and timestamp invalidates both old choices', async t => {
  const { open, data, location } = await browser(t);
  const a = open();
  a.game.start();
  hit(a);
  const b = open();
  const c = open();
  const edited = data.get(RUN).split(',').with(4, '1').join();
  data.set(RUN, edited);
  b.click();
  c.click('new');
  assert.equal(location.reloads, 2);
  assert.equal(data.get(RUN), edited);
  assert.equal(open().state.lives, 1);
});

test('a stale board that saw an empty slot cannot revive it once the owner finishes', async t => {
  const { open, data } = await browser(t);
  const a = open();
  const b = open();
  a.game.start();
  b.game.start();
  finish(a);
  b.game.pause();
  b.click();
  for (let i = 0; i < 182; i++) b.game.step(1 / 60);
  hit(b);
  assert.equal(data.has(RUN), false);
  assert.equal(open().offered(), false);
});

test('a queued heart and a hit in the displaced tab leave the actual owner untouched', async t => {
  const { open, data } = await browser(t);
  const a = open();
  a.state.level.lanes[23] = { type: 'grass' };
  a.state.level.lanes[22] = { type: 'grass', snacks: [{ col: START.col, kind: 'life' }] };
  a.game.move(0, -1);
  a.game.move(0, -1);
  const b = open();
  b.click();
  hit(b);
  const active = data.get(RUN);
  for (let i = 0; i < 8; i++) a.game.step(1 / 60);
  assert.equal(a.state.score, 120);
  hit(a);
  assert.equal(data.get(RUN), active);
  a.close();
  assert.equal(open().state.lives, 2);
});

test('one failing checkpoint write or removal retries against the current slot', async t => {
  const { open, storage, data } = await browser(t);
  const a = open();
  a.game.start();
  for (const method of ['setItem', 'removeItem']) {
    const original = storage[method];
    storage[method] = function (key, value) {
      if (key === RUN) {
        this[method] = original;
        throw Error('transient');
      }
      return original.call(this, key, value);
    };
  }
  hit(a);
  assert.equal(open().state.lives, 2);
  finish(a);
  assert.equal(data.has(RUN), false);
});

test('a failed first read recovers only if the slot really is empty', async t => {
  const { open, storage, data } = await browser(t);
  storage.readError = RUN;
  const a = open();
  const b = open();
  storage.readError = null;
  a.game.start();
  hit(a);
  const active = data.get(RUN);
  assert.ok(active);
  b.game.start();
  hit(b);
  assert.equal(data.get(RUN), active);
});

test('the scoring move rereads the shared best without waiting for a storage event', async t => {
  const { open, data, storage } = await browser(t);
  const a = open();
  for (let row = 22; row <= 23; row++) a.state.level.lanes[row] = { type: 'grass' };
  a.game.move(0, -1);
  assert.equal(data.get(BEST_KEY), '10');
  data.set(BEST_KEY, '20');
  const reads = t.mock.method(storage, 'getItem');
  a.state.player.hop = 1;
  a.game.move(0, -1);
  assert.equal(a.state.score, 20);
  assert.ok(reads.mock.calls.some(call => call.arguments[0] === BEST_KEY));
  assert.equal(a.state.best, 20);
  assert.equal(data.get(BEST_KEY), '20');
  window.dispatchEvent(Object.assign(new Event('storage'), { key: BEST_KEY, newValue: '10' }));
  assert.equal(a.state.best, 20);
  const message = finish(a);
  assert.match(message, /Best: 20/);
  assert.doesNotMatch(message, /New best/);
  assert.equal(data.get(BEST_KEY), '20');
});

test('the next day clears spent hearts and keeps dinner points and remaining lives', async t => {
  const { open, data } = await browser(t);
  const a = open();
  arrive(a);
  a.close();
  const b = open();
  b.click();
  snack(b, 'life');
  assert.equal(+data.get(RUN).split(',')[5], 1 << 23);
  hit(b);
  const score = arrive(b);
  assert.equal(+data.get(RUN).split(',')[5], 0);
  b.close();
  const c = open();
  assert.equal(c.state.day, 3);
  assert.equal(c.state.lives, 2);
  assert.equal(c.state.score, score);
  assert.deepEqual(c.state.level, generateDay(3, 3));
});

test('the choice expires if the clock moves backwards, even for New run', async t => {
  const { open, data, location } = await browser(t);
  let time = Date.now();
  t.mock.method(Date, 'now', () => time);
  const a = open();
  a.game.start();
  const current = data.get(RUN);
  const b = open();
  time--;
  b.click('new');
  assert.equal(location.reloads, 1);
  assert.equal(data.get(RUN), current);
});

test('unseeded New run generates a fresh campus and has no carried points', async t => {
  const { open } = await browser(t);
  const a = open();
  arrive(a);
  a.close();
  const b = open(null);
  b.click('new');
  assert.ok(b.state.level.seed > 0);
  assert.notEqual(b.state.level.seed, 3);
  assert.equal(b.state.day, 1);
  assert.equal(b.state.score, 0);
  assert.equal(b.state.lives, LIVES);
});

test('non-finite best and a 24th or zeroth row in a heart mask are rejected', async t => {
  const { open, data } = await browser(t);
  data.set(BEST_KEY, 'Infinity');
  const a = open();
  a.game.move(0, -1);
  assert.equal(+data.get(BEST_KEY), a.state.score);
  const fields = data.get(RUN).split(',');
  for (const mask of [1, 1 << 24]) {
    data.set(RUN, fields.with(5, mask).join());
    assert.equal(open().offered(), false);
  }
});

// Both ways of losing contact with the shared best must remain provisional
// until we can compare again. Use the actual score and game-over paths.
for (const failure of ['read', 'write']) {
  for (const [stored, expected] of [[5, 'New best!'], [10, 'Best: 10.'], [20, 'Best: 20.']]) {
    test(`a failed best ${failure} followed by a stored ${stored} settles a 10-point run`, async t => {
      const { open, data, storage } = await browser(t);
      data.set(BEST_KEY, String(failure === 'read' ? stored : 5));
      storage[failure + 'Error'] = BEST_KEY;
      const tab = open();
      tab.game.move(0, -1);
      assert.equal(tab.state.score, 10);
      assert.equal(tab.state.best, 10);
      assert.equal(data.get(BEST_KEY), String(failure === 'read' ? stored : 5));
      if (failure === 'write') data.set(BEST_KEY, String(stored)); // another tab
      storage[failure + 'Error'] = null;

      const message = finish(tab);
      assert.ok(message.endsWith(expected), message);
      assert.equal(tab.state.best, Math.max(10, stored));
      assert.equal(data.get(BEST_KEY), String(tab.state.best));
      tab.click();
      tab.game.move(0, -1);
      assert.doesNotMatch(finish(tab), /New best/);
    });
  }
}

test('a local best still counts during an outage, but the next run cannot claim a tie', async t => {
  const { open, storage, data } = await browser(t);
  storage.writeError = BEST_KEY;
  const a = open();
  a.game.move(0, -1);
  assert.match(finish(a), /New best!/);
  assert.equal(data.has(BEST_KEY), false);
  a.click();
  a.game.move(0, -1);
  storage.writeError = null;
  assert.doesNotMatch(finish(a), /New best/);
  assert.equal(data.get(BEST_KEY), '10');
});

test('a confirmed record stays a record if the final read fails', async t => {
  const { open, storage, data } = await browser(t);
  const a = open();
  a.game.move(0, -1);
  assert.equal(data.get(BEST_KEY), '10');
  storage.readError = BEST_KEY;
  assert.match(finish(a), /New best!/);
});

test('a failed record write followed by a successful higher record still wins', async t => {
  const { open, storage, data } = await browser(t);
  const tab = open();
  tab.state.level.lanes[22] = { type: 'grass' };
  storage.writeError = BEST_KEY;
  tab.game.move(0, -1);
  storage.writeError = null;
  tab.state.player.hop = 1;
  tab.game.move(0, -1);
  assert.equal(data.get(BEST_KEY), '20');
  assert.match(finish(tab), /New best!/);
});

test('the live region and overlay give the same result after a recovered tie and a new record', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { open, storage, data } = await browser(t);
  data.set(BEST_KEY, '10');
  storage.readError = BEST_KEY;
  const tab = open();
  tab.game.move(0, -1);
  storage.readError = null;
  const tie = finish(tab);
  t.mock.timers.tick(500);
  assert.equal(tab.node('live').textContent, tie);
  assert.match(tie, /Best: 10\.$/);
  tab.click();
  tab.state.level.lanes[22] = { type: 'grass' };
  tab.game.move(0, -1);
  tab.state.player.hop = 1;
  tab.game.move(0, -1);
  const win = finish(tab);
  t.mock.timers.tick(500);
  assert.equal(tab.node('live').textContent, win);
  assert.match(win, /New best!$/);
});

function failNextRead(storage) {
  const read = storage.getItem;
  storage.getItem = function (key) {
    if (key !== RUN) return read.call(this, key);
    this.getItem = read;
    throw Error('transient checkpoint read');
  };
}

for (const [choice, day, label] of [['overlay-btn', 2, 'Resume'], ['new', 1, 'New run']]) {
  test(`${label} survives a transient checkpoint read failure`, async t => {
    const { open, storage, data, location } = await browser(t);
    const a = open();
    const score = arrive(a);
    a.close();
    const b = open();
    assert.ok(b.offered());
    failNextRead(storage);
    b.click(choice);
    assert.equal(location.reloads, 0);
    assert.equal(b.state.mode, 'play');
    assert.equal(b.state.day, day);
    assert.equal(b.state.score, day === 2 ? score : 0);
    assert.equal(+data.get(RUN).split(',')[2], day);
  });
}

test('a transient read fault cannot hide a deleted or replaced checkpoint', async t => {
  const { open, storage, data, location } = await browser(t);
  const a = open();
  a.game.start();
  const b = open();
  const c = open();
  hit(a);
  const changed = data.get(RUN);
  failNextRead(storage);
  b.click('new');
  assert.equal(b.state.mode, 'ready');
  assert.equal(data.get(RUN), changed);
  data.delete(RUN);
  failNextRead(storage);
  c.click();
  assert.equal(c.state.mode, 'ready');
  assert.equal(data.has(RUN), false);
  assert.equal(location.reloads, 2);
});

test('New run can start locally if storage stays blocked after the card appeared', async t => {
  const { open, storage, data, location } = await browser(t);
  const a = open();
  arrive(a);
  a.close();
  const b = open();
  assert.ok(b.offered());
  const previous = data.get(RUN);
  storage.readError = RUN;
  b.click('new');
  assert.equal(location.reloads, 0);
  assert.equal(b.state.mode, 'play');
  assert.equal(b.state.day, 1);
  assert.equal(b.state.score, 0);
  assert.equal(data.get(RUN), previous);
  b.game.move(0, -1);
  assert.ok(b.state.score > 0);
});

test('Resume must not trust a cached checkpoint when storage stays blocked', async t => {
  const { open, storage, data, location } = await browser(t);
  const a = open();
  arrive(a);
  a.close();
  const b = open();
  assert.ok(b.offered());
  data.delete(RUN);
  storage.readError = RUN;
  b.click();
  assert.equal(location.reloads, 1);
  assert.equal(b.state.mode, 'ready');
  assert.equal(data.has(RUN), false);
  const fresh = open();
  assert.equal(fresh.offered(), false);
  fresh.game.move(0, -1);
  assert.equal(fresh.state.mode, 'play');
});
