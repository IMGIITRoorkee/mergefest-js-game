import test from 'node:test';
import assert from 'node:assert/strict';
import { MENUS, BREAKFAST, CANTEEN } from '../src/data/menus.js';
import { PARTS, PLATES, dishFor, drawPlate, drawDinner, dinnerSpot, dinnerPosition } from '../src/sprites/meal.js';
import { generateDay } from '../src/game/level.js';
import { createGame } from '../src/game/game.js';
import { ROWS, CLOSES_IN } from '../src/game/config.js';

// A canvas that draws nothing, but remembers the colours it was given.
function fakeContext() {
  const colours = new Set();
  const ctx = new Proxy(
    {},
    {
      get: (target, key) => (key in target ? target[key] : () => {}),
      set: (target, key, value) => {
        if (key === 'fillStyle' || key === 'strokeStyle') colours.add(value);
        target[key] = value;
        return true;
      },
    },
  );
  return { ctx, colours };
}

const dishes = [...[...MENUS, ...BREAKFAST].map((d) => ['mess', d]), ...CANTEEN.map((d) => ['canteen', d])];

test('every dish is on a plate that exists, made of parts that exist', () => {
  for (const [, dish] of dishes) {
    assert.ok(PLATES.includes(dish.on), `${dish.name}: no plate called ${dish.on}`);
    assert.ok(dish.food.length > 0, `${dish.name} has no food`);
    for (const item of dish.food) {
      const [name, , topping] = Array.isArray(item) ? item : [item];
      assert.ok(PARTS[name], `${dish.name}: no part called ${name}`);
      if (name === 'katori' && topping) assert.ok(['beans', 'chana', 'cubes', 'balls', 'eggs', 'pakora', 'cream', 'nuts', 'specks', 'butter'].includes(topping), `${dish.name}: no topping called ${topping}`);
    }
    // Drawing it also checks there's room on that plate for that many parts.
    for (const eaten of [0, 0.5, 1]) assert.doesNotThrow(() => drawPlate(fakeContext().ctx, dish, eaten), dish.name);
  }
});

test('every dish has its own plate', () => {
  const looks = dishes.map(([, dish]) => JSON.stringify([dish.on, dish.food]));
  assert.equal(new Set(looks).size, dishes.length);
  for (const [place, dish] of dishes) assert.equal(dishFor({ place, menu: dish.name }), dish);
});

test('the spoon is only used for food you eat with one', () => {
  const SPOON = '#8f97a3';
  for (const [place, dish] of dishes) {
    const { ctx, colours } = fakeContext();
    const spot = dinnerSpot(15, place);
    const student = dinnerPosition(spot, { x: 7.5, y: 1.08 }, 1.5, false);
    drawDinner(ctx, 40, spot, 1.5, 5, student, false, { place, menu: dish.name });
    assert.equal(colours.has(SPOON), !dish.hands, dish.name);
  }
  assert.ok(dishes.some(([, d]) => d.hands) && dishes.some(([, d]) => !d.hands));
  for (const name of ['aloo paratha', 'chole bhature', 'pav bhaji']) assert.ok(MENUS.find((d) => d.name === name).hands, name);
});

test('the same seed still serves the same dinners', () => {
  // Expected dinners from generateDay(day, seed).menu after the bhawan walks changed the number of lane rolls.
  const before = {
    1: ['veg biryani', 'kheer', 'dal makhani', 'aloo paratha', 'malai kofta', 'egg curry'],
    42: ['gulab jamun', 'dal makhani', 'rajma chawal', 'chole bhature', 'rajma chawal', 'egg curry'],
    2026: ['malai kofta', 'malai kofta', 'chole bhature', 'paneer butter masala', 'egg curry', 'rajma chawal'],
  };
  for (const [seed, menus] of Object.entries(before)) {
    assert.deepEqual([1, 2, 3, 4, 5, 6].map((day) => generateDay(day, Number(seed)).menu), menus);
  }

  const canteen = { 5: 'cheese Maggi', 7: 'aloo paratha and chai', 42: 'bread omelette' };
  for (const [seed, menu] of Object.entries(canteen)) {
    const game = createGame({ seed: Number(seed) });
    for (const lane of game.state.level.lanes) {
      for (const key of ['fielders', 'ents', 'snacks', 'trees', 'blocks']) if (lane[key]) lane[key] = [];
      lane.match = null;
    }
    game.start();
    for (let t = 0; t < CLOSES_IN.early + 1; t += 1 / 60) game.step(1 / 60);
    for (let i = 0; i < ROWS - 1; i++) {
      game.move(0, -1);
      for (let t = 0; t < 0.15; t += 1 / 60) game.step(1 / 60);
    }
    assert.deepEqual([game.state.meal.place, game.state.meal.menu], ['canteen', menu]);
  }
});
