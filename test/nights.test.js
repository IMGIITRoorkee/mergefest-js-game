import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateDay, advanceLanes, hasRoute, isBlocked } from '../src/game/level.js';
import { createGame, playerPosition } from '../src/game/game.js';
import { COLS, ROWS, START, LIVES, HOP_TIME, SNACKS, CLOSES_IN } from '../src/game/config.js';
import { litSpots } from '../src/sprites/nights.js';
import { HIT } from '../src/data/messages.js';
import { createRng } from '../src/engine/rng.js';
import { NIGHTS, EVENT_CHANCE, nightSays } from '../src/data/nights.js';

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7717 + 3);
const DAYS = [1, 2, 3, 5, 8, 12];
const FRAME = 1 / 60;

// Every day from SEEDS and DAYS with this event (null for none).
function daysWith(night) {
  return SEEDS.flatMap((seed) => DAYS.map((day) => generateDay(day, seed))).filter((level) => level.night === night);
}

function run(game, seconds) {
  for (let i = 0; i < Math.round(seconds / FRAME); i++) game.step(FRAME);
}

// A game that has just started this day, as if the day before had been won.
function gameOn(day, seed) {
  const toasts = [];
  const game = createGame({ seed, onEvent: (type, data) => type === 'toast' && toasts.push(data) });
  game.start();
  Object.assign(game.state, { mode: 'won', wait: 0, day: day - 1 });
  game.state.level.closesAt = day > CLOSES_IN.earlyDays + 1 ? CLOSES_IN.later : CLOSES_IN.early;
  game.step(FRAME);
  assert.equal(game.state.day, day);
  return { game, toasts };
}

test('the same seed and day always give the same event', () => {
  for (const seed of SEEDS) for (const day of DAYS) assert.deepEqual(generateDay(day, seed), generateDay(day, seed));
});

test('seed 74 has all three events early on, for trying them out', () => {
  const nights = [1, 2, 3, 4, 5].map((day) => generateDay(day, 74).night);
  assert.deepEqual(nights, [null, 'rain', 'thomso', null, 'powercut']);
});

test('day 1 never has an event, and each event waits for its first day', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    assert.equal(generateDay(1, seed).night, null);
    assert.notEqual(generateDay(2, seed).night, 'thomso');
  }
});

test('events come about as often as EVENT_CHANCE says, and not in runs', () => {
  let days = 0;
  let events = 0;
  let next = 0;
  const seen = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    for (let day = 2; day <= 8; day++) {
      const { night } = generateDay(day, seed);
      days += 1;
      if (!night) continue;
      seen.add(night);
      events += 1;
      if (generateDay(day + 1, seed).night) next += 1;
    }
  }
  assert.equal(seen.size, NIGHTS.length);
  assert.ok(Math.abs(events / days - EVENT_CHANCE) < 0.05, `${events / days} of days`);
  assert.ok(Math.abs(next / events - EVENT_CHANCE) < 0.07, `${next / events} of days after an event`);
});

// The fingerprint was taken from the game before it had night events. It
// changes if you change how days are built: if you meant to, put in the new one.
test('take the event away and every day is what it was before there were events', () => {
  const hash = createHash('sha256');
  for (const seed of SEEDS) {
    for (const day of DAYS) {
      const { night, ...level } = generateDay(day, seed);
      for (const lane of level.lanes) {
        delete lane.puddles;
        if (lane.kind === 'crowd') for (const key of ['kind', 'dir', 'speed', 'ents']) delete lane[key];
      }
      hash.update(JSON.stringify(level));
    }
  }
  assert.equal(hash.digest('hex'), '1a5fb0647e1d31aa31f0892f09eef6bb8a65dc87f4c72e58b8ce37f7d87a4225');
});

test('the banner and a toast name the event', () => {
  const { game, toasts } = gameOn(5, 74);
  assert.match(game.state.banner.text, /^Day 5: \w+ mess\. The power has gone\.$/);
  assert.deepEqual(toasts, ['The power has gone.']);

  const quiet = gameOn(4, 74);
  assert.match(quiet.game.state.banner.text, /^Day 4: \w+ mess$/);
  assert.deepEqual(quiet.toasts, []);
});

test('an event on the day the mess starts shutting sooner shares its toast', () => {
  const { toasts } = gameOn(3, 74);
  assert.deepEqual(toasts, [`${nightSays('thomso')} From today the mess shuts after ${CLOSES_IN.later} seconds.`]);
});

const SIDES = [[0, -1], [1, 0], [-1, 0], [0, 1]];

// A bare board with one puddle, and the student one step away from it.
function puddleGame([dc, dr]) {
  const game = createGame({ seed: 5 });
  const row = 18; // the main road
  const col = START.col;
  game.state.level.lanes.forEach((lane) => Object.assign(lane, { trees: [], blocks: [], snacks: [], ents: [] }));
  game.state.level.lanes[row].puddles = [col];
  Object.assign(game.state.player, { col: col - dc, row: row - dr, fromCol: col - dc, fromRow: row - dr });
  return { game, row, col, lanes: game.state.level.lanes };
}

test('a puddle slides you exactly one tile on, whichever way you step in', () => {
  for (const [dc, dr] of SIDES) {
    const { game, row, col } = puddleGame([dc, dr]);
    game.move(dc, dr);
    assert.deepEqual([game.state.player.col, game.state.player.row], [col, row], 'onto the puddle first');
    run(game, 1);
    assert.deepEqual([game.state.player.col, game.state.player.row], [col + dc, row + dr]);
    assert.equal(game.state.lives, LIVES);
  }
});

test('a key pressed on the way in waits for the slide to end', () => {
  const { game, row, col } = puddleGame([0, -1]);
  game.move(0, -1);
  game.step(FRAME);
  game.move(1, 0);
  run(game, 1);
  assert.deepEqual([game.state.player.col, game.state.player.row], [col + 1, row - 1]);
});

test('a slide scores and picks up snacks like a step', () => {
  const { game, row, col, lanes } = puddleGame([0, -1]);
  game.state.furthest = row + 1;
  lanes[row - 1].snacks = [{ col, kind: 'samosa' }];
  game.move(0, -1);
  run(game, 1);
  assert.equal(game.state.score, 10 + 10 + SNACKS.samosa.points);
});

test('sliding into something that moves is a hit', () => {
  const { game, row, col, lanes } = puddleGame([0, -1]);
  Object.assign(lanes[row - 1], { kind: 'cycle', dir: 1, speed: 0, ents: [{ x: col, len: 1, phase: 0, look: 0 }] });
  game.move(0, -1);
  run(game, HOP_TIME);
  assert.equal(game.state.lives, LIVES, 'not before the slide');
  run(game, HOP_TIME + 0.05);
  assert.equal(game.state.lives, LIVES - 1);
  assert.equal(game.state.hurtAt.row, row - 1);
});

test('with reduced motion a slide is drawn as one jump, when the rules change lanes', () => {
  const p = { fromCol: 7, fromRow: 18, col: 7, row: 17, slide: true };
  for (let hop = 0; hop <= 1; hop += 0.05) {
    const { row } = playerPosition({ ...p, hop }, true);
    assert.equal(row, Math.round(playerPosition({ ...p, hop }).row));
  }
  assert.ok(playerPosition({ ...p, hop: 0.2, slide: false }, true).row % 1 !== 0, 'a normal step still moves');
});

test('puddles lie on roads and paths, only where every slide is safe', () => {
  const levels = daysWith('rain');
  assert.ok(levels.length > 20);
  for (const { lanes } of levels) {
    let count = 0;
    lanes.forEach((lane, row) => {
      for (const col of lane.puddles || []) {
        count += 1;
        assert.ok(lane.type === 'road' || lane.type === 'path');
        assert.ok(row > 1 && row < ROWS - 2, 'not beside the mess or the start');
        for (const [dc, dr] of SIDES) {
          const [c, r] = [col + dc, row + dr];
          assert.ok(c >= 0 && c < COLS && r >= 0 && r < ROWS, 'slides off the board');
          assert.ok(!isBlocked(lanes[r], c), 'slides into a tree or building');
          assert.ok(!(lanes[r].puddles || []).includes(c), 'slides into another puddle');
        }
      }
    });
    assert.ok(count >= 10, `only ${count} puddles`);
    assert.ok(hasRoute(lanes));
  }
});

test('hasRoute knows nobody can stop on a puddle', () => {
  const lanes = Array.from({ length: ROWS }, () => ({ trees: [] }));
  const open = (row, ...cols) => {
    lanes[row].trees = Array.from({ length: COLS }, (_, c) => c).filter((c) => !cols.includes(c));
  };
  // Up through column 3, then one step right and up through column 4.
  open(11, 3);
  open(10, 3, 4);
  open(9, 4);
  assert.ok(hasRoute(lanes));
  lanes[10].puddles = [3]; // now the turn is on a puddle
  assert.equal(hasRoute(lanes), false);
});

test('a power cut changes nothing but the light, and shows everything that can hit you', () => {
  const levels = daysWith('powercut');
  assert.ok(levels.length > 20);
  const rows = Array.from({ length: ROWS }, (_, r) => r);
  for (const level of levels) {
    const lit = litSpots(level.lanes, rows);
    const shows = (x, y) => lit.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 0.8);
    level.lanes.forEach((lane, r) => {
      assert.ok(!lane.puddles);
      for (const e of lane.ents || []) for (const x of [e.x, e.x + e.len / 2, e.x + e.len]) assert.ok(shows(x, r + 0.5), `${e.kind || lane.kind} in the dark`);
      for (const s of lane.snacks || []) assert.ok(shows(s.col + 0.5, r + 0.5));
      if (lane.type === 'ground' || lane.type === 'field') assert.ok(shows(0.5, r + 0.5) && shows(COLS - 0.5, r + 0.5));
    });
  }
});

const crowdLane = (level) => level.lanes.find((lane) => lane.kind === 'crowd');

test('on Thomso night groups cross LBS field both ways, and wrap round', () => {
  const levels = daysWith('thomso');
  assert.ok(levels.length > 20);
  for (const level of levels) {
    const lane = crowdLane(level);
    assert.equal(lane.type, 'field');
    assert.ok(lane.ents.length >= 2 && lane.ents.length <= 4);
    assert.deepEqual([...new Set(lane.ents.map((e) => e.dir))].sort(), [-1, 1]);
  }
  const lane = crowdLane(generateDay(3, 74));
  const rng = createRng(1);
  const before = lane.ents.map((e) => e.x);
  advanceLanes([lane], FRAME, rng);
  lane.ents.forEach((e, i) => assert.equal(Math.sign(e.x - before[i]), e.dir));
  const wrapped = new Set();
  for (let i = 0; i < 60 * 30; i++) {
    const was = lane.ents.map((e) => e.x);
    advanceLanes([lane], FRAME, rng);
    lane.ents.forEach((e, j) => {
      if (Math.abs(e.x - was[j]) > 5) wrapped.add(j);
      assert.ok(e.x >= -2 && e.x < COLS + 2);
    });
  }
  assert.equal(wrapped.size, lane.ents.length);
});

test('the crowd always leaves a gap of 1.7 tiles or more somewhere on the board', () => {
  const rng = createRng(1);
  for (const level of daysWith('thomso')) {
    const lane = crowdLane(level);
    for (let i = 0; i < 400; i++) {
      advanceLanes([lane], 0.1, rng);
      let widest = 0;
      let from = 0;
      for (const e of [...lane.ents].sort((a, b) => a.x - b.x)) {
        widest = Math.max(widest, Math.min(e.x, COLS) - from);
        from = Math.max(from, e.x + e.len);
      }
      widest = Math.max(widest, COLS - from);
      assert.ok(widest >= 1.7, `only ${widest} tiles`);
    }
  }
});

test('walking into a group is a hit', () => {
  const { game, toasts } = gameOn(3, 74);
  const row = game.state.level.lanes.findIndex((lane) => lane.kind === 'crowd');
  const lane = game.state.level.lanes[row];
  const [group] = lane.ents;
  Object.assign(group, { x: 7 });
  lane.ents = [group];
  lane.snacks = [];
  Object.assign(game.state.player, { col: 7, row: row + 1, fromCol: 7, fromRow: row + 1 });
  game.state.level.lanes[row + 1].ents = [];
  toasts.length = 0;
  game.move(0, -1);
  run(game, 0.2);
  assert.equal(game.state.lives, LIVES - 1);
  assert.ok(HIT.crowd.some((text) => toasts[0].startsWith(text)));
});
