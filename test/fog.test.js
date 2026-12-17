import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { generateDay, SPEED_RANGE } from '../src/game/level.js';
import { COLS, ROWS, HOP_TIME, dayDifficulty } from '../src/game/config.js';
import { KINDS } from '../src/game/kinds.js';
import { SIGHT, createFog, fogAt } from '../src/sprites/nights.js';
import { createRenderer } from '../src/render.js';

const DEMO = 21500; // has fog on day 6
const CLEAR = 0.1; // this much fog is hardly there
const HAZY = 0.6; // this much still shows what's behind it
const FRAME = 1 / 60;
const fastest = (kind, day) => KINDS[kind].speed * dayDifficulty(day).speed * SPEED_RANGE[1];

test('a foggy day is built like a clear one', () => {
  const { night, lanes } = generateDay(6, DEMO);
  assert.equal(night, 'fog');
  for (const lane of lanes) assert.ok(!lane.puddles && lane.kind !== 'crowd');
});

// Plays it out with the real rules: one thing on the board, at every distance,
// and a student who waits or takes one step at some moment. If it's a hit within
// a second, all of that thing that's on the board was in the clear to begin with.
test('on day 15, whatever hits you within a second of now is in the clear', () => {
  const game = createGame({ seed: 5, day: 15 });
  const { state } = game;
  for (const lane of state.level.lanes) Object.assign(lane, { trees: [], blocks: [], snacks: [], ents: [], nap: null });
  const row = 12;

  function hitsWithinASecond(lane, thing, col, [dc, dr], wait) {
    Object.assign(state, { mode: 'play', lives: 3, clock: 0, hurt: 0, hurtAt: null, safe: 0, fx: [], queued: null });
    Object.assign(state.player, { col, row, fromCol: col, fromRow: row, hop: 1, slide: false });
    lane.ents = [thing];
    const from = thing.x;
    for (let i = 0; i < 60; i++) {
      if (i === wait) game.move(dc, dr);
      game.step(FRAME);
      // Something that left on the far side and came back in wasn't far away in
      // the fog: it was off the board, as on a clear night.
      if (state.hurtAt) return (thing.x - from) * lane.dir >= 0;
    }
    return false;
  }

  for (const [kind, { len }] of Object.entries(KINDS)) {
    let hits = 0;
    for (const dir of [1, -1]) {
      for (const [dc, dr] of [[0, 0], [1, 0], [-1, 0], [0, -1], [0, 1]]) {
        const lane = state.level.lanes[row + dr];
        Object.assign(lane, { kind, dir, speed: fastest(kind, 15) });
        for (const col of [1, 7, 13]) {
          for (const wait of [0, 30, 52]) {
            for (let x = -len; x < COLS; x += 0.2) {
              if (!hitsWithinASecond(lane, { x, len, phase: 0, look: 0 }, col, [dc, dr], wait)) continue;
              hits += 1;
              for (const part of [Math.max(0, x), Math.min(COLS, x + len)]) {
                const fog = fogAt(part - (col + 0.5), Math.abs(dr) + 0.4);
                assert.ok(fog <= CLEAR, `${kind} ${(part - col - 0.5).toFixed(1)} tiles away is ${fog.toFixed(2)} in fog`);
              }
            }
          }
        }
        lane.ents = [];
      }
    }
    assert.ok(hits > 50, `${kind} only hit ${hits} times`);
  }
});

// The same for a student who runs the whole second. Each step is HOP_TIME, so
// they get up to nine tiles away, and what's coming there must still show.
test('on day 15, whatever you could run into within a second shows through the fog', () => {
  const steps = Math.floor(1 / HOP_TIME);
  for (const [kind, { len }] of Object.entries(KINDS)) {
    for (let up = 0; up <= steps; up++) {
      const far = fastest(kind, 15) + 0.2 + len + (steps - up); // the other steps go sideways
      const fog = fogAt(Math.min(far, COLS - 0.5), up + 0.4);
      assert.ok(fog <= HAZY, `${kind} ${up} rows up is ${fog.toFixed(2)} in fog`);
    }
  }
});

test('the sight distance covers the fastest thing on every day, however late', () => {
  for (const day of [1, 15, 16, 100]) {
    for (const [kind, { len }] of Object.entries(KINDS)) {
      assert.ok(SIGHT >= fastest(kind, day) * (1 + HOP_TIME) + len, `${kind} on day ${day}`);
    }
  }
  for (const y of [0, 1.5]) assert.ok(fogAt(SIGHT, y) <= CLEAR + 1e-9);
});

test('fog gets thicker with distance, and hides what is far away', () => {
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1]]) {
    for (let d = 0; d < 30; d += 0.5) assert.ok(fogAt(dc * (d + 0.5), dr * (d + 0.5)) >= fogAt(dc * d, dr * d));
  }
  assert.equal(fogAt(0, 0), 0);
  assert.ok(fogAt(0, 5) > 0.3, 'shows on a computer, where you see about five rows ahead');
  assert.ok(fogAt(0, ROWS) >= 0.9);
});

// A canvas that draws nothing and notes what it's asked to fill. Any canvas made
// with document.createElement goes into `made`.
function fakeCanvas() {
  const fills = [];
  const own = { fills, transform: null, globalCompositeOperation: 'source-over' };
  const ctx = new Proxy(own, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'setTransform') return (...m) => (target.transform = m);
      if (key === 'fillRect') return () => fills.push({ m: target.transform, how: target.globalCompositeOperation });
      return () => ({ addColorStop() {}, width: 10 });
    },
  });
  return { getContext: () => ctx, width: 0, height: 0, fills };
}

function fakePage(t, { reduced = false } = {}) {
  const made = [];
  globalThis.document = { createElement: () => (made.push(fakeCanvas()), made[made.length - 1]) };
  globalThis.window = { matchMedia: () => ({ matches: reduced }) };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
  t.after(() => ['document', 'window', 'getComputedStyle'].forEach((key) => delete globalThis[key]));
  return made;
}

// The fills of the fog layer in one frame, drawn by the real renderer.
function fogFrames(t, { reduced, width = 900, height = 500, times }) {
  const made = fakePage(t, { reduced });
  let now = 0;
  t.mock.method(performance, 'now', () => now * 1000);
  const { state } = createGame({ seed: DEMO, day: 6 });
  const renderer = createRenderer(fakeCanvas());
  renderer.resize({ width, height, dpr: 1 });
  return times.map((time) => {
    now = time;
    if (made[0]) made[0].fills.length = 0;
    renderer.draw(state);
    return [...made[0].fills];
  });
}

test('the fog drifts slowly, and only its clouds move', (t) => {
  const [a, b] = fogFrames(t, { times: [10, 11] });
  assert.equal(a.length, 3, 'the haze and two sets of clouds');
  assert.deepEqual(a[0], b[0], 'the haze, which is what hides things, stays put');
  for (const i of [1, 2]) {
    const tiles = Math.abs(a[i].m[4] - b[i].m[4]) / (60 / 4); // a tile is 60 px, the layer a quarter of that
    assert.ok(tiles > 0.1 && tiles < 1, `${tiles} tiles in a second`);
    assert.equal(a[i].how, 'source-atop', 'clouds colour the fog without making it thicker');
  }
});

test('the fog stands completely still with reduced motion', (t) => {
  const [a, b, c] = fogFrames(t, { reduced: true, times: [10, 11, 500] });
  assert.equal(a.length, 3);
  assert.deepEqual(a, b);
  assert.deepEqual(a, c);
});

test('you see as many tiles far on a narrow board as on a wide one', (t) => {
  const tiles = [[390, 34], [896, 896 / 15]].map(([width, tile]) => {
    const [[haze]] = fogFrames(t, { width, times: [1] });
    return [haze.m[0], haze.m[3]].map((px) => (px / (tile / 4)).toFixed(6));
  });
  assert.deepEqual(tiles[0], tiles[1]);
  assert.ok(Number(tiles[0][0]) >= SIGHT);
});
