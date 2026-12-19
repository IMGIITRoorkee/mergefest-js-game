import { COLS } from './config.js';
import { KINDS, TRAFFIC } from './kinds.js';
import { createRng } from '../engine/rng.js';

const LONGEST = Math.max(...Object.values(KINDS).map((k) => k.len));
export const SPAN = COLS + Math.max(4, LONGEST);
export const WRAP_LEFT = -LONGEST;
export const WRAP_RIGHT = WRAP_LEFT + SPAN;
const EPSILON = 1e-7;
const mod = (x) => ((x % SPAN) + SPAN) % SPAN;
const wrap = (x) => WRAP_LEFT + mod(x - WRAP_LEFT);

// For each physical gap, find the offsets at which it contains three adjacent
// visible columns. The collision grace is the same as hitAt in level.js.
// A gap whose eligible start interval is at least one tile wide covers every
// integer start column in a continuous range of offsets. Cover the entire
// wrap circle with these ranges, so the lane stays safe at any uniform phase.
function safeLayout(ents, headway) {
  const sorted = [...ents].sort((a, b) => a.x - b.x);
  const visibleStarts = COLS - TRAFFIC.safeColumns;
  let firstStart;
  let previousEnd;
  for (let i = 0; i < sorted.length; i++) {
    const end = sorted[i].x + sorted[i].len;
    const next = sorted[(i + 1) % sorted.length].x + (i + 1 === sorted.length ? SPAN : 0);
    if (next - end < headway - EPSILON) return false;
    const first = end - 0.3 + EPSILON;
    const last = next - (TRAFFIC.safeColumns - 1) - 0.7 - EPSILON;
    if (last - first < 1) continue;
    // Consecutive eligible gaps must have overlapping ranges of safe offsets.
    if (previousEnd !== undefined && first - previousEnd > visibleStarts) return false;
    firstStart ??= first;
    previousEnd = last;
  }
  // The final eligible gap must also reach the first one across the wrap.
  return firstStart !== undefined && firstStart + SPAN - previousEnd <= visibleStarts;
}

function spaced(ents, gaps, anchor) {
  let x = anchor;
  return ents.map((e, i) => {
    const next = { ...e, x: wrap(x) };
    x += e.len + gaps[i];
    return next;
  }).sort((a, b) => a.x - b.x);
}

// Retain the seeded layout whenever it already guarantees a safe crossing.
// Otherwise try equal spacing, then two wider gaps, preserving the original
// number and kinds of vehicles whenever possible.
function ensureLayout(lane, minimumGap) {
  if (safeLayout(lane.ents, minimumGap)) return;
  const anchor = lane.ents[0].x;
  let ents = lane.ents;
  while (ents.length) {
    const free = SPAN - ents.reduce((total, e) => total + e.len, 0);
    const even = spaced(ents, ents.map(() => free / ents.length), anchor);
    if (safeLayout(even, minimumGap)) { lane.ents = even; return; }
    for (let i = 0; i < ents.length; i++) {
      for (let j = i + 1; j < ents.length; j++) {
        const gaps = ents.map(() => minimumGap);
        gaps[i] += (free - minimumGap * ents.length) / 2;
        gaps[j] = gaps[i];
        const candidate = spaced(ents, gaps, anchor);
        if (safeLayout(candidate, minimumGap)) { lane.ents = candidate; return; }
      }
    }
    // Every road kind keeps at least one vehicle; keep an e-buggy in mixed
    // traffic as long as another e-rickshaw can be removed instead.
    let remove = ents.findLastIndex((e) => !e.kind);
    if (remove < 0) remove = ents.length - 1;
    ents = ents.filter((_, i) => i !== remove);
  }
}

function settingsFor(lane, entity, day) {
  const settings = KINDS[entity.kind || lane.kind].traffic;
  return day >= settings?.from ? settings : null;
}

export function setUpTraffic(lane, day, seed, row, minimumGap) {
  if (day < TRAFFIC.from || lane.type !== 'road') return;
  ensureLayout(lane, minimumGap);
  if (!lane.ents.some((e) => settingsFor(lane, e, day))) return;
  const rng = createRng((Math.imul(seed, 1597334677) ^ Math.imul(day, 7919) ^ Math.imul(row + 1, 104729)) >>> 0);
  lane.traffic = { day, seed: rng.int(1, 2147483646), until: rng.range(0.5, 2), event: null };
}

// The integral of a linear change in speed, in seconds at the lane's speed.
function ramp(t, duration) {
  const elapsed = Math.max(0, Math.min(t, duration));
  return elapsed * elapsed / (2 * duration) + Math.max(0, t - duration);
}

function pickupOffset(t, s) {
  return -ramp(t, s.brake) + ramp(t - s.brake - s.stop, s.accelerate);
}

function burstOffset(t, s) {
  return s.extra * (ramp(t, s.accelerate) - ramp(t - s.accelerate - s.hold, s.recover));
}

function expanded(e, dir, extent) {
  return { x: wrap(e.x - (dir < 0 ? extent : 0)), len: e.len + extent };
}

function planPickup(lane, index, s) {
  const distance = (i) => mod((lane.ents[index].x - lane.ents[i].x) * lane.dir);
  const order = [...lane.ents.keys()].sort((a, b) => distance(a) - distance(b));
  for (const delayScale of [1, 0.5, 0.25]) {
    const delays = lane.ents.map(() => 0);
    for (let i = 1; i < order.length; i++) delays[order[i]] = i * s.followDelay * delayScale;
    const occupied = lane.ents.map((e, i) => expanded(e, lane.dir, lane.speed * delays[i]));
    if (safeLayout(occupied, TRAFFIC.headway)) return { delays, duration: s.cue + s.brake + s.stop + s.accelerate + Math.max(...delays) };
  }
  return null;
}

function planBurst(lane, index, s) {
  const duration = s.accelerate + s.hold + s.recover;
  const extent = lane.speed * burstOffset(duration, s);
  const occupied = lane.ents.map((e, i) => expanded(e, lane.dir, i === index ? extent : 0));
  if (!safeLayout(occupied, TRAFFIC.headway)) return null;
  return { delays: lane.ents.map((_, i) => i === index ? 0 : null), duration: s.cue + duration };
}

function chooseEvent(lane) {
  const traffic = lane.traffic;
  const rng = createRng(traffic.seed);
  const candidates = [...lane.ents.keys()].filter((i) => settingsFor(lane, lane.ents[i], traffic.day));
  const first = rng.int(0, candidates.length - 1);
  traffic.seed = rng.int(1, 2147483646);
  for (let i = 0; i < candidates.length; i++) {
    const index = candidates[(first + i) % candidates.length];
    const settings = settingsFor(lane, lane.ents[index], traffic.day);
    const plan = settings.mode === 'pickup' ? planPickup(lane, index, settings) : planBurst(lane, index, settings);
    traffic.until = rng.range(...settings.interval);
    if (plan) return { ...plan, settings, elapsed: 0 };
  }
  return null;
}

function cueFor(s, t) {
  if (t < -EPSILON) return s.mode === 'pickup' ? 'brake' : 'lean';
  if (s.mode === 'burst') return t < s.accelerate + s.hold + s.recover ? 'lean' : null;
  if (t < s.brake + s.stop - s.depart) return 'brake';
  if (t < s.brake + s.stop) return 'depart';
  return null;
}

// Travel along the lane, including the integral of the active speed profile.
function travel(lane, event, index, seconds, elapsed = event?.elapsed) {
  let distance = lane.speed * seconds;
  if (event && event.delays[index] !== null) {
    const settings = event.settings;
    const t = elapsed - event.delays[index] - settings.cue;
    const offset = settings.mode === 'pickup' ? pickupOffset : burstOffset;
    distance += lane.speed * (offset(t + seconds, settings) - offset(t, settings));
  }
  return distance;
}

// Forecast the same deterministic event without consuming its random state.
// Upcoming events are chosen while the lane advances uniformly, so the
// relative spacing used to admit them is unchanged.
export function arrivalSeconds(lane, index, gap, limit, dt) {
  const traffic = lane.traffic;
  if (!traffic) return gap / lane.speed;
  let event = traffic.event;
  let elapsed = event?.elapsed;
  if (!event && traffic.until <= limit) {
    const start = Math.max(0, (Math.ceil(traffic.until / dt) - 1) * dt);
    event = chooseEvent({ ...lane, traffic: { ...traffic } });
    elapsed = -start;
  }
  if (!event || event.delays[index] === null) return gap / lane.speed;
  if (travel(lane, event, index, limit, elapsed) < gap) return Infinity;
  let low = 0;
  let high = limit;
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    if (travel(lane, event, index, mid, elapsed) < gap) low = mid;
    else high = mid;
  }
  return high;
}

// Each manoeuvre is admitted only when its swept relative positions preserve
// headway and a three-column opening at every wrap phase. Pickup followers
// run the same profile at successive delays, whose maximum relative travel
// is bounded by speed * delay. A burst reserves its extra distance up front.
export function advanceTraffic(lane, dt) {
  const traffic = lane.traffic;
  if (!traffic.event) {
    traffic.until -= dt;
    if (traffic.until <= 0) traffic.event = chooseEvent(lane);
  }
  const event = traffic.event;
  for (let i = 0; i < lane.ents.length; i++) {
    const e = lane.ents[i];
    const distance = travel(lane, event, i, dt);
    e.cue = null;
    if (event && event.delays[i] !== null) {
      const { settings: s } = event;
      const age = event.elapsed - event.delays[i];
      const t = age - s.cue;
      if (age + dt >= 0) e.cue = cueFor(s, t + dt);
    }
    const next = e.x + lane.dir * distance;
    if ((lane.dir > 0 ? next >= WRAP_RIGHT : next < WRAP_LEFT) && e.warned) e.warned--;
    e.x = wrap(next);
    if (distance > EPSILON) e.phase += dt;
  }
  if (event) {
    event.elapsed += dt;
    if (event.elapsed >= event.duration) traffic.event = null;
  }
}
