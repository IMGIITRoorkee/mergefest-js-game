import { createGame, playerPosition } from '../src/game/game.js';
import { guardSees, hitAt, isBlocked, isPuddle, placeGuard } from '../src/game/level.js';
import { COLS, ROWS, START, LIVES, SNACKS, HOP_TIME } from '../src/game/config.js';

export const DT = 1 / 60;
export const ACTION_TICKS = 10; // ~0.167 s per step (human tap cadence > HOP_TIME 0.11 s)
export const MARGIN_TICKS = 2; // ~33 ms safety buffer around each step
const HOP_TICKS = Math.ceil(HOP_TIME / DT);
export const MAX_WAIT = 12; // at most ~2 s waiting in one spot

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

// A game waiting to start this day's dinner, or the breakfast run after it.
// `guard` puts the lawn guard on the board whatever his roll says, where he
// would be if he had come.
export function gameFor(day, seed, morning = false, onEvent, guard = false) {
  const game = createGame({ seed, day, onEvent });
  if (guard) placeGuard(day, seed, game.state.level.lanes, 1);
  if (morning) {
    Object.assign(game.state, { mode: 'won', wait: 0 });
    game.step(DT);
  }
  return game;
}

/**
 * Searches (col, row, tick, chaiMask) using the real game rules (`createGame`,
 * `step`, `move`) and verifies any found route by replaying it on a fresh game.
 * `actionTicks` is how many ticks one step or one wait takes: the tap cadence
 * by default, or HOLD_STEP's when planning a walk that is held.
 */
export function solveDay(day, seed, { actionTicks = ACTION_TICKS, verifyMargin = false, morning = false, guard = false } = {}) {
  const sim = gameFor(day, seed, morning, undefined, guard);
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

  // Lazily step `sim` and snapshot only moving lanes' entity intervals as ticks are reached.
  const snapshots = [];
  const hitCache = [];
  function snapshotUpTo(targetTick) {
    while (snapshots.length <= targetTick) {
      const snap = sim.state.level.lanes.map((l) =>
        l.ents || l.guard ? { ents: l.ents?.map((e) => ({ x: e.x, len: e.len })), guard: l.guard && { ...l.guard } } : null
      );
      snapshots.push(snap);
      hitCache.push(new Uint8Array(ROWS * COLS)); // 0 = unknown, 1 = safe, 2 = hit
      sim.step(DT);
    }
  }

  // Nothing hits a student there, and the guard's torch doesn't reach.
  function isCellSafe(c, r, t) {
    if (!lanes[r].ents && !lanes[r].guard) return true;
    snapshotUpTo(t);
    const lane = snapshots[t][r];
    if (!Number.isInteger(c)) return !hitAt(lane, c) && !guardSees(lane, c);
    const idx = r * COLS + c;
    const cache = hitCache[t];
    if (cache[idx] !== 0) return cache[idx] === 1;
    const hit = hitAt(lane, c) || guardSees(lane, c);
    cache[idx] = hit ? 2 : 1;
    return !hit;
  }

  function isWindowSafe(c, r, fromTick, toTick) {
    for (let t = fromTick; t <= toTick; t++) {
      if (!isCellSafe(c, r, t)) return false;
    }
    return true;
  }

  function hopSafe(fromCol, fromRow, col, row, tick, margin) {
    const p = { fromCol, fromRow, col, row, hop: 0 };
    for (let i = 1; i <= HOP_TICKS; i++) {
      p.hop = Math.min(1, p.hop + DT / HOP_TIME);
      const pos = playerPosition(p);
      if (!isWindowSafe(pos.col, Math.round(pos.row), tick + i - margin, tick + i + margin)) return false;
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

  const heap = [];
  let startTick = 0;
  // Map state key -> smallest consecutive `wait` seen so far; fewer waits strictly dominates more waits.
  const seen = new Map();

  let failure;
  while (heap.length || startTick < actionTicks) {
    // Traffic runs before the first press. Try a different phase only if this cadence found no route.
    if (!heap.length) {
      heap.push({ c: START.col, r: START.row, t: startTick++, mask: 0, wait: 0, f: START.row * actionTicks, prev: null });
    }
    const cur = popHeap(heap);
    if (cur.r === 0) {
      const moves = [];
      for (let p = cur; p.prev; p = p.prev) moves.push({ tick: p.prev.t, dc: p.move[0], dr: p.move[1] });
      moves.reverse();
      const result = replayAndVerify(day, seed, moves, morning, guard);
      if (!result.won) {
        failure = result.failure;
        continue;
      }
      if (!verifyMargin) return result;
      failure = checkMargin(day, seed, moves, morning, guard);
      if (!failure) return result;
      continue;
    }

    const limitTicks = closesTicks + popcount(cur.mask) * chaiBonusTicks;
    if (cur.t + actionTicks >= limitTicks) continue;

    for (const [dc, dr] of dirs) {
      let nc = cur.c + dc;
      let nr = cur.r + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      if (blocked[nr * COLS + nc]) continue;
      const waiting = dc === 0 && dr === 0;
      if (waiting && cur.wait >= MAX_WAIT) continue;

      let nt = cur.t + actionTicks;
      const margin = cur.prev ? MARGIN_TICKS : 0;
      let landing = cur.t;
      if (!waiting && nr !== 0) {
        if (!hopSafe(cur.c, cur.r, nc, nr, cur.t, margin)) continue;
        landing += HOP_TICKS;
      }
      // A puddle slides the student one tile on (always an open one), and the
      // next move waits for that: the step takes the time of two.
      if (isPuddle(lanes[nr], nc)) {
        if (!hopSafe(nc, nr, nc + dc, nr + dr, landing, margin)) continue;
        landing += HOP_TICKS;
        nt += actionTicks;
        nc += dc;
        nr += dr;
      }
      if (!isWindowSafe(nc, nr, landing + 1, nt + MARGIN_TICKS)) continue;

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

  return { won: false, time: null, moves: [], failure };
}

// A route must lose no life, reach the mess in time and never be sent back by
// the guard, who leaves the student safe for a while as a hit does.
const failed = (state) => state.lives !== LIVES || state.level.closed || state.safe > 0;

// Each window starts at the earlier of the two presses and ends just before
// the next window. Clean moves leave the seeded traffic on the same timeline.
function marginWindow(day, seed, offset, morning, guard) {
  const nominal = gameFor(day, seed, morning, undefined, guard);
  const shifted = gameFor(day, seed, morning, undefined, guard);
  let start = 0;

  function play(game, move, press, end) {
    const s = game.state;
    for (let t = start; t < end; t++) {
      if (t === press && (move.dc || move.dr)) {
        if (game.move(move.dc, move.dr) !== 'moved') return false;
        if (s.mode === 'won') return s.meal?.place === 'mess';
      }
      game.step(DT);
      if (failed(s)) return false;
    }
    return true;
  }

  return (move, i, next) => {
    const press = i === 0 ? move.tick : move.tick + offset;
    const end = next ? next.tick + Math.min(0, offset) : Math.max(move.tick, press) + 1;
    if (Math.min(move.tick, press) < start || Math.max(move.tick, press) >= end) return false;
    if (!play(nominal, move, move.tick, end) || !play(shifted, move, press, end)) return false;
    start = end;
    const a = nominal.state;
    const b = shifted.state;
    if (!next) return a.mode === 'won' && b.mode === 'won';
    // The verified suffix is shared only after both hops (including slides)
    // have settled on the same tile with the same time left.
    return a.mode === 'play' && b.mode === 'play' && a.clock === b.clock &&
      a.level.closesAt === b.level.closesAt && !a.queued && !b.queued &&
      a.player.hop === 1 && b.player.hop === 1 &&
      a.player.col === b.player.col && a.player.row === b.player.row;
  };
}

export function checkMargin(day, seed, moves, morning = false, guard = false) {
  const windows = [];
  for (let offset = -MARGIN_TICKS; offset <= MARGIN_TICKS; offset++) {
    if (offset) windows.push(marginWindow(day, seed, offset, morning, guard));
  }
  for (let i = 0; i < moves.length; i++) {
    for (const check of windows) {
      if (!check(moves[i], i, moves[i + 1])) return checkFullReplays(day, seed, moves, morning, guard);
    }
  }
}

// Overlapping hops, a shifted first press after a wait, or a failed window
// need independent replays to identify the first failing move and offset.
function checkFullReplays(day, seed, moves, morning, guard) {
  for (let i = 1; i < moves.length; i++) {
    const move = moves[i];
    if (!move.dc && !move.dr) continue;
    for (let offset = -MARGIN_TICKS; offset <= MARGIN_TICKS; offset++) {
      if (!offset) continue;
      const shifted = moves.slice();
      shifted[i] = { ...move, tick: move.tick + offset };
      if (!replayAndVerify(day, seed, shifted, morning, guard).won) {
        return `move ${i + 1} at tick ${move.tick}, offset ${offset}`;
      }
    }
  }
}

// Replays the found moves on a clean `createGame` instance using only `move` and `step`.
export function replayAndVerify(day, seed, moves, morning = false, guard = false) {
  const game = gameFor(day, seed, morning, undefined, guard);
  let idx = 0;
  let tick = 0;
  while (game.state.mode === 'ready' || game.state.mode === 'play') {
    while (idx < moves.length && moves[idx].tick === tick) {
      const { dc, dr } = moves[idx++];
      if (dc !== 0 || dr !== 0) game.move(dc, dr);
    }
    if (game.state.mode !== 'ready' && game.state.mode !== 'play') break;
    game.step(DT);
    if (failed(game.state)) break;
    tick++;
    if (tick > 3000) break;
  }
  const won = game.state.mode === 'won' && game.state.meal?.place === 'mess' && game.state.lives === LIVES;
  if (!won) return { won, time: null, moves, failure: `move ${idx} at tick ${tick}` };
  return { won, time: game.state.clock, moves };
}
