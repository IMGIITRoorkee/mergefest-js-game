import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { CHECKPOINT } from '../src/data/route.js';
import { dropCard } from '../src/game/level.js';
import { START, LIVES, HURT_TIME, SAFE_TIME, HOLD_STEP } from '../src/game/config.js';
import { t } from '../src/i18n/t.js';

// A game with nothing in the way, and the toasts it shows.
function setup(seed = 42) {
  const toasts = [];
  const game = createGame({ seed, onEvent: (type, data) => type === 'toast' && toasts.push(t(data)) });
  clear(game);
  return { game, toasts, lanes: game.state.level.lanes };
}

function clear(game) {
  for (const lane of game.state.level.lanes) {
    for (const what of ['ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[what]) lane[what] = [];
  }
}

// Every "Checkpoint!" that has floated up, even after it fades.
const floated = new WeakMap();
function run(game, seconds) {
  if (!floated.has(game)) floated.set(game, new Set());
  for (let s = 0; s < seconds; s += 1 / 60) {
    game.step(1 / 60);
    for (const f of game.state.fx) if (f.says?.id === 'checkpoint') floated.get(game).add(f);
  }
}

function walk(game, dc, dr, steps) {
  for (let i = 0; i < steps; i++) {
    game.move(dc, dr);
    run(game, 0.2);
  }
}

// The first LBS lane on the way up, and the roads just above and below LBS.
const rows = (lanes) => {
  const lbs = lanes.findLastIndex((l) => l.area === 'lbs');
  const above = lanes.findLastIndex((l, r) => r < lbs && l.type === 'road');
  const below = lanes.findIndex((l, r) => r > lbs && l.type === 'road');
  return { lbs, above, below };
};

// A cycle standing still on `row`, in the student's column.
function cycleAt(game, row) {
  Object.assign(game.state.level.lanes[row], { kind: 'cycle', dir: 1, speed: 0, ents: [{ x: game.state.player.col, len: 1, phase: 0 }] });
}

const checkpointFx = (game) => [...floated.get(game)];

test('LBS ground is 11 steps from the start, on grass', () => {
  const { lanes } = setup();
  const { lbs } = rows(lanes);
  assert.equal(START.row - lbs, 11);
  assert.equal(lanes[lbs].type, 'grass');
});

test('a hit before LBS ground sends the student back to the LHC', () => {
  const { game, toasts, lanes } = setup();
  const { below } = rows(lanes);
  walk(game, 0, -1, START.row - below - 1);
  cycleAt(game, below);
  walk(game, 0, -1, 1);
  assert.equal(game.state.lives, LIVES - 1);
  assert.equal(game.state.checkpoint, null);
  assert.match(toasts.at(-1), /Back to LHC\.$/);
  run(game, HURT_TIME);
  assert.deepEqual([game.state.player.col, game.state.player.row], [START.col, START.row]);
});

test('reaching LBS ground floats "Checkpoint!" once, and a hit after it sends the student back there', () => {
  const { game, toasts, lanes } = setup();
  const { lbs, above } = rows(lanes);
  walk(game, 0, -1, START.row - lbs - 1);
  walk(game, -1, 0, 2); // so the checkpoint isn't in the starting column
  walk(game, 0, -1, 1);
  const tile = { col: START.col - 2, row: lbs };
  assert.deepEqual(game.state.checkpoint, tile);
  assert.equal(checkpointFx(game).length, 1);
  assert.equal(t(checkpointFx(game)[0].says), 'Checkpoint!');

  walk(game, 0, -1, lbs - above - 1);
  walk(game, 1, 0, 1); // the checkpoint stays where the student first stepped onto LBS
  assert.equal(checkpointFx(game).length, 1);
  const score = game.state.score;
  cycleAt(game, above);
  walk(game, 0, -1, 1);
  assert.equal(game.state.lives, LIVES - 1);
  assert.match(toasts.at(-1), /Back to LBS ground\.$/);
  run(game, HURT_TIME);
  assert.deepEqual([game.state.player.col, game.state.player.row], [tile.col, tile.row]);
  assert.ok(game.state.safe > 0 && game.state.safe <= SAFE_TIME, 'safe for a moment after getting up');

  // Walking the same ground again scores nothing.
  walk(game, 0, -1, lbs - above - 1);
  assert.equal(game.state.score, score);
});

test('a hit after walking back below LBS ground still goes back to the checkpoint', () => {
  const { game, toasts, lanes } = setup();
  const { lbs, below } = rows(lanes);
  walk(game, 0, -1, START.row - lbs);
  const tile = game.state.checkpoint;
  assert.ok(tile);
  walk(game, 0, 1, below - lbs - 1);
  cycleAt(game, below);
  walk(game, 0, 1, 1);
  assert.equal(game.state.lives, LIVES - 1);
  assert.match(toasts.at(-1), /Back to LBS ground\.$/);
  run(game, HURT_TIME);
  assert.deepEqual([game.state.player.col, game.state.player.row], [tile.col, tile.row]);
});

test('a new day and "Run again" clear the checkpoint', () => {
  const { game, toasts } = setup();
  walk(game, 0, -1, START.row); // all the way to the mess
  assert.equal(game.state.mode, 'won');
  for (let i = 0; i < 600 && game.state.day === 1; i++) run(game, 1 / 60);
  assert.equal(game.state.day, 2);
  assert.equal(game.state.checkpoint, null);

  // The first hit of the new day, after LBS on the day before, goes to the LHC.
  clear(game);
  const { below } = rows(game.state.level.lanes);
  walk(game, 0, -1, START.row - below - 1);
  cycleAt(game, below);
  walk(game, 0, -1, 1);
  assert.match(toasts.at(-1), /Back to LHC\.$/);

  run(game, HURT_TIME);
  clear(game);
  walk(game, 0, -1, START.row - rows(game.state.level.lanes).lbs);
  assert.ok(game.state.checkpoint);
  game.restart();
  assert.equal(game.state.checkpoint, null);
  assert.deepEqual([game.state.player.col, game.state.player.row], [START.col, START.row]);
});

test('a card stolen after the checkpoint is dropped where it can be fetched from there in time', () => {
  const { lanes } = setup();
  const { lbs, above } = rows(lanes);
  const checkpoint = { col: START.col, row: lbs };
  // Hit just above LBS, with only time for the walk from the checkpoint.
  const steps = (lbs - 0) + 2;
  const timeLeft = steps * HOLD_STEP * 1.5 + HURT_TIME;
  assert.equal(dropCard(lanes, START.col, above, timeLeft), null, 'no time from the LHC');
  const card = dropCard(lanes, START.col, above, timeLeft, checkpoint);
  assert.ok(card, 'a card from the checkpoint');
  assert.equal(lanes[card.row].type, 'grass');
});

test('walks without LBS respawn on grass and name the actual checkpoint', () => {
  for (const [seed, place] of [[12, 'SAC'], [2, 'Tennis courts'], [5, 'Earth Sciences']]) {
    const { game, toasts, lanes } = setup(seed);
    walk(game, 0, -1, START.row - CHECKPOINT);
    const tile = { col: START.col, row: CHECKPOINT };
    assert.deepEqual(game.state.checkpoint, tile);
    const road = lanes.findLastIndex((l, r) => r < CHECKPOINT && l.type === 'road');
    cycleAt(game, road);
    walk(game, 0, -1, CHECKPOINT - road);
    assert.ok(toasts.at(-1).endsWith('Back to ' + place + '.'));
    run(game, HURT_TIME);
    assert.deepEqual([game.state.player.col, game.state.player.row], [tile.col, tile.row]);
  }
});
