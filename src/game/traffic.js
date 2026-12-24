import { COLS } from './config.js';
import { CUE_TIME, KINDS, TRAFFIC } from './kinds.js';
import { createRng } from '../engine/rng.js';

// Keep the original four off-board tiles unless a longer kind needs more.
// x is the left edge, so the longest thing must fit entirely to the left.
const LONGEST = Math.max(...Object.values(KINDS).map((k) => k.len));
export const SPAN = COLS + Math.max(4, LONGEST);
export const WRAP_LEFT = -LONGEST;
export const WRAP_RIGHT = WRAP_LEFT + SPAN;
export const WARN_TIME = 0.7; // seconds between the horn and the vehicle
const EPSILON = 1e-7;
const mod = (x) => ((x % SPAN) + SPAN) % SPAN;

// For each physical gap, find the offsets at which it contains three adjacent
// visible columns. The collision grace is the same as hitAt in level.js.
// A gap whose eligible start interval is at least one tile wide covers every
// integer start column in a continuous range of offsets. Cover the entire
// wrap circle with these ranges, so the lane stays safe at any uniform phase.
function safeLayout(ents, headway) {
  const sorted = [...ents].sort((a, b) => a.x - b.x);
  const visibleStarts = COLS - TRAFFIC.safeColumns;
  let firstStart;
  let previousEnd = Infinity; // no eligible gap yet
  for (let i = 0; i < sorted.length; i++) {
    const end = sorted[i].x + sorted[i].len;
    const next = sorted[i + 1]?.x ?? sorted[0].x + SPAN;
    if (next - end < headway - EPSILON) return false;
    const first = end - 0.3 + EPSILON;
    const last = next - (TRAFFIC.safeColumns - 1) - 0.7 - EPSILON;
    if (last - first < 1) continue;
    // Consecutive eligible gaps must have overlapping ranges of safe offsets.
    if (first - previousEnd > visibleStarts) return false;
    firstStart ??= first;
    previousEnd = last;
  }
  // The final eligible gap must also reach the first one across the wrap.
  // With no eligible gap at all this is NaN, so false.
  return firstStart + SPAN - previousEnd <= visibleStarts;
}

function spaced(ents, gaps, anchor) {
  let x = anchor;
  return ents.map((e, i) => {
    const next = { ...e, x: WRAP_LEFT + mod(x - WRAP_LEFT) };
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
    const wider = minimumGap + (free - minimumGap * ents.length) / 2;
    const options = [ents.map(() => free / ents.length)];
    for (let i = 0; i < ents.length; i++) {
      for (let j = i + 1; j < ents.length; j++) options.push(ents.map((_, k) => k === i || k === j ? wider : minimumGap));
    }
    for (const gaps of options) {
      lane.ents = spaced(ents, gaps, anchor);
      if (safeLayout(lane.ents, minimumGap)) return;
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
  const rng = createRng(Math.imul(seed, 1597334677) ^ Math.imul(day, 7919) ^ Math.imul(row + 1, 104729));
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

// Whether the lane stays safe if each vehicle also needs the road it covers in
// `extra[i]` seconds, in front of it.
function fits(lane, extra) {
  return safeLayout(lane.ents.map((e, i) => {
    const extent = lane.speed * extra[i];
    return { x: mod(e.x - (lane.dir < 0 ? extent : 0)), len: e.len + extent };
  }), TRAFFIC.headway);
}

function planPickup(lane, index, s) {
  const distance = (i) => mod((lane.ents[index].x - lane.ents[i].x) * lane.dir);
  const order = [...lane.ents.keys()].sort((a, b) => distance(a) - distance(b));
  for (const delayScale of [1, 0.5, 0.25]) {
    const delays = lane.ents.map((_, i) => order.indexOf(i) * s.followDelay * delayScale);
    if (fits(lane, delays)) return { delays, duration: CUE_TIME + s.brake + s.stop + s.accelerate + Math.max(...delays) };
  }
}

function planBurst(lane, index, s) {
  const duration = s.accelerate + s.hold + s.recover;
  const only = (own, rest) => lane.ents.map((_, i) => i === index ? own : rest);
  // The others never start, so they keep their speed.
  if (fits(lane, only(burstOffset(duration, s), 0))) return { delays: only(0, Infinity), duration: CUE_TIME + duration };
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
    const plan = (settings.brake ? planPickup : planBurst)(lane, index, settings);
    traffic.until = rng.range(...TRAFFIC.interval);
    if (plan) return { ...plan, settings, elapsed: 0 };
  }
  return null;
}

function cueFor(s, t) {
  if (t < -EPSILON) return s.brake ? 'brake' : 'lean';
  if (!s.brake) return t < s.accelerate + s.hold + s.recover ? 'lean' : null;
  const left = s.brake + s.stop - t;
  return left > CUE_TIME ? 'brake' : left > 0 ? 'depart' : null;
}

// Travel along the lane, including the integral of the active speed profile.
function travel(lane, event, index, seconds, elapsed = event?.elapsed) {
  let distance = lane.speed * seconds;
  if (event) {
    const settings = event.settings;
    const t = elapsed - event.delays[index] - CUE_TIME;
    const offset = settings.brake ? pickupOffset : burstOffset;
    distance += lane.speed * (offset(t + seconds, settings) - offset(t, settings));
  }
  return distance;
}

// Forecast the same deterministic event without consuming its random state.
// Upcoming events are chosen while the lane advances uniformly, so the
// relative spacing used to admit them is unchanged.
export function arrivalSeconds(lane, index, gap) {
  const traffic = lane.traffic;
  if (!traffic) return gap / lane.speed;
  let event = traffic.event;
  let elapsed = event?.elapsed;
  if (!event && traffic.until <= WARN_TIME) {
    event = chooseEvent({ ...lane, traffic: { ...traffic } });
    elapsed = -Math.max(0, Math.ceil(traffic.until * 60) - 1) / 60; // it starts on a tick
  }
  if (!event) return gap / lane.speed;
  // Halve the steps up to a second, which is past WARN_TIME.
  let seconds = 0;
  for (let step = 0.5; step > 1e-5; step /= 2) {
    if (travel(lane, event, index, seconds + step, elapsed) < gap) seconds += step;
  }
  return seconds;
}

// Each manoeuvre is admitted only when its swept relative positions preserve
// headway and a three-column opening at every wrap phase. Pickup followers
// run the same profile at successive delays, whose maximum relative travel
// is bounded by speed * delay. A burst reserves its extra distance up front.
// Returns how far each vehicle goes in this step.
export function advanceTraffic(lane, dt) {
  const traffic = lane.traffic;
  if (!traffic.event) {
    traffic.until -= dt;
    if (traffic.until <= 0) traffic.event = chooseEvent(lane);
  }
  const event = traffic.event;
  const distances = lane.ents.map((e, i) => {
    const age = event ? event.elapsed - event.delays[i] + dt : -1;
    e.cue = age < 0 ? null : cueFor(event.settings, age - CUE_TIME);
    return travel(lane, event, i, dt);
  });
  if (event) {
    event.elapsed += dt;
    if (event.elapsed >= event.duration) traffic.event = null;
  }
  return distances;
}
