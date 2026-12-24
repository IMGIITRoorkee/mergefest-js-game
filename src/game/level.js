import { COLS, ROWS, START, SNACKS, STORM, HOLD_STEP, HURT_TIME, GUARD, dayDifficulty } from './config.js';
import { KINDS } from './kinds.js';
import { BHAWANS } from '../data/bhawans.js';
import { MENUS, BREAKFAST } from '../data/menus.js';
import { ROUTE } from '../data/route.js';
import { PLACES } from '../data/places.js';
import { NIGHTS, EVENT_CHANCE } from '../data/nights.js';
import { createRng } from '../engine/rng.js';
import { advanceTraffic, arrivalSeconds, setUpTraffic, SPAN, WARN_TIME, WRAP_LEFT, WRAP_RIGHT } from './traffic.js';

export { SPAN };
export const SIDES = [[0, -1], [1, 0], [-1, 0], [0, 1]];
export const SPEED_RANGE = [0.85, 1.15]; // each lane's speed is its kind's, times something in here
const PACK_GAP = 0.25; // space between dogs in one pack
const MOVING = { road: true, track: true, lawn: true, path: true, ground: true };

// Builds one day on the campus route: what moves in each lane, which way and
// how fast, where the trees are and where each landmark stands. With `morning`,
// builds the breakfast run that follows that day's dinner, at the same bhawan.
// Its traffic is what's about on day 1: cycles and e-rickshaws, and no scooters
// or food deliveries.
export function generateDay(day, seed, morning = false) {
  const rng = createRng(morning ? morningSeed(day, seed) : dayKey(day, seed));
  const diff = dayDifficulty(day);
  let dir = rng.next() < 0.5 ? 1 : -1;

  const lanes = ROUTE.map(({ type, area, landmarks }) => {
    const lane = {
      type,
      area,
      tufts: Array.from({ length: 20 }, () => ({ x: rng.range(0, COLS), y: rng.range(0.15, 0.85) })),
    };
    if (type === 'grass') {
      lane.blocks = placeLandmarks(rng, landmarks || []);
      lane.trees = [];
      const count = rng.int(lane.blocks.length ? 0 : 1, lane.blocks.length ? 1 : 3);
      for (let tries = 0; lane.trees.length < count && tries < 50; tries++) {
        const col = rng.int(0, COLS - 1);
        const nearBlock = lane.blocks.some((b) => col >= b.col - 1 && col <= b.col + b.w);
        if (!nearBlock && !lane.trees.includes(col)) lane.trees.push(col);
      }
    } else if (MOVING[type]) {
      dir = -dir;
      const own = Object.keys(KINDS).filter((k) => KINDS[k].lanes.includes(type) && KINDS[k].from <= (morning ? 1 : day));
      const kind = rng.pick(own.filter((k) => !KINDS[k].joins));
      const k = KINDS[kind];
      const guest = own.find((g) => KINDS[g].joins === kind);
      lane.kind = kind;
      lane.dir = dir;
      lane.speed = k.speed * diff.speed * rng.range(...SPEED_RANGE);
      lane.ents = fillLane(rng, k, guest, diff.gap);
      if (k.naps) lane.nap = { sleeping: rng.next() < 0.5, timer: rng.range(0.5, 2) };
    }
    return lane;
  });

  lanes.forEach((lane, r) => {
    if (lane.type === 'grass') lane.lamps = [lanes[r - 1], lanes[r + 1]].some((n) => n && MOVING[n.type]);
  });
  if (!hasRoute(lanes)) for (const lane of lanes) if (lane.trees) lane.trees.length = 0;
  placeSnacks(rng, lanes);

  const s = seed >>> 0;
  const nights = nightRng(day, s);
  const night = morning ? null : pickNight(day, s, nights); // mornings are always clear
  if (!morning) placeGuard(day, s, lanes);
  if (night === 'rain' || night === 'storm') placePuddles(nights, lanes);
  if (night === 'thomso') placeCrowd(nights, lanes, diff);
  lanes.forEach((lane, row) => setUpTraffic(lane, day, s, row, diff.gap));
  return {
    day,
    seed: s,
    bhawan: BHAWANS[(day - 1 + (s % BHAWANS.length)) % BHAWANS.length],
    menu: rng.pick(morning ? BREAKFAST : MENUS).name,
    closesAt: diff.closesIn, // when the mess shuts; chai pushes it back
    closed: false,
    soon: false, // true once the countdown has reached SOON
    start: 'lhc',
    night, // an id from src/data/nights.js, or null
    lanes,
    ...(morning && { morning }), // true for a breakfast run
    ...(night === 'storm' && { storm: brewStorm(nights) }),
  };
}

// The guard has his own random numbers too, so a day without him comes out the
// same as if he didn't exist. He walks the widest clear stretch of his row, from
// one edge, tree or landmark to the next. Never the row in front of the start.
export function placeGuard(day, seed, lanes, odds = GUARD.odds) {
  const rng = createRng(mixSeed(dayKey(day, seed) ^ 0x67756172));
  if (day < GUARD.from || rng.next() >= odds) return;
  const lane = rng.pick(lanes.filter((l, r) => l.type === 'grass' && r < START.row - 1));
  let lo = 0;
  let best = [0, -1];
  for (let c = 0; c <= COLS; c++) {
    if (c < COLS && !isBlocked(lane, c)) continue;
    if (c - lo > best[1] - best[0] + 1) best = [lo, c - 1];
    lo = c + 1;
  }
  const [from, to] = best;
  lane.guard = { x: rng.int(from, to), from, to, dir: rng.next() < 0.5 ? -1 : 1, wait: 0 };
}

function advanceGuard(guard, dt) {
  if (guard.wait > 0) {
    guard.wait -= dt;
    return;
  }
  guard.x += guard.dir * GUARD.speed * dt;
  if (guard.x > guard.from && guard.x < guard.to) return;
  guard.x = guard.dir < 0 ? guard.from : guard.to;
  guard.dir = -guard.dir;
  guard.wait = GUARD.pause;
}

// How many tiles `col` is in front of this lane's guard, below 0 behind him.
// NaN without a guard, or with a tree or landmark in between.
function guardAhead({ guard }, col) {
  return guard && col >= guard.from && col <= guard.to ? (col - Math.round(guard.x)) * guard.dir : NaN;
}

// Is a student at `col` in the light of the guard's torch? Counted in whole
// tiles, on his own row only.
export function guardSees(lane, col) {
  const ahead = guardAhead(lane, Math.round(col));
  return ahead > 0 && ahead <= GUARD.cone;
}

// What screen readers hear about a guard within two columns of `col`, or null.
export function guardNear(lane, col) {
  const ahead = guardAhead(lane, col);
  const n = Math.abs(ahead);
  if (!(n <= 2)) return null;
  const { dir } = lane.guard;
  return n
    ? { id: 'say.guard', n, at: ahead > 0 ? -dir : dir, facing: ahead > 0 ? 1 : -1 }
    : { id: 'say.guardHere', at: dir };
}

// Lightning strikes after each of the `gaps`, in seconds, over and over. `age`
// is the time since the last strike; a day starts with that one faded out.
function brewStorm(rng) {
  return {
    age: STORM.fade,
    gaps: Array.from({ length: 8 }, () => rng.range(...STORM.gap)),
    joke: rng.next(), // picks the line that follows the news of the storm
  };
}

// Night events have their own random numbers, so a day without one comes out
// the same as if events didn't exist. The seed is mixed well first: the
// generator's first number moves only a little from one day to the next, and
// events would come in runs.
const dayKey = (day, seed) => (Math.imul(seed >>> 0, 31) + Math.imul(day, 7919)) >>> 0;

function nightRng(day, seed) {
  return createRng(mixSeed(dayKey(day, seed) ^ 0x6e696768));
}

// A morning has its own random numbers too, for its layout and for what happens
// in it, so every dinner comes out the same as if there were no mornings.
export function morningSeed(day, seed) {
  return mixSeed(dayKey(day, seed) ^ 0x6d6f726e);
}

export function mixSeed(h) {
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

function pickNight(day, seed, rng) {
  if (day < 2 || rng.next() >= EVENT_CHANCE) return null;
  const list = NIGHTS.filter((n) => (n.from || 1) <= day);
  const first = list.filter((n) => !n.later);
  let total = first.reduce((sum, n) => sum + n.odds, 0);
  let left = rng.next() * total;
  let night = first.find((n) => (left -= n.odds) < 0).id;
  // A later event takes over some of those nights, with numbers of its own, so
  // every other night stays as it was. Each event still comes up as often as
  // its odds say.
  for (const n of list.filter((n) => n.later)) {
    total += n.odds;
    if (nightRng(day, seed ^ idNumber(n.id)).next() < n.odds / total) night = n.id;
  }
  return night;
}

function idNumber(id) {
  let h = 0;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return h >>> 0;
}

// Leaves a snack on some of the grass and on LBS field: mostly samosas,
// some chai, and now and then a spare life or cold coffee.
function placeSnacks(rng, lanes) {
  lanes.forEach((lane, r) => {
    if (r === 0 || r === ROWS - 1) return;
    if (lane.type !== 'grass' && lane.type !== 'field') return;
    if (rng.next() >= SNACKS.odds) return;
    const free = [];
    for (let c = 0; c < COLS; c++) if (!isBlocked(lane, c)) free.push(c);
    const roll = rng.next();
    const kind = roll < 0.12 ? 'life' : roll < 0.45 ? 'chai' : roll >= 1 - SNACKS.coffeeOdds ? 'coffee' : 'samosa';
    lane.snacks = [{ col: rng.pick(free), kind }];
  });
}

// Leaves two or three puddles on each road and path. A puddle slides the
// student one tile on, so all four tiles round it must be open ground with no
// puddle, whichever way they come in. That also means a slide never goes on
// into a second one, and ends at most two rows from where the student stood:
// near enough to be on screen, though the rules can't see the screen.
function placePuddles(rng, lanes) {
  lanes.forEach((lane, r) => {
    if (lane.type !== 'road' && lane.type !== 'path') return;
    if (r <= 1 || r >= ROWS - 2) return; // not beside the mess or the start
    lane.puddles = [];
    const count = rng.int(2, 3);
    for (let tries = 0; lane.puddles.length < count && tries < 50; tries++) {
      const col = rng.int(0, COLS - 1);
      if (!isPuddle(lane, col) && SIDES.every(([dc, dr]) => isOpen(lanes, col + dc, r + dr))) lane.puddles.push(col);
    }
  });
  if (!hasRoute(lanes)) for (const lane of lanes) delete lane.puddles;
}

// Fills LBS field with groups of students drifting both ways. They start with
// the usual gaps, but groups going opposite ways pass through each other, so
// those gaps can't last. With no more than `most` groups it doesn't matter:
// four of 1.6 tiles cover at most 6.4 of the board's 15, and leave at most five
// gaps, so the widest is always (15 - 6.4) / 5 = 1.7 tiles or more.
function placeCrowd(rng, lanes, diff) {
  const k = KINDS.crowd;
  const lane = lanes.find((l) => l.type === 'field');
  lane.kind = 'crowd';
  lane.dir = rng.next() < 0.5 ? 1 : -1;
  lane.speed = k.speed * diff.speed * rng.range(...SPEED_RANGE);
  lane.ents = fillLane(rng, k, null, diff.gap).slice(0, k.most);
  lane.ents.forEach((e, i) => (e.dir = i % 2 ? -lane.dir : lane.dir));
}

function isOpen(lanes, col, row) {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS && !isBlocked(lanes[row], col) && !isPuddle(lanes[row], col);
}

// Spreads a lane's landmarks across it: one gets a spot anywhere, two get
// half the board each.
function placeLandmarks(rng, ids) {
  const share = COLS / Math.max(1, ids.length);
  return ids.map((id, i) => {
    const w = PLACES[id].w;
    const from = Math.floor(i * share);
    const to = Math.floor((i + 1) * share) - w;
    return { id, w, col: rng.int(from, Math.max(from, to)) };
  });
}

// Spreads things along a lane. Now and then a guest (an e-buggy among the
// e-rickshaws) takes a spot. The last gap, across the wrap, is never smaller
// than `gap` either.
function fillLane(rng, k, guest, gap) {
  const ents = [];
  // Keep the original placement window for existing seeds, one lap wide.
  const limit = COLS + 2;
  const end = limit - gap;
  let x = limit - SPAN + rng.range(0, 1.5);
  let guests = 0;
  for (;;) {
    const g = guest && guests < KINDS[guest].most && rng.next() < KINDS[guest].odds ? KINDS[guest] : null;
    if (g) guests += 1;
    const len = g ? g.len : k.len;
    const pack = g ? 1 : rng.int(1, k.pack || 1);
    const width = pack * len + (pack - 1) * PACK_GAP;
    if (x + width > end) break;
    for (let i = 0; i < pack; i++) {
      const e = { x: x + i * (len + PACK_GAP), len, phase: rng.range(0, 6), look: rng.int(0, 3) };
      if (g) e.kind = guest;
      ents.push(e);
    }
    x += width + rng.range(gap, gap + 2.6);
  }
  return ents;
}

// Moves everything on the board forward by dt seconds. A lane goes one way,
// except for things with a `dir` of their own.
export function advanceLanes(lanes, dt, rng, onWake) {
  for (let r = 0; r < lanes.length; r++) {
    const lane = lanes[r];
    if (lane.guard) advanceGuard(lane.guard, dt);
    if (!lane.ents) continue;
    let speed = lane.speed;
    if (lane.nap) {
      lane.nap.timer -= dt;
      if (lane.nap.timer <= 0) {
        lane.nap.sleeping = !lane.nap.sleeping;
        // Without RNG a preview only knows the first transition.
        lane.nap.timer = !rng ? Infinity : lane.nap.sleeping ? rng.range(1.2, 2.8) : rng.range(1, 2.4);
        if (!lane.nap.sleeping && onWake) onWake(lane, r);
      }
      if (lane.nap.sleeping) speed = 0;
    }
    const distances = lane.traffic && advanceTraffic(lane, dt);
    for (const [i, e] of lane.ents.entries()) {
      const dir = e.dir || lane.dir;
      const distance = distances ? distances[i] : speed * dt;
      e.x += distance * dir;
      if (distance > 1e-7) e.phase += dt; // a stopped vehicle's sums can be out by less
      if (dir > 0 ? e.x >= WRAP_RIGHT : e.x < WRAP_LEFT) {
        e.x -= dir * SPAN;
        if (e.warned) e.warned--;
      }
    }
  }
}

// Use the same inset edges as hitAt. Near the board edge the next approach
// can start before the vehicle wraps, so count that warning for the next lap.
export function approachingTraffic(lanes, row, col) {
  let first = null;
  for (let r = row; r >= row - 1; r--) {
    const lane = lanes[r];
    if (lane?.type !== 'road' || !lane.speed) continue;
    for (const e of lane.ents) {
      const dir = e.dir || lane.dir;
      const gap = dir > 0 ? col + 0.3 - (e.x + e.len) : e.x - (col + 0.7);
      const pass = gap < 0 ? 2 : 1;
      const seconds = arrivalSeconds(lane, lane.ents.indexOf(e), gap < 0 ? gap + SPAN : gap);
      if (e.warned >= pass || seconds <= 0 || seconds > WARN_TIME) continue;
      if (!first || seconds < first.seconds) {
        first = { vehicle: e, pass, seconds, row: r, dir, kind: e.kind || lane.kind };
      }
    }
  }
  return first;
}

// The thing in this lane that overlaps a student standing in `col`, if any.
export function hitAt(lane, col) {
  if (!lane || !lane.ents) return null;
  const left = col + 0.2;
  const right = col + 0.8;
  return lane.ents.find((e) => right > e.x + 0.1 && left < e.x + e.len - 0.1) || null;
}

// Says what blocks a tile: a landmark's id (see src/data/places.js), 'tree',
// or null when the way is clear.
export function blockerAt(lane, col) {
  if (!lane) return null;
  const block = lane.blocks && lane.blocks.find((b) => col >= b.col && col < b.col + b.w);
  if (block) return block.id;
  return lane.trees && lane.trees.includes(col) ? 'tree' : null;
}

// Trees and landmarks can't be walked through.
export function isBlocked(lane, col) {
  return blockerAt(lane, col) !== null;
}

export function isPuddle(lane, col) {
  return !!(lane && lane.puddles && lane.puddles.includes(col));
}

// Shortest step count from `from` to any tile matching `goal(c, r)`, or -1.
// Nobody can stop on a puddle, so a step onto one ends a tile further on.
function bfsDistances(lanes, startPos, toTop) {
  const dist = [];
  dist[startPos] = 0;
  const queue = [startPos];
  for (let i = 0; i < queue.length; i++) {
    const pos = queue[i];
    const r = (pos / COLS) | 0;
    const c = pos % COLS;
    const d = dist[pos];
    if (toTop && r === 0) return d;
    for (const [dc, dr] of SIDES) {
      const s = isPuddle(lanes[r + dr], c + dc) ? 2 : 1;
      const nc = c + dc * s;
      const nr = r + dr * s;
      const idx = nr * COLS + nc;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || dist[idx] >= 0 || isBlocked(lanes[nr], nc)) continue;
      dist[idx] = d + 1;
      queue.push(idx);
    }
  }
  return toTop ? -1 : dist;
}

const START_POS = START.row * COLS + START.col;

export function hasRoute(lanes) {
  return bfsDistances(lanes, START_POS, true) >= 0;
}

// Picks the nearest safe, puddle-free grass tile for a stolen ID card where
// start -> card -> mess is reachable and fits within `timeLeft` (HOLD_STEP * 1.5 per step + HURT_TIME).
export function dropCard(lanes, hitCol, hitRow, timeLeft) {
  const fromStart = bfsDistances(lanes, START_POS);
  const picks = [];
  for (let r = 1; r < ROWS - 1; r++) {
    if (lanes[r].type !== 'grass') continue;
    for (let c = 0; c < COLS; c++) {
      if (fromStart[r * COLS + c] >= 0) {
        picks.push([c, r, Math.abs(r - hitRow) * COLS + Math.abs(c - hitCol)]);
      }
    }
  }
  picks.sort((a, b) => a[2] - b[2]);
  for (const [col, row] of picks) {
    const pos = row * COLS + col;
    const d2 = bfsDistances(lanes, pos, true);
    if (d2 >= 0 && (fromStart[pos] + d2) * HOLD_STEP * 1.5 + HURT_TIME <= timeLeft) return { col, row };
  }
  return null;
}
