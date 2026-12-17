import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRun, saveRun, clearRun } from '../src/progress.js';
import { LIVES, ROWS } from '../src/game/config.js';

const RUN = 'cross-to-the-mess:run';
const BEST = 'cross-to-the-mess:best';
const DAY = 24 * 60 * 60 * 1000;

// Create a valid checkpoint with default values.
// Individual tests can override the fields they need.
function run(changes = {}) {
  return Object.assign({
    runId: 'tab-a',
    seed: 3,
    day: 2,
    score: 350,
    lives: 2,
    usedLifeRows: [],
    version: 1,
    savedAt: Date.now(),
  }, changes);
}

// Replace a global property temporarily and restore its original
// value or getter after the test finishes.
function replaceGlobal(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);

  Object.defineProperty(globalThis, name, {
    configurable: true,
    writable: true,
    value,
  });

  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, name, original);
    } else {
      delete globalThis[name];
    }
  });
}

// Simulate localStorage using a Map.
// Each test gets its own storage, while boards created within
// the same test share their saved progress.
function storage(t) {
  const data = new Map();

  replaceGlobal(t, 'localStorage', {
    getItem(key) {
      return data.get(key) ?? null;
    },

    setItem(key, value) {
      data.set(key, String(value));
    },

    removeItem(key) {
      data.delete(key);
    },
  });
}

// Check that a saved run can be restored and that a different
// fixed seed cannot load progress from another campus.
test('a checkpoint survives saving and respects a fixed seed', (t) => {
  storage(t);

  assert.equal(loadRun(), null);

  const saved = run({ usedLifeRows: [5] });

  // Freeze time because saveRun updates the savedAt timestamp.
  t.mock.method(Date, 'now', () => saved.savedAt);

  saveRun(saved, true);

  assert.equal(loadRun(4), null);
  assert.deepEqual(loadRun(3), saved);
  assert.deepEqual(loadRun(), saved);
});

// Invalid or manually edited checkpoints should be ignored
// without interrupting the game.
test('corrupt or incompatible checkpoints are ignored', (t) => {
  storage(t);

  // Simulate malformed JSON in localStorage.
  localStorage.setItem(RUN, '{bad json');

  assert.equal(loadRun(), null);

  // Change one field at a time to check each validation rule.
  for (const change of [
    { version: 99 },
    { runId: '' },
    { seed: -1 },
    { day: 0 },
    { day: 1.5 },
    { score: -1 },
    { score: '20' },
    { lives: 0 },
    { lives: LIVES + 1 },
    { usedLifeRows: null },
    { usedLifeRows: [0] },
    { usedLifeRows: [ROWS - 1] },
    { usedLifeRows: [5, 5] },
    { savedAt: null },
  ]) {
    // Write directly to storage to bypass saveRun validation.
    localStorage.setItem(RUN, JSON.stringify(run(change)));

    assert.equal(loadRun(), null, JSON.stringify(change));
  }
});

// Check the 24-hour expiry rule and reject future timestamps.
test('expired and future checkpoints are ignored', (t) => {
  storage(t);

  const now = Date.now();

  // Keep the current time fixed throughout the test.
  t.mock.method(Date, 'now', () => now);

  // Test just before expiry, just after expiry and a future save.
  for (const age of [DAY - 1, DAY + 1, -1]) {
    localStorage.setItem(
      RUN,
      JSON.stringify(run({ savedAt: now - age }))
    );

    assert.equal(loadRun() !== null, age === DAY - 1);
  }
});

// An older tab should lose permission to update the checkpoint
// once another tab takes ownership of the run.
test('an old tab cannot overwrite, delete or revive a newer run', (t) => {
  storage(t);

  const old = run();

  // Tab A starts a run.
  saveRun(old, true);

  // Tab B takes ownership with a different run ID.
  saveRun(run({ runId: 'tab-b' }), true);

  const latest = loadRun();

  assert.equal(latest.runId, 'tab-b');

  // Tab A attempts to update and delete the newer checkpoint.
  old.lives = 1;

  saveRun(old);
  clearRun(old.runId);

  assert.deepEqual(loadRun(), latest);

  // Once Tab B finishes, Tab A must not restore its old progress.
  clearRun(latest.runId);

  assert.equal(localStorage.getItem(RUN), null);

  saveRun(old);

  assert.equal(loadRun(), null);
});

// Node caches index.js after its first import.
// Keep the registered game class so each test can create a fresh board.
let Board;

// Simulate the browser APIs required by the game so that
// the actual game and event handlers can run inside Node.js.
async function browser(t) {
  storage(t);

  replaceGlobal(t, 'window', new EventTarget());
  replaceGlobal(t, 'document', new EventTarget());

  // Advance the game manually using game.step() so tests
  // do not depend on real animation frames.
  replaceGlobal(t, 'requestAnimationFrame', () => 1);
  replaceGlobal(t, 'cancelAnimationFrame', () => {});

  // Provide the HTML element methods used by the game.
  replaceGlobal(t, 'HTMLElement', class {
    style = {
      setProperty() {},
    };

    getAttribute(name) {
      return name === 'seed' ? this.seed : null;
    }
  });

  // Capture the custom element registered by index.js.
  replaceGlobal(t, 'customElements', {
    get() {
      return Board;
    },

    define(name, component) {
      Board = component;
    },
  });

  // Canvas resizing is unnecessary for progress tests.
  replaceGlobal(t, 'ResizeObserver', class {
    observe() {}
    disconnect() {}
  });

  // Treat the board as visible so normal input handling is enabled.
  replaceGlobal(t, 'IntersectionObserver', class {
    constructor(callback) {
      this.callback = callback;
    }

    observe() {
      this.callback([{ isIntersecting: true }]);
    }

    disconnect() {}

    takeRecords() {
      return [];
    }
  });

  // Import the game after setting up the browser environment.
  await import('../src/index.js');

  // Mounting another board simulates reopening or reloading the page.
  return function mount(seed = null) {
    const nodes = new Map();

    // Return the same element for repeated queries so event
    // listeners remain attached to the correct buttons.
    function element(name) {
      if (!nodes.has(name)) {
        const node = new EventTarget();

        node.hidden = name === 'overlay' || name === 'new-run-btn';
        node.children = [];
        node.getContext = () => null;
        node.setAttribute = () => {};
        node.focus = () => {};

        node.classList = {
          add() {},
          remove() {},
          toggle() {},
        };

        nodes.set(name, node);
      }

      return nodes.get(name);
    }

    const board = new Board();

    board.seed = seed;

    // Simulate the shadow DOM used by the game interface.
    board.shadowRoot = {
      querySelector(selector) {
        return element(selector.split('"')[1]);
      },
    };

    board.connectedCallback();

    return {
      game: board.game,
      element,

      // Trigger the actual click handler registered by index.js.
      click(name) {
        element(name).dispatchEvent(new Event('click'));
      },

      // Remove listeners and stop the game when the board closes.
      close() {
        board.disconnectedCallback();
      },
    };
  };
}

// Place a stationary cycle on the player and let the game's
// collision logic handle the hit and any resulting game over.
function hit(game) {
  const { player, level } = game.state;

  level.lanes[player.row] = {
    type: 'road',
    kind: 'cycle',
    dir: 1,
    speed: 0,
    ents: [
      {
        x: player.col,
        len: 1,
        phase: 0,
      },
    ],
  };

  game.step(1 / 60);
}

// The game should remain playable when browser storage is disabled.
test('blocked storage does not stop gameplay', async (t) => {
  const mount = await browser(t);

  function blocked() {
    throw new Error('Storage disabled');
  }

  localStorage.getItem = blocked;
  localStorage.setItem = blocked;
  localStorage.removeItem = blocked;

  assert.equal(loadRun(), null);

  const board = mount('3');

  board.game.start();

  hit(board.game);

  assert.equal(board.game.state.lives, LIVES - 1);

  board.close();
});

// A checkpoint should be created on the first move and removed
// when the player loses the last life.
test('the first move saves a run and game over clears it', async (t) => {
  const mount = await browser(t);
  const board = mount('40');

  assert.equal(loadRun(), null);

  board.game.move(0, -1);

  assert.equal(loadRun().seed, 40);

  // Allow the first hop to finish before forcing a collision.
  for (let i = 0; i < 30; i++) {
    board.game.step(1 / 60);
  }

  assert.equal(loadRun().lives, LIVES);

  // Reduce the player to one life to trigger game over.
  board.game.state.lives = 1;

  hit(board.game);

  assert.equal(board.game.state.mode, 'over');
  assert.equal(localStorage.getItem(RUN), null);

  board.close();
});

// Check that the player must choose whether to continue and
// that losing a life is reflected in the next restored checkpoint.
test('Carry on waits for a choice and preserves damage across reloads', async (t) => {
  const mount = await browser(t);

  saveRun(run(), true);

  const board = mount();

  // Arrow keys should not start the game while the prompt is open.
  const key = new Event('keydown', {
    cancelable: true,
  });

  key.code = 'ArrowUp';

  window.dispatchEvent(key);

  assert.equal(board.game.state.mode, 'ready');
  assert.equal(board.element('overlay').hidden, false);
  assert.equal(board.element('new-run-btn').hidden, false);

  // Continue the saved run.
  board.click('overlay-btn');

  assert.equal(board.game.state.mode, 'play');
  assert.equal(board.element('overlay').hidden, true);

  // Continuing assigns a new run ID to prevent older tabs
  // from overwriting the resumed game.
  assert.notEqual(loadRun().runId, 'tab-a');

  hit(board.game);

  assert.equal(loadRun().lives, 1);

  board.close();

  // Simulate reloading the page after losing a life.
  const next = mount();

  assert.match(
    next.element('overlay-text').textContent,
    /1 life\b/
  );

  next.click('overlay-btn');

  const state = next.game.state;

  assert.deepEqual(
    [state.level.seed, state.day, state.score, state.lives],
    [3, 2, 350, 1]
  );

  next.close();
});

// Starting a new run should discard previous progress while
// respecting a seed explicitly supplied to the game.
test('Start a new run resets progress and keeps a fixed seed', async (t) => {
  const mount = await browser(t);

  saveRun(run({ usedLifeRows: [5] }), true);

  const board = mount('3');

  board.click('new-run-btn');

  const saved = loadRun();

  assert.notEqual(saved.runId, 'tab-a');

  assert.deepEqual(
    [saved.seed, saved.day, saved.score, saved.lives],
    [3, 1, 0, LIVES]
  );

  assert.deepEqual(saved.usedLifeRows, []);

  board.close();
});

// A collected heart should restore a life only once,
// even when the player reloads during the same day.
test('reloading keeps the extra life but removes the collected heart', async (t) => {
  const mount = await browser(t);

  saveRun(run(), true);

  const board = mount();

  board.click('overlay-btn');

  const state = board.game.state;
  const row = state.player.row - 1;

  // Seed 3 on day 2 generates a heart directly above the start.
  // Find its column so the normal movement logic collects it.
  const heart = state.level.lanes[row].snacks.find(
    s => s.kind === 'life'
  );

  assert.ok(
    heart,
    'Seed 3 on day 2 should have a heart above the start'
  );

  state.player.col = heart.col;

  board.game.move(0, -1);

  assert.equal(loadRun().lives, 3);
  assert.deepEqual(loadRun().usedLifeRows, [row]);

  // The checkpoint retains the score from the start of the day.
  // The best score still includes points earned during the day.
  assert.equal(loadRun().score, 350);
  assert.ok(state.score > 350);

  assert.equal(
    Number(localStorage.getItem(BEST)),
    state.score
  );

  board.close();

  // After reloading, the extra life should remain and the
  // previously collected heart should be absent.
  const next = mount();
  const restored = next.game.state;

  assert.equal(restored.lives, 3);
  assert.equal(restored.score, 350);

  assert.equal(
    restored.level.lanes[row].snacks.some(
      s => s.kind === 'life'
    ),
    false
  );

  next.close();
});

// Reaching the destination should save the next day's checkpoint
// immediately, even if the page closes during the meal animation.
test('arrival saves the next day before the meal animation ends', async (t) => {
  const mount = await browser(t);

  saveRun(run({ usedLifeRows: [5] }), true);

  const board = mount();

  board.click('overlay-btn');

  const state = board.game.state;

  // Place the player one step away from the destination.
  state.player.row = 1;

  board.game.move(0, -1);

  // The meal animation is still active at this point.
  assert.equal(state.mode, 'won');

  const saved = loadRun();

  assert.equal(saved.day, 3);
  assert.ok(saved.score > 350);
  assert.equal(saved.score, state.score);
  assert.equal(saved.lives, 2);

  // Hearts can be collected again on a new day.
  assert.deepEqual(saved.usedLifeRows, []);

  board.close();
});

// A continue prompt may become outdated if another tab
// starts or resumes a run while the prompt remains open.
test('a stale Carry on prompt reloads instead of replacing progress', async (t) => {
  const mount = await browser(t);

  let reloads = 0;

  // Count reload requests without actually refreshing the page.
  window.location = {
    reload() {
      reloads++;
    },
  };

  saveRun(run(), true);

  const board = mount();

  // Another tab replaces the saved checkpoint.
  saveRun(run({
    runId: 'tab-b',
    lives: 1,
  }), true);

  board.click('overlay-btn');

  // The original tab should reload and leave the newer save intact.
  assert.equal(reloads, 1);
  assert.equal(loadRun().runId, 'tab-b');
  assert.equal(loadRun().lives, 1);

  board.close();
});

// A higher best score achieved in another tab should remain
// available when the current game ends.
test('a higher best from another tab survives game over', async (t) => {
  const mount = await browser(t);
  const board = mount('3');

  board.game.start();

  // Simulate another tab saving a higher score.
  localStorage.setItem(BEST, '900');

  // The mock storage does not automatically dispatch browser
  // storage events, so trigger the notification manually.
  const event = new Event('storage');

  event.key = BEST;

  window.dispatchEvent(event);

  assert.equal(board.game.state.best, 900);

  // End the current run with a lower score.
  board.game.state.lives = 1;

  hit(board.game);

  // Both storage and the game-over screen should retain the higher score.
  assert.equal(localStorage.getItem(BEST), '900');

  assert.match(
    board.element('overlay-text').textContent,
    /Best: 900/
  );

  board.close();
});

test('a newer tab taking ownership stops the older board', async (t) => {
  const mount = await browser(t);
  const boardA = mount('3');
  boardA.game.start();

  const boardB = mount('3');
  boardB.click('overlay-btn');

  const event = new Event('storage');
  event.key = RUN;
  window.dispatchEvent(event);

  assert.equal(boardA.game.state.paused, true);
  assert.equal(boardA.element('overlay').hidden, false);
  assert.equal(boardA.element('overlay-btn').textContent, 'Reload');

  assert.equal(boardB.game.state.paused, false);
  assert.equal(boardB.element('overlay').hidden, true);

  const tabBRunId = loadRun().runId;
  const tabBLives = loadRun().lives;

  // Late collision on the displaced board must not affect Tab B's checkpoint.
  hit(boardA.game);
  assert.equal(loadRun().runId, tabBRunId);
  assert.equal(loadRun().lives, tabBLives);

  boardA.close();
  boardB.close();
});

test('reloading a displaced tab preserves the actual owner\'s remaining lives', async (t) => {
  const mount = await browser(t);
  const boardA = mount('3');
  boardA.game.start();

  const boardB = mount('3');
  boardB.click('overlay-btn');

  const event = new Event('storage');
  event.key = RUN;
  window.dispatchEvent(event);

  hit(boardB.game);
  assert.equal(loadRun().lives, 2);

  boardA.close();
  const reloadedA = mount('3');
  assert.equal(reloadedA.game.state.lives, 2);
  assert.match(reloadedA.element('overlay-text').textContent, /2 lives/);

  reloadedA.close();
  boardB.close();
});

test('delayed storage events cannot allow stale movement', async (t) => {
  const mount = await browser(t);
  const board = mount('3');
  board.game.start();

  const startRow = board.game.state.player.row;

  // Replace checkpoint without dispatching a storage event.
  saveRun(run({ runId: 'tab-b' }), true);

  const keyEvent = new Event('keydown');
  keyEvent.code = 'ArrowUp';
  window.dispatchEvent(keyEvent);

  assert.equal(board.game.state.paused, true);
  assert.equal(board.element('overlay').hidden, false);
  assert.equal(board.element('overlay-btn').textContent, 'Reload');
  assert.equal(board.game.state.player.row, startRow);

  board.close();
});

test('a deleted checkpoint prevents a paused board from resuming', async (t) => {
  const mount = await browser(t);
  const board = mount('3');
  board.game.start();
  board.game.pause();

  localStorage.removeItem(RUN);
  board.click('overlay-btn');

  assert.equal(board.game.state.paused, true);
  assert.equal(board.element('overlay').hidden, false);
  assert.equal(board.element('overlay-btn').textContent, 'Reload');
  assert.equal(loadRun(), null);

  board.close();
});

test('a stale Start a new run button protects newer progress', async (t) => {
  const mount = await browser(t);
  let reloads = 0;
  window.location = {
    reload() {
      reloads++;
    },
  };

  saveRun(run(), true);
  const board = mount();

  saveRun(run({ runId: 'tab-b', lives: 1 }), true);
  board.click('new-run-btn');

  assert.equal(reloads, 1);
  assert.equal(loadRun().runId, 'tab-b');
  assert.equal(loadRun().lives, 1);

  board.close();
});

test('a temporary storage read failure does not displace the player', async (t) => {
  const mount = await browser(t);
  const board = mount('3');
  board.game.start();

  const startRow = board.game.state.player.row;
  const originalGetItem = localStorage.getItem.bind(localStorage);

  localStorage.getItem = () => {
    throw new Error('storage read blocked');
  };

  try {
    const keyEvent = new Event('keydown');
  keyEvent.code = 'ArrowUp';
  window.dispatchEvent(keyEvent);
  } finally {
    localStorage.getItem = originalGetItem;
  }

  assert.equal(board.element('overlay').hidden, true);
  assert.equal(board.game.state.paused, false);
  assert.ok(board.game.state.player.row < startRow);

  board.close();
});

test('a temporary storage write failure does not displace the player', async (t) => {
  const mount = await browser(t);
  const board = mount('3');
  board.game.start();

  const originalSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = () => {
    throw new Error('quota exceeded');
  };

  try {
    hit(board.game);
  } finally {
    localStorage.setItem = originalSetItem;
  }

  assert.equal(board.game.state.lives, 2);
  assert.equal(board.element('overlay').hidden, true);
  assert.equal(board.game.state.paused, false);

  board.close();
});

test('storage recovery allows subsequent checkpoint saves', async (t) => {
  const mount = await browser(t);
  const board = mount('3');
  board.game.start();

  const originalSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = () => {
    throw new Error('quota exceeded');
  };

  try {
    hit(board.game);
    assert.equal(board.game.state.lives, 2);
  } finally {
    localStorage.setItem = originalSetItem;
  }

  for (let i = 0; i < 120; i++) board.game.step(1 / 60);
  hit(board.game);
  assert.equal(board.game.state.lives, 1);
  assert.equal(loadRun().lives, 1);

  board.close();
});

test('storage recovery detects ownership taken by another tab', async (t) => {
  const mount = await browser(t);
  const board = mount('3');
  board.game.start();

  const originalGetItem = localStorage.getItem.bind(localStorage);
  localStorage.getItem = () => {
    throw new Error('storage read blocked');
  };

  // Another tab writes to the underlying storage while this tab's reads fail.
  saveRun(run({ runId: 'tab-b' }), true);

  localStorage.getItem = originalGetItem;
  const keyEvent = new Event('keydown');
  keyEvent.code = 'ArrowUp';
  window.dispatchEvent(keyEvent);

  assert.equal(board.game.state.paused, true);
  assert.equal(board.element('overlay').hidden, false);
  assert.equal(board.element('overlay-btn').textContent, 'Reload');
  assert.equal(loadRun().runId, 'tab-b');

  board.close();
});