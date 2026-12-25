import { COLS, ROWS, START, HOLD_STEP, HOP_TIME } from './config.js';
import { hitAt, isBlocked, SPAN } from './level.js';
import { playerPosition } from './game.js';

const HORIZON = 8;
const TILES = COLS * ROWS;
const moves = [-COLS, 0, -1, 1, COLS];
const tick = 1 / 60;
const period = Math.round(HOLD_STEP / tick);

// Even bits are columns, odd bits the gaps crossed by sideways hops.
// hitAt overlaps for player columns in (x - 0.7, x + length - 0.3).
function sweep(left, right) {
  const first = Math.max(0, 2 * Math.ceil(left) - 1);
  const last = Math.min(2 * COLS - 2, 2 * Math.floor(right) + 1);
  return last < first ? 0 : ((1 << (last - first + 1)) - 1) << first;
}

export function unsafe(lane, window, delay = 0) {
  if (!lane.ents) return 0;
  const from = delay + window * HOLD_STEP;
  const to = from + HOLD_STEP;
  // A pack can change pace on the tick its timer expires. After that
  // include everything from standing still to walking at full speed.
  const nap = lane.nap;
  const known = nap ? Math.max(0, nap.timer - tick) : to;
  const min = nap?.sleeping ? 0 : Math.min(from, known);
  const max = nap?.sleeping ? Math.max(0, to - known) : to;
  let mask = 0;
  for (let i = 0; i < lane.ents.length; i++) {
    const e = lane.ents[i];
    const speed = lane.speed * (e.dir || lane.dir);
    const left = e.x + speed * (speed > 0 ? min : max) - 0.7;
    const right = e.x + speed * (speed > 0 ? max : min) + e.len - 0.3;
    mask |= sweep(left, right);
    if (left < 0) mask |= sweep(left + SPAN, right + SPAN);
    if (right > COLS - 1) mask |= sweep(left - SPAN, right - SPAN);
  }
  return mask;
}

function outside(tile, delta) {
  const col = tile % COLS;
  return tile + delta < 0 || tile + delta >= TILES ||
    (delta === -1 && !col) || (delta === 1 && col === COLS - 1);
}

export function createGhost(lanes) {
  const player = { ...START, fromCol: START.col, fromRow: START.row, hop: 1, face: 0 };
  let front = new Uint16Array(TILES);
  let next = new Uint16Array(TILES);
  const distance = new Uint16Array(TILES);
  const parent = new Int8Array(TILES * HORIZON);
  const masks = new Int32Array(ROWS);
  const path = new Int8Array(HORIZON);
  let count = 0;
  let elapsed = 0;
  let ticks = period + HORIZON;
  let size;

  // Flood from the mess once. Zero means a tree, a building or no route.
  let tail = 0;
  for (let c = 0; c < COLS; c++) {
    front[tail++] = c;
    distance[c] = 1;
  }
  let head = 0;
  function flood() {
    const end = head + Math.ceil(TILES / period);
    while (head < tail && head < end) {
      const at = front[head++];
      for (let k = 0; k < moves.length; k++) {
        const delta = moves[k];
        const dest = at + delta;
        if (distance[dest] || outside(at, delta)) continue;
        if (isBlocked(lanes[Math.floor(dest / COLS)], dest % COLS)) continue;
        distance[dest] = distance[at] + 1;
        front[tail++] = dest;
      }
    }
  }

  // Search one time window at a time. Commit only to a complete crossing
  // ending on safe ground closer to dinner. Otherwise wait and try again.
  // Spread the eight layers over eight ticks. Forecast from the same
  // departure time even though traffic advances between layers.
  function plan(w) {
    const start = player.row * COLS + player.col;
    if (!w) {
      front[0] = start;
      size = 1;
    }
    const base = w * TILES;
    parent.fill(127, base, base + TILES);
    masks.fill(-1);
    let n = 0;
    for (let i = 0; i < size; i++) {
      const at = front[i];
      const row = Math.floor(at / COLS);
      const col = at % COLS;
      if (masks[row] < 0) masks[row] = unsafe(lanes[row], w, ticks * tick);
      if (masks[row] & (1 << (2 * col))) continue;
      for (let k = 0; k < moves.length; k++) {
        const delta = moves[k];
        let dest = at + delta;
        // Wait for a gap instead of fanning out into lanes behind us.
        if (!distance[dest] || distance[dest] > distance[start]) continue;
        if (parent[base + dest] !== 127 || outside(at, delta)) continue;
        const r = Math.floor(dest / COLS);
        if (masks[r] < 0) masks[r] = unsafe(lanes[r], w, ticks * tick);
        if (masks[r] & (1 << (2 * (dest % COLS)))) continue;
        if (Math.abs(delta) === 1 && (masks[row] & (1 << (2 * col + delta)))) continue;
        parent[base + dest] = delta;
        if (!lanes[r].ents && distance[dest] < distance[start]) {
          for (let j = w; j >= 0; j--) {
            const step = parent[j * TILES + dest];
            path[count++] = step;
            dest -= step;
          }
          return;
        }
        next[n++] = dest;
      }
    }
    size = n;
    const swap = front;
    front = next;
    next = swap;
  }

  function step(dt) {
    elapsed += dt;
    player.hop = Math.min(1, player.hop + dt / HOP_TIME);
    const pos = playerPosition(player);
    if (hitAt(lanes[Math.round(pos.row)], pos.col)) return 'hit';
    if (!player.row && player.hop === 1) return 'arrived';
    if (elapsed >= 40) return 'timeout';
    if (head < tail) flood();
    ticks--;
    if (ticks < HORIZON && !count) plan(HORIZON - ticks - 1);
    if (ticks) return;
    ticks = period;
    if (!count) return;
    const delta = path[--count];
    if (!delta) return;
    player.fromRow = player.row;
    player.fromCol = player.col;
    player.face = delta === -COLS ? 0 : delta === 1 ? 1 : delta === COLS ? 2 : 3;
    if (Math.abs(delta) === 1) player.col += delta;
    else player.row += delta / COLS;
    player.hop = 0;
  }

  return { player, step };
}
