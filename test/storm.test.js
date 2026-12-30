import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { generateDay, hasRoute } from '../src/game/level.js';
import { COLS, ROWS, STORM } from '../src/game/config.js';
import en from '../src/i18n/en.js';
import { t as words } from '../src/i18n/t.js';
import { createCuePicker } from '../src/audio/cue.js';
import { createSynth } from '../src/audio/synth.js';
import { lampsAt, litSpots, stormLight } from '../src/sprites/nights.js';
import { createRenderer, loadScenes } from '../src/render.js';
import { phrase } from '../src/ui/announcer.js';

// The renderer draws fog and storms only once scenes.js has arrived.
await loadScenes();

const DEMO = 12; // has a storm on day 4
const FRAME = 1 / 60;
const says = en['night.storm'];
const jokes = en['joke.storm'];

function stormGame(onEvent) {
  const game = createGame({ seed: DEMO, day: 4, onEvent });
  game.start();
  game.state.safe = 999; // nothing hits, so the run goes on
  return game;
}

// When lightning struck and thunder was heard, in seconds, over a long run.
function listen(seconds) {
  let now = 0;
  const strikes = [];
  const thunder = [];
  const { state, step } = stormGame((type) => type === 'thunder' && thunder.push(now));
  state.level.closesAt = seconds; // or the canteen would shut and end the day
  while (now < seconds) {
    now += FRAME;
    const { age } = state.level.storm;
    step(FRAME);
    if (state.level.storm.age < age) strikes.push(now);
  }
  return { strikes, thunder };
}

test('the same seed and day always give the same storm, with puddles and a way through', () => {
  let storms = 0;
  for (let seed = 1; seed <= 400; seed++) {
    for (let day = 1; day <= 8; day++) {
      const level = generateDay(day, seed);
      if (level.night !== 'storm') {
        assert.ok(!('storm' in level));
        continue;
      }
      storms += 1;
      assert.ok(day >= 4, `a storm on day ${day}`);
      assert.deepEqual(level, generateDay(day, seed));
      assert.ok(level.lanes.some((lane) => lane.puddles?.length));
      assert.ok(hasRoute(level.lanes));
    }
  }
  assert.ok(storms > 50, `${storms} storms`);
});

test('the banner, the day message and the toast name the storm, and the toast adds a joke', () => {
  const events = [];
  const game = createGame({ seed: DEMO, day: 3, onEvent: (type, data) => events.push([type, data]) });
  game.start();
  Object.assign(game.state, { mode: 'won', wait: 0 });
  game.state.level.morning = true; // the breakfast run after day 3 is over too
  game.state.level.closesAt = 10;
  events.length = 0;
  game.step(FRAME);
  assert.ok(words(game.state.banner.says).endsWith(says));
  assert.ok(phrase(...events.find(([type]) => type === 'day')).includes(says));
  const toast = words(events.find(([type]) => type === 'toast')[1]);
  assert.ok(jokes.some((joke) => toast === `${says} ${joke}`), toast);
});

test('lightning strikes every few seconds, with thunder a moment after each', () => {
  const { strikes, thunder } = listen(120);
  assert.ok(strikes[0] < STORM.gap[1], 'the first one comes early in the day');
  for (let i = 1; i < strikes.length; i++) {
    const gap = strikes[i] - strikes[i - 1];
    assert.ok(gap >= STORM.gap[0] - FRAME && gap <= STORM.gap[1] + FRAME, `${gap} s apart`);
  }
  strikes.slice(0, -1).forEach((at, i) => assert.ok(Math.abs(thunder[i] - at - STORM.thunder) <= 2 * FRAME));
});

test('a pause and the countdown after it hold the storm', () => {
  const game = stormGame();
  for (let i = 0; i < 30; i++) game.step(FRAME);
  const before = structuredClone(game.state.level.storm);
  game.pause();
  for (let i = 0; i < 300; i++) game.step(FRAME);
  game.resume();
  for (let i = 0; i < 60; i++) game.step(FRAME);
  assert.deepEqual(game.state.level.storm, before);
});

test('a strike is one flash that only fades, and is over before the next', () => {
  assert.equal(stormLight(0), 1);
  for (let age = 0; age < 6; age += FRAME) assert.ok(stormLight(age + FRAME) <= stormLight(age));
  assert.equal(stormLight(STORM.fade), 0);
  assert.ok(STORM.fade < STORM.gap[0]);
  // So the light goes up and down once every gap, far below three a second.
  assert.ok(1 / STORM.gap[0] < 3);
});

test('with reduced motion the light changes only a little, and slowly', () => {
  for (let age = 0; age < 6; age += FRAME) {
    const light = stormLight(age, true);
    assert.ok(light >= 0 && light <= 0.3);
    assert.ok(Math.abs(stormLight(age + FRAME, true) - light) < 0.01, `a jump at ${age}`);
  }
});

// Between flashes, on day 15 as on any other: the whole row is lit wherever
// something moves, so nothing can come out of the dark within a second.
test('everything that can hit you, and every puddle, shows between flashes', () => {
  const rows = Array.from({ length: ROWS }, (_, r) => r);
  let checked = 0;
  for (let seed = 1; seed <= 400; seed++) {
    for (const day of [4, 8, 15]) {
      const game = createGame({ seed, day });
      const { lanes, storm } = game.state.level;
      if (!storm) continue;
      checked += 1;
      for (let second = 0; second < 5; second++) {
        const lit = litSpots(lanes, rows, storm);
        const shows = (x, y) => lit.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 0.8);
        lanes.forEach((lane, r) => {
          for (const e of lane.ents || []) {
            for (const x of [e.x, e.x + e.len / 2, e.x + e.len]) assert.ok(shows(x, r + 0.5), `${e.kind || lane.kind} in the dark`);
          }
          for (const c of lane.puddles || []) assert.ok(shows(c + 0.5, r + 0.5) && shows(c + 0.2, r + 0.5), 'puddle in the dark');
          for (const x of lampsAt(lane)) assert.ok(shows(x, r + 0.5), 'lamp in the dark');
        });
        for (let i = 0; i < 60; i++) game.step(FRAME);
      }
    }
  }
  assert.ok(checked > 40, `${checked} storms`);
});

// What the renderer lays over the whole board for the storm, at some age of the strike.
function overlays(t, age, reduced) {
  const drawn = [];
  const fakeCanvas = () => {
    const own = { globalAlpha: 1 };
    const ctx = new Proxy(own, {
      get(target, key) {
        if (key in target) return target[key];
        if (key === 'fillRect') return () => target.fillStyle === '#e6ebff' && drawn.push(['flash', target.globalAlpha]);
        if (key === 'drawImage') return (image) => image.width === 450 && drawn.push(['dark', target.globalAlpha]);
        if (key === 'restore') return () => (target.globalAlpha = 1);
        return () => ({ addColorStop() {}, width: 10 });
      },
    });
    return { getContext: () => ctx, width: 0, height: 0 };
  };
  globalThis.document = { createElement: fakeCanvas };
  t.after(() => delete globalThis.document);
  const { state } = createGame({ seed: DEMO, day: 4 });
  state.level.storm.age = age;
  const renderer = createRenderer(fakeCanvas());
  renderer.resize({ width: 900, height: 500, dpr: 1 });
  renderer.draw(state, reduced);
  return drawn;
}

test('a flash clears the dark and adds white, and reduced motion never gets the white', (t) => {
  assert.deepEqual(overlays(t, 0, false), [['dark', 0], ['flash', 0.35]]);
  assert.deepEqual(overlays(t, STORM.fade, false), [['dark', 1]]);
  for (const age of [0, 0.3, 1.2, 2]) {
    const drawn = overlays(t, age, true);
    assert.equal(drawn.length, 1);
    assert.ok(drawn[0][0] === 'dark' && drawn[0][1] >= 0.7);
  }
});

test('thunder is silent when muted, paused or off screen, and the synth can make it', (t) => {
  const play = { mode: 'play', paused: false };
  assert.equal(createCuePicker({ muted: true }).pick('thunder', undefined, play), null);
  assert.equal(createCuePicker().pick('thunder', undefined, { ...play, paused: true }), null);
  assert.equal(createCuePicker().pick('thunder', undefined, play, true), null);

  let started = 0;
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const node = () => ({ gain: param, frequency: param, Q: {}, connect: (to) => to, start: () => started++, stop() {} });
  class FakeAudio {
    state = 'running';
    sampleRate = 100;
    currentTime = 0;
    createBuffer = (_, length) => ({ getChannelData: () => new Float32Array(length) });
    createBufferSource = node;
    createGain = node;
    createOscillator = node;
    createBiquadFilter = node;
  }
  globalThis.window = { AudioContext: FakeAudio };
  t.after(() => delete globalThis.window);
  const synth = createSynth();
  synth.unlock();
  started = 0;
  synth.play('thunder');
  assert.ok(started >= 2, 'it makes a sound');
});
