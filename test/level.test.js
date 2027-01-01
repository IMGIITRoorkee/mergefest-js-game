import test from 'node:test';
import { createHash } from 'node:crypto';
import { calendarEvent } from '../src/calendar.js';
import { NIGHTS } from '../src/data/nights.js';
import { BHAWANS } from '../src/data/bhawans.js';
import assert from 'node:assert/strict';
import { generateDay, advanceLanes, hasRoute, isBlocked, isPuddle, hitAt, dropCard, SPAN } from '../src/game/level.js';
import { ROWS, COLS, START, HOLD_STEP, HURT_TIME, dayDifficulty } from '../src/game/config.js';
import { createRng } from '../src/engine/rng.js';
import { KINDS } from '../src/game/kinds.js';
import { ROUTE, routeFor, CHECKPOINT } from '../src/data/route.js';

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

test('seed 42 keeps the entire original first day', () => {
  const day = generateDay(1, 42);
  assert.equal(day.bhawan, 'Vivekanand');
  assert.equal(routeFor(day.bhawan), ROUTE);
  assert.equal(createHash('sha256').update(JSON.stringify(day)).digest('hex'),
    '66704b3e3ab1fdb464385c7315998baf857d84cbb8d9972db31d4546bf26e29b');
});

test('the lanes follow the campus route', () => {
  for (const seed of SEEDS) {
    const { lanes, start, bhawan } = generateDay(1, seed);
    const route = routeFor(bhawan);
    assert.equal(lanes.length, ROWS);
    assert.equal(start, 'lhc');
    lanes.forEach((lane, r) => {
      assert.equal(lane.type, route[r].type);
      assert.equal(lane.area, route[r].area);
    });
  }
});

test('every landmark stands where the route puts it, inside the board', () => {
  for (const seed of SEEDS) {
    for (const day of DAYS) {
      const { lanes, bhawan } = generateDay(day, seed);
      const route = routeFor(bhawan);
      lanes.forEach((lane, r) => {
        const want = route[r].landmarks || [];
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

test('constant-speed lanes keep their gaps as things move and wrap', () => {
  const { lanes } = generateDay(4, 99);
  const before = lanes.map((l) => (l.ents ? gaps(l).sort() : null));
  const rng = createRng(7);
  for (let i = 0; i < 60 * 20; i++) advanceLanes(lanes, 1 / 60, rng);
  lanes.forEach((lane, r) => {
    if (!lane.ents || lane.traffic || lane.kind === 'crowd') return;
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
        assert.ok(['samosa', 'chai', 'coffee', 'life'].includes(s.kind));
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

test('dropCard always picks a reachable, puddle-free grass tile within remaining time across 100 seeds', () => {
  const seeds100 = Array.from({ length: 100 }, (_, i) => i + 1);
  for (const seed of seeds100) {
    for (let day = 1; day <= 15; day++) {
      const { lanes, closesAt } = generateDay(day, seed);
      lanes.forEach((lane, r) => {
        if (lane.kind !== 'monkey') return;
        const spot = dropCard(lanes, START.col, r, closesAt);
        if (!spot) return;
        const target = lanes[spot.row];
        assert.equal(target.type, 'grass');
        assert.ok(!isBlocked(target, spot.col));
        assert.ok(!isPuddle(target, spot.col));
        // Verify start -> card -> mess is reachable without puddle-sliding onto the card.
        const bfs = (from, goal) => {
          const seen = new Map([[`${from.col},${from.row}`, 0]]);
          const q = [[from.col, from.row]];
          for (let i = 0; i < q.length; i++) {
            const [c, row] = q[i];
            const d = seen.get(`${c},${row}`);
            if (goal(c, row)) return d;
            for (const [dc, dr] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
              const nr0 = row + dr, nc0 = c + dc;
              if (nr0 < 0 || nr0 >= ROWS || nc0 < 0 || nc0 >= COLS) continue;
              const s = isPuddle(lanes[nr0], nc0) ? 2 : 1;
              const nc = c + dc * s, nr = row + dr * s;
              const key = `${nc},${nr}`;
              if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || seen.has(key) || isBlocked(lanes[nr], nc)) continue;
              seen.set(key, d + 1);
              q.push([nc, nr]);
            }
          }
          return -1;
        };
        const d1 = bfs(START, (c, row) => c === spot.col && row === spot.row);
        const d2 = bfs(spot, (_c, row) => row === 0);
        assert.ok(d1 >= 0 && d2 >= 0, `unreachable card on seed ${seed} day ${day}`);
        assert.ok((d1 + d2) * HOLD_STEP * 1.5 + HURT_TIME <= closesAt, `not enough time on seed ${seed} day ${day}`);
      });
    }
  }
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

const walks = {
  Rajendra: ['road', 'lbs', 'hydrology'],
  Kasturba: ['mgcl', 'road', 'sac', 'quake'],
  Govind: ['tennis'],
  Jawahar: ['electrical', 'earth'],
  Vivekanand: ['mgcl', 'road', 'thomason', 'lbs'],
};
const events = ['2026-11-08', '2026-11-13', '2026-12-05'].map(calendarEvent);

for (const [bhawan, approach] of Object.entries(walks)) {
  test(bhawan + ' keeps its approach and a way through on every night', () => {
    const route = routeFor(bhawan);
    const areas = [...new Set(route.map((l) => l.area).reverse())];
    assert.deepEqual(areas, ['lhc', ...approach, 'gate', 'mess']);
    assert.equal(route[CHECKPOINT].type, 'grass');
    const field = route.findIndex((l) => l.type === 'field');
    const path = route.findLastIndex((l) => l.type === 'path');
    assert.ok(path >= 0);
    if (areas.includes('mgcl')) assert.equal(route[path].area, 'mgcl');

    // Vary only seeds that pick this bhawan. Day 6 allows every ordinary night.
    const day = 6;
    const first = BHAWANS.indexOf(bhawan) + BHAWANS.length - day + 1;
    for (const event of [null, ...events]) {
      const missing = new Set(event ? [event.id] : [null, ...NIGHTS.map((n) => n.id)]);
      for (let i = 0; i < 256 && missing.size; i++) {
        const seed = first + i * BHAWANS.length;
        const { lanes, night, bhawan: actual } = generateDay(day, seed, false, event);
        if (!missing.delete(night)) continue;
        assert.equal(actual, bhawan);
        assert.equal(lanes.length, ROWS);
        assert.ok(hasRoute(lanes), night);
        assert.ok(!lanes.some((l, r) => l.match && (r !== field || night === 'thomso')));
        if (night === 'thomso' || night === 'endsem') {
          const row = night === 'thomso' && field >= 0 ? field : path;
          assert.equal(lanes[row].kind, 'crowd');
          assert.ok(lanes[row].ents.length >= 2);
          if (night === 'endsem') assert.equal(lanes[row].hitId, 'endsem');
        }
      }
      assert.deepEqual([...missing], []);
    }
  });
}
