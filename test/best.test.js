import test from 'node:test';
import assert from 'node:assert/strict';
import { BEST_KEY, loadBest, settleBest } from '../src/best.js';
import { createGame } from '../src/game/game.js';
import { ROWS, LIVES, START } from '../src/game/config.js';

// A stand-in for localStorage. Two tabs of the same site share one of these.
function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
  };
}

// Private mode or storage turned off: even reaching localStorage throws.
function blocked() {
  throw new DOMException('The operation is insecure.', 'SecurityError');
}

// Opens the game the way src/index.js does: the best comes from storage when
// the tab loads, and is settled against storage again when a run ends.
function openTab(getStorage) {
  const tab = { over: null };
  tab.game = createGame({
    seed: 5,
    best: loadBest(getStorage),
    onEvent(type, data) {
      if (type !== 'over') return;
      Object.assign(data, settleBest(getStorage, data.best, data.newBest));
      tab.game.state.best = data.best;
      tab.over = data;
    },
  });
  return tab;
}

// Ends a run with exactly `score` points by walking into a monkey until the
// lives run out (the same trick as in game.test.js).
function finishRun(tab, score) {
  const { game } = tab;
  if (game.state.mode === 'over') game.restart();
  for (const lane of game.state.level.lanes) {
    if (lane.ents) lane.ents = [];
    if (lane.snacks) lane.snacks = [];
    if (lane.trees) lane.trees = [];
  }
  game.state.score = score;
  game.state.furthest = 0;
  game.state.level.lanes[ROWS - 2] = { type: 'path', kind: 'monkey', dir: 1, speed: 0, ents: [{ x: START.col, len: 1, phase: 0, look: 0 }], tufts: [] };
  for (let i = 0; i < LIVES; i++) {
    game.move(0, -1);
    for (let t = 0; t < 2.5; t += 1 / 60) game.step(1 / 60);
  }
  assert.equal(game.state.mode, 'over');
  return tab.over;
}

test('a worse run in a second tab does not wipe out the best', () => {
  const shared = memoryStorage();
  const storage = () => shared;
  const first = openTab(storage);
  const second = openTab(storage); // opened before the first tab saved anything

  assert.equal(finishRun(first, 500).newBest, true);
  const over = finishRun(second, 100);

  assert.equal(shared.getItem(BEST_KEY), '500', 'storage keeps the higher score');
  assert.equal(over.best, 500, 'the card in the second tab shows Best: 500');
  assert.equal(over.newBest, false, 'and does not call 100 a new best');
  assert.equal(openTab(storage).game.state.best, 500, 'a reload shows 500');
});

test('the higher score wins whichever tab finishes last', () => {
  const shared = memoryStorage();
  const storage = () => shared;
  const first = openTab(storage);
  const second = openTab(storage);

  finishRun(second, 100);
  assert.equal(finishRun(first, 500).newBest, true);
  assert.equal(shared.getItem(BEST_KEY), '500');
});

test('the second tab measures its next run against the real best', () => {
  const shared = memoryStorage();
  const storage = () => shared;
  const first = openTab(storage);
  const second = openTab(storage);

  finishRun(first, 500);
  finishRun(second, 100);
  assert.equal(finishRun(second, 400).newBest, false, '400 is not a new best after 500');
  assert.equal(finishRun(second, 600).newBest, true);
  assert.equal(shared.getItem(BEST_KEY), '600');
});

test('a tie with the score another tab saved is not a new best', () => {
  const shared = memoryStorage();
  const storage = () => shared;
  const second = openTab(storage);
  shared.setItem(BEST_KEY, '300');
  assert.equal(finishRun(second, 300).newBest, false);
});

test('junk in storage counts as no best', () => {
  for (const junk of ['banana', '-40', '', 'NaN']) {
    const shared = memoryStorage();
    shared.setItem(BEST_KEY, junk);
    assert.equal(loadBest(() => shared), 0, JSON.stringify(junk));
  }
});

test('the game still works with storage blocked, keeping the best for this visit', () => {
  const tab = openTab(blocked);
  assert.equal(tab.game.state.best, 0);
  assert.equal(finishRun(tab, 120).newBest, true);
  const over = finishRun(tab, 80);
  assert.equal(over.best, 120);
  assert.equal(over.newBest, false);
});

test('a full storage that refuses writes does not break the end of a run', () => {
  const full = memoryStorage();
  full.setItem(BEST_KEY, '50');
  full.setItem = () => {
    throw new DOMException('Quota exceeded', 'QuotaExceededError');
  };
  const over = finishRun(openTab(() => full), 90);
  assert.equal(over.best, 90);
  assert.equal(over.newBest, true);
});
