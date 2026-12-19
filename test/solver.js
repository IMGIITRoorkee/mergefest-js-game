import { createGame } from '../src/game/game.js';
import { hitAt, isBlocked, isPuddle } from '../src/game/level.js';
import { COLS, ROWS, START, LIVES, SNACKS, HOP_TIME, MESS_COUNTER } from '../src/game/config.js';

export const DT = 1 / 60;
export const ACTION_TICKS = 10; // ~0.167 s per step (human tap cadence > HOP_TIME 0.11 s)
export const MARGIN_TICKS = 2; // ~33 ms safety buffer around each step
const HOP_TICKS = Math.ceil(HOP_TIME / DT);
export const MAX_WAIT = 30; // wait up to 5 s in one spot for a safe traffic gap

// Min-heap keyed by A* f-score so the search stays O(log N) per pop.
function pushHeap(heap, node) {
  heap.push(node);
  let i = heap.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p].f <= heap[i].f) break;
    [heap[p], heap[i]] = [heap[i], heap[p]];
    i = p;
  }
}

function popHeap(heap) {
  const top = heap[0];
  const last = heap.pop();
  if (heap.length) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      let best = i;
      const l = 2 * i + 1;
      const r = l + 1;
      if (l < heap.length && heap[l].f < heap[best].f) best = l;
      if (r < heap.length && heap[r].f < heap[best].f) best = r;
      if (best === i) break;
      [heap[i], heap[best]] = [heap[best], heap[i]];
      i = best;
    }
  }
  return top;
}

/**
 * Searches (col, row, tick, chaiMask) using the real game rules (`createGame`,
 * `step`, `move`) and verifies any found route by replaying it on a fresh game.
 * `actionTicks` is how many ticks one step or one wait takes: the tap cadence
 * by default, or HOLD_STEP's when planning a walk that is held.
 */
export function solveDay(day, seed, { actionTicks = ACTION_TICKS, target = 'mess' } = {}) {
  const sim = createGame({ seed, day });
  sim.start();

  const { lanes, closesAt } = sim.state.level;
  const blocked = new Uint8Array(ROWS * COLS);
  const chaiIndex = new Int8Array(ROWS * COLS).fill(-1);
  let chaiCount = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (isBlocked(lanes[r], c)) blocked[r * COLS + c] = 1;
    }
    for (const s of lanes[r].snacks || []) {
      if (s.kind === 'chai' && chaiCount < 16) {
        chaiIndex[r * COLS + s.col] = chaiCount++;
      }
    }
  }
  const entrance = target === 'mess' ? MESS_COUNTER - 3 : MESS_COUNTER;
  for (let c = 0; c < COLS; c++) {
    if (c < entrance || c >= entrance + 3) blocked[c] = 1;
  }

  // Lazily step `sim` and snapshot only moving lanes' entity intervals as ticks are reached.
  const snapshots = [];
  const hitCache = [];
  function snapshotUpTo(targetTick) {
    while (snapshots.length <= targetTick) {
      const snap = sim.state.level.lanes.map((l) =>
        l.ents ? { ents: l.ents.map((e) => ({ x: e.x, len: e.len })) } : null
      );
      snapshots.push(snap);
      hitCache.push(new Uint8Array(ROWS * COLS)); // 0 = unknown, 1 = safe, 2 = hit
      sim.step(DT);
    }
  }

  function isCellSafe(c, r, t) {
    const idx = r * COLS + c;
    if (blocked[idx]) return false;
    snapshotUpTo(t);
    const cache = hitCache[t];
    if (cache[idx] !== 0) return cache[idx] === 1;
    const lane = snapshots[t][r];
    const hit = lane ? hitAt(lane, c) !== null : false;
    cache[idx] = hit ? 2 : 1;
    return !hit;
  }

  function isWindowSafe(c, r, fromTick, toTick) {
    for (let t = fromTick; t <= toTick; t++) {
      if (!isCellSafe(c, r, t)) return false;
    }
    return true;
  }

  function popcount(x) {
    let n = 0;
    while (x) {
      n += x & 1;
      x >>= 1;
    }
    return n;
  }

  const closesTicks = Math.floor(closesAt / DT);
  const chaiBonusTicks = Math.floor(SNACKS.chai.seconds / DT);
  const dirs = [[0, -1], [-1, 0], [1, 0], [0, 1], [0, 0]];

  const heap = [{ c: START.col, r: START.row, t: 0, mask: 0, wait: 0, f: START.row * actionTicks, prev: null, move: null }];
  // Map state key -> smallest consecutive `wait` seen so far; fewer waits strictly dominates more waits.
  const seen = new Map();

  while (heap.length) {
    const cur = popHeap(heap);
    if (cur.r === 0 && cur.c >= entrance && cur.c < entrance + 3) {
      const moves = [];
      for (let p = cur; p.prev; p = p.prev) moves.push({ tick: p.prev.t, dc: p.move[0], dr: p.move[1] });
      moves.reverse();
      return replayAndVerify(day, seed, moves, target);
    }

    const counterGrace = target === 'canteen' ? Math.ceil(3 / DT) : 0;
    const limitTicks = closesTicks + counterGrace + popcount(cur.mask) * chaiBonusTicks;
    if (cur.t + actionTicks >= limitTicks) continue;

    for (const [dc, dr] of dirs) {
      let nc = cur.c + dc;
      let nr = cur.r + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      const waiting = dc === 0 && dr === 0;
      if (waiting && cur.wait >= MAX_WAIT) continue;

      let nt = cur.t + actionTicks;
      let from = cur.t + 1;
      // A puddle slides the student one tile on (always an open one), and the
      // next move waits for that: the step takes the time of two.
      if (isPuddle(lanes[nr], nc)) {
        if (!isWindowSafe(nc, nr, from, cur.t + HOP_TICKS + MARGIN_TICKS)) continue;
        from = cur.t + HOP_TICKS;
        nt += actionTicks;
        nc += dc;
        nr += dr;
      }
      // Check destination cell across the hop + safety margin.
      if (!isWindowSafe(nc, nr, from, nt + MARGIN_TICKS)) continue;

      const ci = chaiIndex[nr * COLS + nc];
      const nMask = !waiting && ci >= 0 ? cur.mask | (1 << ci) : cur.mask;
      const nWait = waiting ? cur.wait + 1 : 0;
      const key = `${nc},${nr},${nt},${nMask}`;
      const prevWait = seen.get(key);
      if (prevWait !== undefined && prevWait <= nWait) continue;
      seen.set(key, nWait);

      pushHeap(heap, {
        c: nc,
        r: nr,
        t: nt,
        mask: nMask,
        wait: nWait,
        f: nt + nr * actionTicks,
        prev: cur,
        move: [dc, dr],
      });
    }
  }

  if (target === 'mess') return solveDay(day, seed, { actionTicks, target: 'canteen' });
  return { won: false, time: null, moves: [] };
}

// Replays the found moves on a clean `createGame` instance using only `move` and `step`.
export function replayAndVerify(day, seed, moves, target = 'mess') {
  const game = createGame({ seed, day });
  let idx = 0;
  let tick = 0;
  while (game.state.mode === 'ready' || game.state.mode === 'play') {
    while (idx < moves.length && moves[idx].tick === tick) {
      const { dc, dr } = moves[idx++];
      if (dc !== 0 || dr !== 0) game.move(dc, dr);
    }
    if (game.state.mode !== 'ready' && game.state.mode !== 'play') break;
    game.step(DT);
    tick++;
    if (tick > 3000) break;
  }
  const won = game.state.mode === 'won' && game.state.meal?.place === target && game.state.lives === LIVES;
  return { won, time: won ? game.state.clock : null, moves };
}
