import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDay, advanceLanes, hasRoute, isBlocked, hitAt, SPAN } from '../src/game/level.js';
import { ROWS, COLS, dayDifficulty } from '../src/game/config.js';
import { createRng } from '../src/engine/rng.js';
import { KINDS } from '../src/game/kinds.js';
import { ROUTE } from '../src/data/route.js';

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7717 + 3);
const DAYS = [1, 2, 3, 5, 8, 12];

// Empty stretches between things in a lane, including the one across the wrap.
function gaps(lane) {
  const ents = [...lane.ents].sort((a, b) => a.x - b.x);
  return ents.map((e, i) => {
    const next = i + 1 < ents.length ? ents[i + 1].x : ents[0].x + SPAN;
    return next - (e.x + e.len);
  });
}

test('the same seed gives the same day', () => {
  assert.deepEqual(generateDay(3, 42), generateDay(3, 42));
  assert.notDeepEqual(generateDay(3, 42), generateDay(3, 43));
});

test('the lanes follow the campus route', () => {
  for (const seed of SEEDS) {
    const { lanes, start } = generateDay(1, seed);
    assert.equal(lanes.length, ROWS);
    assert.equal(start, 'lhc');
    lanes.forEach((lane, r) => {
      assert.equal(lane.type, ROUTE[r].type);
      assert.equal(lane.area, ROUTE[r].area);
    });
  }
});

test('every landmark stands where the route puts it, inside the board', () => {
  for (const seed of SEEDS) {
    for (const day of DAYS) {
      const { lanes } = generateDay(day, seed);
      lanes.forEach((lane, r) => {
        const want = ROUTE[r].landmarks || [];
        const got = (lane.blocks || []).map((b) => b.id);
        assert.deepEqual(got, want);
        const sorted = [...(lane.blocks || [])].sort((a, b) => a.col - b.col);
        sorted.forEach((b, i) => {
          assert.ok(b.col >= 0 && b.col + b.w <= COLS);
          if (i) assert.ok(b.col >= sorted[i - 1].col + sorted[i - 1].w, 'landmarks overlap');
          for (const t of lane.trees) assert.ok(t < b.col || t >= b.col + b.w, 'tree inside a landmark');
          assert.ok(isBlocked(lane, b.col) && isBlocked(lane, b.col + b.w - 1));
        });
      });
    }
  }
});

test('e-buggies turn up now and then among the e-rickshaws, and nowhere else', () => {
  let buggies = 0;
  for (const seed of SEEDS) {
    for (const lane of generateDay(1, seed).lanes) {
      assert.ok((lane.ents || []).filter((e) => e.kind === 'buggy').length <= 1, 'one e-buggy per lane at most');
      for (const e of lane.ents || []) {
        if (e.kind !== 'buggy') continue;
        buggies += 1;
        assert.equal(lane.kind, 'rickshaw');
        assert.equal(e.len, KINDS.buggy.len);
      }
    }
  }
  assert.ok(buggies > 10, 'should see some e-buggies');
});

test('trees and landmarks never wall off the mess', () => {
  for (const seed of SEEDS) for (const day of DAYS) assert.ok(hasRoute(generateDay(day, seed).lanes));
});

test('no scooters on day 1', () => {
  for (const seed of SEEDS) {
    for (const lane of generateDay(1, seed).lanes) assert.notEqual(lane.kind, 'scooter');
  }
});

test('delivery riders only appear from day 3', () => {
  let deliveries = 0;

  for (const seed of SEEDS) {
    for (const day of [1, 2]) {
      for (const lane of generateDay(day, seed).lanes) {
        assert.notEqual(lane.kind, 'delivery');
        for (const e of lane.ents || []) {
          assert.notEqual(e.kind, 'delivery');
        }
      }
    }

    for (const lane of generateDay(3, seed).lanes) {
      if (lane.kind === 'delivery') deliveries++;
      for (const e of lane.ents || []) {
        if (e.kind === 'delivery') deliveries++;
      }
    }
  }

  assert.ok(deliveries > 0, 'delivery riders should appear from day 3');
});

test('every lane leaves room to stand between things', () => {
  for (const seed of SEEDS) {
    for (const day of DAYS) {
      const { gap } = dayDifficulty(day);
      for (const lane of generateDay(day, seed).lanes) {
        if (!lane.ents) continue;
        assert.ok(lane.ents.length > 0, `empty ${lane.type} lane`);
        for (const g of gaps(lane)) {
          if (KINDS[lane.kind].pack && g < 0.3) continue; // dogs or joggers in one pack
          assert.ok(g >= gap - 1e-9, `gap ${g} < ${gap} on day ${day}`);
        }
      }
    }
  }
});

for (const [kind, { len, speed }] of Object.entries(KINDS)) {
  for (const dir of [1, -1]) {
    test(`${kind} wraps off the board moving ${dir > 0 ? 'right' : 'left'}`, () => {
      const e = { kind, len, x: 0, phase: 0 };
      const lane = { dir, speed, ents: [e] };
      const rng = createRng(7);
      const step = speed / 60;
      for (let i = 0; i < Math.ceil(SPAN / step); i++) {
        const before = e.x;
        advanceLanes([lane], 1 / 60, rng);
        if ((e.x - before) * dir >= 0) continue;

        // A frame can cross the boundary, but only by one step in total.
        const left = dir > 0 ? e.x : before;
        const right = dir > 0 ? before : e.x;
        const visible = Math.max(0, left + len) + Math.max(0, COLS - right);
        assert.ok(visible <= step + 1e-9, `${visible} tiles visible across a ${step}-tile step`);
        return;
      }
      assert.fail('did not wrap within one lap');
    });
  }
}

test('gaps stay the same as things move and wrap', () => {
  const { lanes } = generateDay(4, 99);
  const before = lanes.map((l) => (l.ents ? gaps(l).sort() : null));
  const rng = createRng(7);
  for (let i = 0; i < 60 * 20; i++) advanceLanes(lanes, 1 / 60, rng);
  lanes.forEach((lane, r) => {
    if (!lane.ents) return;
    gaps(lane)
      .sort()
      .forEach((g, i) => assert.ok(Math.abs(g - before[r][i]) < 1e-6));
  });
});

test('snacks lie on open grass or LBS field, never under a tree or building', () => {
  let count = 0;
  for (const seed of SEEDS) {
    generateDay(1, seed).lanes.forEach((lane, r) => {
      for (const s of lane.snacks || []) {
        count += 1;
        assert.ok(lane.type === 'grass' || lane.type === 'field');
        assert.ok(r > 0 && r < ROWS - 1);
        assert.ok(!isBlocked(lane, s.col));
        assert.ok(['samosa', 'chai', 'life'].includes(s.kind));
      }
    });
  }
  assert.ok(count > SEEDS.length, 'most days have a few snacks');
});

test('hitAt respects grace, overlaps, and edge wrapping', () => {
  const lane = (ents) => ({ ents });
  assert.equal(hitAt(null, 3), null);
  assert.equal(hitAt({}, 3), null);

  // Student at col=3 occupies [3.2, 3.8]; thing has 0.1 grace on each end.
  assert.equal(hitAt(lane([{ x: 4, len: 1 }]), 3), null);
  assert.equal(hitAt(lane([{ x: 3.7, len: 1 }]), 3), null);
  assert.equal(hitAt(lane([{ x: 2.3, len: 1 }]), 3), null);

  const mid = { x: 3.69, len: 1 };
  assert.equal(hitAt(lane([mid]), 3), mid);
  const leftOverlap = { x: 2.31, len: 1 };
  assert.equal(hitAt(lane([leftOverlap]), 3), leftOverlap);

  // Wrapping around the left and right edges of the board.
  const wrapLeft = { x: -1.2, len: 2 };
  assert.equal(hitAt(lane([wrapLeft]), 0), wrapLeft);
  const wrapRight = { x: COLS - 0.5, len: 1.5 };
  assert.equal(hitAt(lane([wrapRight]), COLS - 1), wrapRight);
});

test('isBlocked covers the first and last tile of a landmark, not its neighbours', () => {
  const lane = { blocks: [{ id: 'mgcl', col: 4, w: 3 }], trees: [1] };
  assert.equal(isBlocked(null, 4), false);
  assert.equal(isBlocked(lane, 3), false);
  assert.equal(isBlocked(lane, 4), true);
  assert.equal(isBlocked(lane, 5), true);
  assert.equal(isBlocked(lane, 6), true);
  assert.equal(isBlocked(lane, 7), false);
  assert.equal(isBlocked(lane, 1), true);
  assert.equal(isBlocked(lane, 0), false);
});

test('study groups do not appear on day 1 and show up on path lanes from day 2', () => {
  for (const seed of SEEDS) {
    for (const lane of generateDay(1, seed).lanes) {
      assert.notEqual(lane.kind, 'studyGroup');
      for (const e of lane.ents || []) assert.notEqual(e.kind, 'studyGroup');
    }
  }
  let day2PlusGroups = 0;
  for (const seed of SEEDS.slice(0, 40)) {
    for (const day of [2, 3, 5]) {
      for (const lane of generateDay(day, seed).lanes) {
        if (lane.kind === 'studyGroup') {
          assert.equal(lane.type, 'path');
          day2PlusGroups += 1;
        }
      }
    }
  }
  assert.ok(day2PlusGroups > 0, 'expected studyGroup lanes from day 2 onward');
});
