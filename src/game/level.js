import { COLS, ROWS, START, SNACKS, dayDifficulty } from './config.js';
import { KINDS } from './kinds.js';
import { BHAWANS } from '../data/bhawans.js';
import { MENUS } from '../data/menus.js';
import { ROUTE } from '../data/route.js';
import { PLACES } from '../data/places.js';
import { createRng } from '../engine/rng.js';

// Keep the original four off-board tiles unless a longer kind needs more.
// x is the left edge, so the longest thing must fit entirely to the left.
const LONGEST = Math.max(...Object.values(KINDS).map((k) => k.len));
export const SPAN = COLS + Math.max(4, LONGEST);
const WRAP_LEFT = -LONGEST;
const WRAP_RIGHT = WRAP_LEFT + SPAN;
const PACK_GAP = 0.25; // space between dogs in one pack
const MOVING = { road: true, track: true, lawn: true, path: true, ground: true };

// Builds one day on the campus route: what moves in each lane, which way and
// how fast, where the trees are and where each landmark stands.
export function generateDay(day, seed) {
  const rng = createRng((Math.imul(seed >>> 0, 31) + day * 7919) >>> 0);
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
      const own = Object.keys(KINDS).filter((k) => KINDS[k].lanes.includes(type) && KINDS[k].from <= day);
      const kind = rng.pick(own.filter((k) => !KINDS[k].joins));
      const k = KINDS[kind];
      const guest = own.find((g) => KINDS[g].joins === kind);
      lane.kind = kind;
      lane.dir = dir;
      lane.speed = k.speed * diff.speed * rng.range(0.85, 1.15);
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
  return {
    day,
    seed: s,
    bhawan: BHAWANS[(day - 1 + (s % BHAWANS.length)) % BHAWANS.length],
    menu: rng.pick(MENUS),
    closesAt: diff.closesIn, // when the mess shuts; chai pushes it back
    closed: false,
    soon: false, // true once the countdown has reached SOON
    start: 'lhc',
    lanes,
  };
}

// Leaves a snack on some of the grass and on LBS field: mostly samosas,
// some chai, and now and then a spare life.
function placeSnacks(rng, lanes) {
  lanes.forEach((lane, r) => {
    if (r === 0 || r === ROWS - 1) return;
    if (lane.type !== 'grass' && lane.type !== 'field') return;
    if (rng.next() >= SNACKS.odds) return;
    const free = [];
    for (let c = 0; c < COLS; c++) if (!isBlocked(lane, c)) free.push(c);
    const roll = rng.next();
    const kind = roll < 0.12 ? 'life' : roll < 0.45 ? 'chai' : 'samosa';
    lane.snacks = [{ col: rng.pick(free), kind }];
  });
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

// Moves everything on the board forward by dt seconds.
export function advanceLanes(lanes, dt, rng, onWake) {
  for (let r = 0; r < lanes.length; r++) {
    const lane = lanes[r];
    if (!lane.ents) continue;
    let v = lane.speed * lane.dir;
    if (lane.nap) {
      lane.nap.timer -= dt;
      if (lane.nap.timer <= 0) {
        lane.nap.sleeping = !lane.nap.sleeping;
        lane.nap.timer = lane.nap.sleeping ? rng.range(1.2, 2.8) : rng.range(1, 2.4);
        if (!lane.nap.sleeping && onWake) onWake(lane, r);
      }
      if (lane.nap.sleeping) v = 0;
    }
    for (const e of lane.ents) {
      e.x += v * dt;
      if (v) e.phase += dt;
      if (lane.dir > 0 && e.x >= WRAP_RIGHT) e.x -= SPAN;
      else if (lane.dir < 0 && e.x < WRAP_LEFT) e.x += SPAN;
    }
  }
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

// True if trees and landmarks leave some way from the start to the mess.
export function hasRoute(lanes) {
  const seen = new Set([`${START.col},${START.row}`]);
  const queue = [[START.col, START.row]];
  while (queue.length) {
    const [c, r] = queue.shift();
    if (r === 0) return true;
    for (const [dc, dr] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
      const nc = c + dc;
      const nr = r + dr;
      const key = `${nc},${nr}`;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || seen.has(key) || isBlocked(lanes[nr], nc)) continue;
      seen.add(key);
      queue.push([nc, nr]);
    }
  }
  return false;
}
