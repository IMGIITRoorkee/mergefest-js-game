import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { createRenderer, loadScenes } from '../src/render.js';
import { PRIVATE } from '../scripts/private-names.js';

// A canvas that remembers the colour of everything filled, and a page that
// remembers the canvases the renderer makes for its layers, such as the fog's.
function fakeCanvas() {
  const fills = [];
  const own = { fillStyle: '' };
  const ctx = new Proxy(own, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'fill' || key === 'fillRect') return () => fills.push(target.fillStyle);
      return () => ({ addColorStop() {}, width: 10 });
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  return { getContext: () => ctx, width: 0, height: 0, fills };
}

function fakePage(t) {
  const made = [];
  globalThis.document = { createElement: () => (made.push(fakeCanvas()), made.at(-1)) };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
  t.after(() => ['document', 'getComputedStyle'].forEach((key) => delete globalThis[key]));
  return made;
}

function board() {
  const canvas = fakeCanvas();
  const renderer = createRenderer(canvas);
  renderer.resize({ width: 900, height: 500, dpr: 1 });
  return [canvas, renderer];
}

const TABLE = '#7a4a2a'; // the edge of the dinner table
const FOG = { seed: 35982, day: 6 }; // has fog on day 6

// Day 4 of seed 3, one step from the mess.
function atDinner() {
  const game = createGame({ seed: 3, day: 4 });
  Object.assign(game.state.player, { row: 1, fromRow: 1, col: 7, fromCol: 7 });
  game.move(0, -1);
  for (let i = 0; i < 60 && game.state.mode !== 'won'; i++) game.step(1 / 60);
  assert.equal(game.state.mode, 'won');
  return game.state;
}

test('until scenes.js arrives, a foggy day has no fog and dinner has no table', (t) => {
  const made = fakePage(t);
  const [canvas, renderer] = board();
  const foggy = createGame(FOG).state;
  assert.equal(foggy.level.night, 'fog');
  renderer.draw(foggy, false);
  const layers = made.length;
  renderer.draw(foggy, false);
  assert.equal(made.length, layers, 'no fog layer');

  canvas.fills.length = 0;
  renderer.draw(atDinner(), false);
  assert.ok(!canvas.fills.includes(TABLE), 'no table');
});

test('scenes.js that arrives during a day or a dinner waits for the next one', async (t) => {
  const made = fakePage(t);
  const [, day] = board();
  const [canvas, meal] = board();
  const foggy = createGame(FOG).state;
  const dinner = atDinner();
  day.draw(foggy, false);
  meal.draw(dinner, false);
  await loadScenes();

  const layers = made.length;
  day.draw(foggy, false);
  assert.equal(made.length, layers, 'the day that had begun stays without fog');
  canvas.fills.length = 0;
  meal.draw(dinner, false);
  assert.ok(!canvas.fills.includes(TABLE), 'the dinner that had begun stays without a table');

  // A new day and a new dinner have them.
  day.draw(createGame(FOG).state, false);
  assert.ok(made.length > layers, 'fog on the next day');
  canvas.fills.length = 0;
  meal.draw(atDinner(), false);
  assert.ok(canvas.fills.includes(TABLE), 'a table at the next dinner');
});

test("the build never shortens scenes.js's names: the main file reads them by name", async () => {
  const scenes = await import('../src/scenes.js');
  for (const name of Object.keys(scenes)) assert.ok(!PRIVATE.includes(name), name);
});
