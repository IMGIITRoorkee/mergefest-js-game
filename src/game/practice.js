import { CANTEEN, COLS, HOLD_STEP, HOP_TIME, WIN_PAUSE } from './config.js';
import { advanceLanes, blockerAt, hitAt, isPuddle, SIDES, SPAN } from './level.js';
import { playerPosition } from './game.js';

export function turns({ state, move, step, getUp }) {
  // Resolve knock-down at the turn boundary so the next key can move.
  return function turn(dc, dr) {
    if (state.mode !== 'play') return;
    if ((dc || dr) && move(dc, dr) !== 'moved') return;
    // A slide over a puddle takes longer than a turn: wait until it's over, or
    // the next key would only be queued.
    for (let i = 0; (i < frames || state.player.hop < 1) && state.mode === 'play'; i++) step(1 / 60);
    // There are no animation frames between turns. Show the dinner
    // scene with the student seated and stop before day two.
    state.fx = [];
    if (state.meal) {
      state.player.hop = 1;
      state.wait = WIN_PAUSE / 2;
    }
    if (state.hurt && state.lives) {
      state.hurt = state.shake = 0;
      getUp();
      // Include the last frame of the last protected turn despite rounding.
      state.safe += 1e-9;
    } else if (state.safe < 1e-8) state.safe = 0;
  };
}

const frames = HOLD_STEP * 60;

// Copy only what moves, and the plans of traffic that brakes or speeds up: those
// have random numbers of their own, so the forecast is exact. No other draws:
// the shortest new nap or waking interval is longer than our single-turn
// collision forecast.
function copy(lane) {
  const { ents, nap, traffic } = lane;
  return { ...lane, ents: ents?.map(e => ({ ...e })), nap: nap && { ...nap },
    traffic: traffic && { ...traffic, event: traffic.event && { ...traffic.event } } };
}

export function inspect({ level, player, safe }, dc, dr) {
  const col = player.col + dc;
  const row = player.row + dr;
  const { lanes } = level;
  const lane = lanes[row];
  const inTheWay = (c, r) => !lanes[r] || c < 0 || c >= COLS ? 'edge' : blockerAt(lanes[r], c);
  const place = inTheWay(col, row);
  if (place) return [{ id: 'obstruction', place }];

  const words = lane.type === 'road' ? [{ id: 'road' }] : [];
  // A puddle carries the student one tile on, in the same turn.
  const slides = (dc || dr) && isPuddle(lane, col) && !inTheWay(col + dc, row + dr);
  if (slides) words.push({ id: 'puddle' });
  const end = slides ? row + dr : row;
  const near = new Map([player.row, row, end].map(r => [r, copy(lanes[r])]));
  const path = [...near.values()];
  const target = near.get(end);
  const turn = slides ? Math.max(frames, 2 * Math.ceil(HOP_TIME * 60)) : frames;
  let hop = { fromCol: player.col, fromRow: player.row, col, row, hop: 0 };
  // After landing, look ahead up to one lap for the next vehicle.
  // A dog's next random interval is unknown, so only predict this turn.
  // Traffic that stops for a pickup can take longer than a lap.
  const lap = Math.ceil(SPAN * 60 / target.speed) * (target.traffic ? 2 : 1);
  const limit = target.speed && !target.nap ? lap + turn : turn;
  for (let i = 1; i <= limit; i++) {
    advanceLanes(path, 1 / 60);
    hop.hop = Math.min(1, hop.hop + 1 / 60 / HOP_TIME);
    const pos = playerPosition(hop);
    const at = near.get(Math.round(pos.row));
    const thing = hitAt(at, pos.col);
    safe -= 1 / 60;
    if (thing && safe <= 0) {
      words.push({ id: i <= turn ? 'danger' : 'incoming', kind: thing.kind || at.kind,
        dir: thing.dir || at.dir, turns: Math.ceil(i / frames) });
      return words;
    }
    if (slides && !hop.slide && hop.hop === 1) {
      hop = { fromCol: col, fromRow: row, col: col + dc, row: end, hop: 0, slide: true };
    }
  }
  words.push({ id: target.nap ? 'safeStep' : 'clear' });
  return words;
}

// What tonight's event has put on the way to the mess: the next row with
// puddles, or the crowd.
function ahead({ lanes }, row) {
  const next = (test) => lanes.findLastIndex((lane, r) => r < row && test(lane));
  const wet = next(lane => lane.puddles?.length);
  const crowd = next(lane => lane.kind === 'crowd');
  const words = [];
  if (wet >= 0) {
    const cols = lanes[wet].puddles.map(c => c + 1).sort((a, b) => a - b).join(', ');
    words.push({ id: 'puddlesAhead', rows: row - wet, cols });
  }
  if (crowd >= 0) words.push({ id: 'crowdAhead', rows: row - crowd });
  return words;
}

export function describe(state, around = false) {
  const { player: { col, row }, lives, safe, level, clock } = state;
  const words = [{ id: around ? 'position' : 'location', place: level.lanes[row].area, col: col + 1, row }];
  if (around) {
    const shuts = level.closesAt + (level.closed ? CANTEEN.opensFor : 0); // the mess, then the canteen
    words.push({ id: 'remaining', lives, seconds: Math.max(0, Math.round((shuts - clock) * 10) / 10) });
  }
  if (level.closed) words.push({ id: 'late' });
  if (safe > 0) words.push({ id: 'protection', turns: Math.round(safe / HOLD_STEP) });
  if (around) words.push(...ahead(level, row));
  [...SIDES, [0, 0]].forEach(([dc, dr], side) => {
    if (around || side === 0 || (side === 4 && level.lanes[row].ents)) {
      words.push({ id: 'direction', side }, ...inspect(state, dc, dr));
    }
  });
  return words;
}
