import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { COLS } from '../src/game/config.js';
import { TRAFFIC } from '../src/game/kinds.js';
import { advanceLanes, generateDay, hitAt, SPAN } from '../src/game/level.js';
import { createRng } from '../src/engine/rng.js';
import { createGame } from '../src/game/game.js';

const DT = 1 / 60;
const EPSILON = 1e-6;
const roads = (lanes) => lanes.filter((lane) => lane.type === 'road');
const distance = (lane, e, before) => ((e.x - before) * lane.dir + SPAN) % SPAN;

test('Day 1 keeps its original layout and traffic trace for 100 seeds', () => {
  // Upstream replaced area labels with IDs. Use the original labels when
  // comparing the layout and movement to the pre-traffic fingerprint.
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
  for (let seed = 1; seed <= 100; seed++) {
    const { cycleStand, ...level } = generateDay(1, seed); // cycle stands came later
    for (const lane of level.lanes) {
      assert.ok(Object.hasOwn(areaLabels, lane.area));
      lane.area = areaLabels[lane.area];
      // Keep the original traffic fingerprint independent of cricket.
      if (lane.match) { delete lane.match; delete lane.fielders; delete lane.kind; }
      // Cold coffee took over some samosa rolls later on.
      for (const snack of lane.snacks || []) if (snack.kind === 'coffee') snack.kind = 'samosa';
    }
    hash.update(JSON.stringify(level));
    const rng = createRng(seed);
    for (let tick = 0; tick < 120; tick++) {
      advanceLanes(level.lanes, DT, rng);
      hash.update(JSON.stringify(roads(level.lanes)));
    }
  }
  assert.equal(hash.digest('hex'), '77aa5a2514a97f812b90bd358a5687cd33b2f0b7f883697caf1190c69a27d302');
});

test('100 seeds per day have non-overlapping road traffic and three adjacent safe columns for two minutes', () => {
  const directions = new Set();
  const kinds = new Set();
  for (const day of [1, 2, 3, 4, 15]) {
    for (let seed = 1; seed <= 100; seed++) {
      const { lanes } = generateDay(day, seed);
      const roadLanes = roads(lanes);
      const rng = createRng(seed);
      for (let tick = 0; tick <= 7200; tick++) {
        for (const lane of roadLanes) {
          directions.add(lane.dir);
          const sorted = [...lane.ents].sort((a, b) => a.x - b.x);
          for (let i = 0; i < sorted.length; i++) {
            const e = sorted[i];
            kinds.add(e.kind || lane.kind);
            const next = i + 1 === sorted.length ? sorted[0].x + SPAN : sorted[i + 1].x;
            const gap = next - e.x - e.len;
            if (gap < TRAFFIC.headway - EPSILON) assert.fail(`headway ${gap}: day ${day}, seed ${seed}, tick ${tick}, ${lane.kind}`);
          }
          let run = 0;
          let found = false;
          for (let col = 0; col < COLS; col++) {
            run = hitAt(lane, col) ? 0 : run + 1;
            if (run >= TRAFFIC.safeColumns) { found = true; break; }
          }
          if (!found) assert.fail(`no three-column opening: day ${day}, seed ${seed}, tick ${tick}, ${lane.kind}`);
        }
        advanceLanes(lanes, DT, rng);
      }
    }
  }
  assert.deepEqual(directions, new Set([-1, 1]));
  assert.deepEqual(kinds, new Set(['cycle', 'rickshaw', 'buggy', 'scooter', 'delivery']));
});

test('traffic positions and cues replay exactly, independently of message randomness', () => {
  const first = generateDay(4, 74);
  const second = generateDay(4, 74);
  const messagesA = createRng(74);
  const messagesB = createRng(74);
  for (let tick = 0; tick < 1800; tick++) {
    messagesB.next();
    messagesB.next();
    advanceLanes(first.lanes, DT, messagesA);
    advanceLanes(second.lanes, DT, messagesB);
    assert.deepEqual(roads(first.lanes).map((lane) => lane.ents), roads(second.lanes).map((lane) => lane.ents));
  }
});

test('traffic follows the same trace when the player takes different steps', () => {
  const first = createGame({ day: 4, seed: 74 });
  const second = createGame({ day: 4, seed: 74 });
  first.start();
  second.start();
  for (let tick = 0; tick < 900; tick++) {
    if (tick % 15 === 0) second.move(tick % 30 === 0 ? 1 : -1, 0);
    first.step(DT);
    second.step(DT);
    const motion = (game) => roads(game.state.level.lanes).map((lane) => lane.ents.map(({ x, phase, cue }) => ({ x, phase, cue })));
    assert.deepEqual(motion(first), motion(second));
  }
});

test('a burst is deferred silently when the lane cannot reserve its extra travel', () => {
  const lane = generateDay(15, 3).lanes[19];
  assert.equal(lane.kind, 'scooter');
  const rng = createRng(3);
  while (lane.traffic.until > DT) advanceLanes([lane], DT, rng);
  const before = lane.ents.map((e) => e.x);
  advanceLanes([lane], DT, rng);
  assert.equal(lane.traffic.event, null);
  assert.ok(lane.traffic.until > 0);
  lane.ents.forEach((e, i) => {
    assert.equal(e.cue, null);
    assert.ok(Math.abs(distance(lane, e, before[i]) - lane.speed * DT) < EPSILON);
  });
});

test('braking, pull-away and bursts have advance cues, including e-buggy followers', () => {
  const observed = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const { lanes } = generateDay(4, seed);
    const active = roads(lanes).filter((lane) => lane.traffic);
    const rng = createRng(seed);
    const history = new Map();
    for (const lane of active) for (const e of lane.ents) history.set(e, { x: e.x, motion: lane.speed * DT, cue: null, frames: 0 });
    for (let tick = 0; tick < 1200; tick++) {
      advanceLanes(lanes, DT, rng);
      for (const lane of active) {
        const normal = lane.speed * DT;
        for (const e of lane.ents) {
          const prev = history.get(e);
          const travel = distance(lane, e, prev.x);
          const moving = travel > SPAN - EPSILON ? 0 : travel;
          const kind = e.kind || lane.kind;
          if (prev.motion >= normal - EPSILON && moving < normal - EPSILON) {
            assert.equal(prev.cue, 'brake');
            assert.ok(prev.frames >= 29, `short braking warning for ${kind}`);
            observed.add(`${kind}-brake`);
          }
          if (prev.motion < EPSILON && moving > EPSILON) {
            assert.equal(prev.cue, 'depart');
            assert.ok(prev.frames >= 29, `short departure warning for ${kind}`);
            observed.add(`${kind}-depart`);
          }
          if (prev.motion <= normal + EPSILON && moving > normal + EPSILON) {
            assert.equal(prev.cue, 'lean');
            assert.ok(prev.frames >= 29, `short acceleration warning for ${kind}`);
            observed.add(`${kind}-burst`);
          }
          history.set(e, { x: e.x, motion: moving, cue: e.cue, frames: e.cue === prev.cue ? prev.frames + 1 : 1 });
        }
      }
    }
  }
  for (const kind of ['rickshaw', 'buggy']) {
    assert.ok(observed.has(`${kind}-brake`));
    assert.ok(observed.has(`${kind}-depart`));
  }
  assert.ok(observed.has('scooter-burst'));
});
