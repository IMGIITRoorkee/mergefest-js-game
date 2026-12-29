import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateDay, advanceLanes, hasRoute, isBlocked } from '../src/game/level.js';
import { createGame, playerPosition } from '../src/game/game.js';
import { COLS, ROWS, START, LIVES, HOP_TIME, SNACKS, CLOSES_IN } from '../src/game/config.js';
import { createCuePicker } from '../src/audio/cue.js';
import { createAnnouncer } from '../src/ui/announcer.js';
import { litSpots } from '../src/sprites/nights.js';
import en from '../src/i18n/en.js';
import { t as words } from '../src/i18n/t.js';
import { createRng } from '../src/engine/rng.js';
import { NIGHTS, EVENT_CHANCE } from '../src/data/nights.js';

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7717 + 3);
const DAYS = [1, 2, 3, 5, 8, 12];
const FRAME = 1 / 60;
// This seed has rain, Thomso night, a clear day, a power cut and fog on days 2 to 6.
const DEMO = 35982;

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
  const game = createGame({ seed, onEvent: (type, data) => type === 'toast' && toasts.push(words(data)) });
  game.start();
  Object.assign(game.state, { mode: 'won', wait: 0, day: day - 1 });
  game.state.level.morning = true; // any breakfast run in between is over too
  game.state.level.closesAt = day > CLOSES_IN.earlyDays + 1 ? CLOSES_IN.later : CLOSES_IN.early;
  game.step(FRAME);
  assert.equal(game.state.day, day);
  return { game, toasts };
}

test('the same seed and day always give the same event', () => {
  for (const seed of SEEDS) for (const day of DAYS) assert.deepEqual(generateDay(day, seed), generateDay(day, seed));
});

test('one seed has every event but the storm early on, for trying them out', () => {
  const nights = [1, 2, 3, 4, 5, 6].map((day) => generateDay(day, DEMO).night);
  assert.deepEqual(nights, [null, 'rain', 'thomso', null, 'powercut', 'fog']);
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

// Road layouts were deliberately revised for the traffic behaviours in #45.
// This fingerprint still checks that night events don't change the base day.
test('take the event away and every day is what it was before there were events', () => {
  // Area labels became IDs upstream. Keep the original labels in the fingerprint.
  const areaLabels = {
    mess: 'the mess',
    gate: 'the bhawan gate',
    lbs: 'LBS ground',
    thomason: 'the Main Building',
    road: 'the main road',
    mgcl: 'MGCL',
    lhc: 'the LHC',
  };
  const hash = createHash('sha256');
  for (const seed of SEEDS) {
    for (const day of DAYS) {
      const { night, soon, storm, cycleStand, ...level } = generateDay(day, seed); // `soon` came later, and is always false here
      for (const lane of level.lanes) {
        assert.ok(Object.hasOwn(areaLabels, lane.area));
        lane.area = areaLabels[lane.area];
        delete lane.puddles;
        delete lane.match;
        delete lane.fielders;
        if (lane.kind === 'ball') delete lane.kind;
        for (const snack of lane.snacks || []) if (snack.kind === 'coffee') snack.kind = 'samosa';
        if (lane.kind === 'crowd') for (const key of ['kind', 'dir', 'speed', 'ents']) delete lane[key];
      }
      hash.update(JSON.stringify(level));
    }
  }
  assert.equal(hash.digest('hex'), 'db0ef7114ad3f4a1fca5ca6335aa7136f31237613487ab9a1d0ea678d14aa422');
});

test('the banner and a toast name the event', () => {
  const { game, toasts } = gameOn(5, DEMO);
  assert.match(words(game.state.banner.says), /^Day 5: \w+ mess\. The power has gone\.$/);
  assert.deepEqual(toasts, ['The power has gone.']);

  const foggy = gameOn(6, DEMO);
  assert.match(words(foggy.game.state.banner.says), /^Day 6: \w+ mess\. Fog has rolled in\.$/);
  assert.deepEqual(foggy.toasts, ['Fog has rolled in.']);

  const quiet = gameOn(4, DEMO);
  assert.match(words(quiet.game.state.banner.says), /^Day 4: \w+ mess$/);
  assert.deepEqual(quiet.toasts, []);
});

test('an event on the day the mess starts shutting sooner shares its toast', () => {
  const { toasts } = gameOn(3, DEMO);
  assert.deepEqual(toasts, [`It's Thomso night. From today the mess shuts after ${CLOSES_IN.later} seconds.`]);
});

// The day's message takes the place of the toast sent just before it, so it has
// to name the event itself.
test('screen readers hear the event in the message for the day', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const heardOn = (day) => {
    const writes = [];
    const announcer = createAnnouncer((text) => writes.push(text));
    const game = createGame({ seed: DEMO, onEvent: (type, data) => announcer.handle(type, data) });
    game.start();
    Object.assign(game.state, { mode: 'won', wait: 0, day: day - 1 });
    game.state.level.morning = true;
    game.state.level.closesAt = day > CLOSES_IN.earlyDays + 1 ? CLOSES_IN.later : CLOSES_IN.early;
    game.step(FRAME);
    t.mock.timers.tick(1000);
    return writes.filter(Boolean);
  };
  assert.deepEqual(heardOn(2), ["Day 2. Vigyan mess. It's raining. 15 seconds."]);
  assert.deepEqual(heardOn(3), ["Day 3. Rajendra mess. It's Thomso night. Now only 10 seconds."]);
  assert.deepEqual(heardOn(4).map((text) => /^Day 4\. \w+ mess\. 10 seconds\.$/.test(text)), [true]);
  assert.deepEqual(heardOn(5), ['Day 5. Govind mess. The power has gone. 10 seconds.']);
  assert.deepEqual(heardOn(6), ['Day 6. Ravindra mess. Fog has rolled in. 10 seconds.']);
});

// A later event only takes over nights that already had one. Every other day,
// with its event, puddles and crowd, is exactly what it was before.
test('adding fog, then the storm, changes no night except the ones they take over', (t) => {
  const days = () => SEEDS.flatMap((seed) => DAYS.map((day) => generateDay(day, seed)));
  const all = [...NIGHTS];
  t.after(() => NIGHTS.splice(0, NIGHTS.length, ...all));
  let now = days();
  for (const id of ['storm', 'fog']) {
    assert.equal(NIGHTS.pop().id, id);
    const before = days();
    let taken = 0;
    now.forEach((level, i) => {
      if (level.night !== id) return assert.deepEqual(level, before[i]);
      taken += 1;
      assert.notEqual(before[i].night, null, `${id} only comes on a night that had an event`);
    });
    assert.ok(taken > 20, `${taken} nights of ${id}`);
    now = before;
  }
  assert.deepEqual([2, 3, 4, 5, 6].map((day) => generateDay(day, 74).night), ['rain', 'thomso', null, 'powercut', 'thomso']);
});

const SIDES = [[0, -1], [1, 0], [-1, 0], [0, 1]];

// A bare board with one puddle, and the student one step away from it.
function puddleGame([dc, dr]) {
  const events = [];
  const game = createGame({ seed: 5, onEvent: (type, data) => events.push([type, data]) });
  const row = 18; // the main road
  const col = START.col;
  game.state.level.lanes.forEach((lane) => Object.assign(lane, { trees: [], blocks: [], snacks: [], ents: [] }));
  game.state.level.lanes[row].puddles = [col];
  Object.assign(game.state.player, { col: col - dc, row: row - dr, fromCol: col - dc, fromRow: row - dr });
  const of = (type) => events.filter(([t]) => t === type).map(([, data]) => data);
  return { game, row, col, lanes: game.state.level.lanes, of };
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

test('a slide is part of one step: one hop, not two', () => {
  const { game, of } = puddleGame([0, -1]);
  game.move(0, -1);
  run(game, 1);
  assert.equal(of('hop').length, 1);
});

// The level builder never puts a puddle there, but the rules should cope.
test('a slide into a tree or a building stops on the puddle, with one bump and one toast', () => {
  for (const what of ['tree', 'mgcl']) {
    const { game, row, col, lanes, of } = puddleGame([0, -1]);
    if (what === 'tree') lanes[row - 1].trees = [col];
    else lanes[row - 1].blocks = [{ id: what, w: 4, col }];
    game.move(0, -1);
    run(game, 1);
    assert.deepEqual([game.state.player.col, game.state.player.row], [col, row]);
    assert.deepEqual(of('bump'), [what]);
    assert.equal(of('toast').length, 1);
    assert.equal(of('hop').length, 1);
    game.move(1, 0);
    run(game, 1);
    assert.deepEqual([game.state.player.col, game.state.player.row], [col + 1, row], 'and can walk off it');
  }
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
  const lane = crowdLane(generateDay(3, DEMO));
  const rng = createRng(1);
  const before = lane.ents.map((e) => e.x);
  advanceLanes([lane], FRAME, rng);
  lane.ents.forEach((e, i) => assert.equal(Math.sign(e.x - before[i]), e.dir));
  const wrapped = new Set();
  for (let i = 0; i < 60 * 30; i++) {
    const was = lane.ents.map((e) => e.x);
    advanceLanes([lane], FRAME, rng);
    lane.ents.forEach((e, j) => {
      if (Math.abs(e.x - was[j]) < 5) return;
      wrapped.add(j);
      // Like everything else: out of sight on both sides, give or take a frame.
      const [left, right] = e.dir > 0 ? [e.x, was[j]] : [was[j], e.x];
      assert.ok(left + e.len <= lane.speed * FRAME && right >= COLS - lane.speed * FRAME);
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
  const { game, toasts } = gameOn(3, DEMO);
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
  assert.ok(en['hit.crowd'].some((text) => toasts[0].startsWith(text)));
});

// DEMO has each of these once; `day` starts the game right on it.
const EVENT_DAYS = { rain: 2, thomso: 3, powercut: 5, fog: 6 };

function startOn(day, options) {
  const events = [];
  const game = createGame({ seed: DEMO, day, ...options, onEvent: (type, data) => events.push([type, data]) });
  return { game, of: (type) => events.filter(([t]) => t === type).map(([, data]) => data) };
}

test('a game can start right on an event day, and dogs waking up nearby are heard', () => {
  for (const [night, day] of Object.entries(EVENT_DAYS)) {
    const { game, of } = startOn(day);
    assert.deepEqual(game.state.level, generateDay(day, DEMO));
    assert.equal(game.state.level.night, night);
    game.start();
    const row = game.state.level.lanes.findIndex((lane) => lane.nap) + 1;
    Object.assign(game.state.player, { row, fromRow: row });
    game.state.safe = 99;
    run(game, 6);
    assert.ok(of('wake').length > 0, night);
  }
});

test('the crowd and snacks send the same events as on any other day', () => {
  const { game, of } = startOn(EVENT_DAYS.thomso, { best: 10 });
  const { level, player } = game.state;
  const row = level.lanes.findIndex((lane) => lane.kind === 'crowd');
  level.lanes[row + 1].ents = [];
  const crowd = { ...level.lanes[row].ents[0], x: player.col };
  level.lanes[row].ents = [];
  level.lanes[row].snacks = [{ col: player.col, kind: 'samosa' }];
  Object.assign(player, { row: row + 1, fromRow: row + 1 });
  game.state.lives = 1;
  game.move(0, -1);
  run(game, HOP_TIME);
  level.lanes[row].ents.push(crowd);
  run(game, 0.2);
  const cues = createCuePicker();
  assert.deepEqual(of('snack').map((data) => cues.pick('snack', data, { mode: 'play' })), ['crunch']);
  assert.deepEqual(of('hit'), ['crowd']);
  assert.equal(cues.pick('hit', 'crowd', { mode: 'play' }), 'hit');

  // A run that ends in the crowd still knows it beat the best.
  const [over] = of('over');
  assert.ok(game.state.score > 10);
  assert.equal(over.best, game.state.score);
  assert.equal(over.newBest, true);
  assert.ok(en['hit.crowd'].some((text) => words(over.text).startsWith(text)));
});
