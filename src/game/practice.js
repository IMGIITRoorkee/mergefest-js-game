import { CANTEEN, COLS, HOLD_STEP, HOP_TIME, WIN_PAUSE } from './config.js';
import { advanceLanes, blockerAt, guardNear, guardSees, hitAt, SIDES, SPAN } from './level.js';
import { playerPosition } from './game.js';

export function turns({ state, move, step, getUp }) {
  // Resolve knock-down at the turn boundary so the next key can move.
  return function turn(dc, dr) {
    if (state.mode !== 'play') return;
    if ((dc || dr) && move(dc, dr) !== 'moved') return;
    for (let i = 0; i < HOLD_STEP * 60 && state.mode === 'play'; i++) step(1 / 60);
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

// Copy only what moves. No random draws: the shortest new nap or
// waking interval is longer than our single-turn collision forecast.
function copy(lane) {
  return { ...lane, ents: lane.ents?.map(e => ({ ...e })), nap: lane.nap && { ...lane.nap }, guard: lane.guard && { ...lane.guard } };
}

export function inspect({ level, player, safe }, dc, dr) {
  const col = player.col + dc;
  const row = player.row + dr;
  const lane = level.lanes[row];
  const place = !lane || col < 0 || col >= COLS ? 'edge' : blockerAt(lane, col);
  if (place) return [{ id: 'obstruction', place }];

  const words = lane.type === 'road' ? [{ id: 'road' }] : [];
  const guard = guardNear(lane, col);
  if (guard) words.push(guard);
  const target = copy(lane);
  const path = [target];
  if (dr) path.push(copy(level.lanes[player.row]));
  const hop = { fromCol: player.col, fromRow: player.row, col, row, hop: 0 };
  // After landing, look ahead up to one lap for the next vehicle.
  // A dog's next random interval is unknown, so only predict this turn.
  const limit = target.speed && !target.nap ? Math.ceil(SPAN * 60 / target.speed) + frames : frames;
  for (let i = 1; i <= limit; i++) {
    advanceLanes(path, 1 / 60);
    hop.hop = Math.min(1, hop.hop + 1 / 60 / HOP_TIME);
    const pos = playerPosition(hop);
    const at = Math.round(pos.row) === row ? target : path[1];
    const thing = hitAt(at, pos.col);
    safe -= 1 / 60;
    if (i <= frames && safe <= 0 && guardSees(at, pos.col)) {
      words.push({ id: 'torch' });
      return words;
    }
    if (thing && safe <= 0) {
      words.push({ id: i <= frames ? 'danger' : 'incoming', kind: thing.kind || at.kind,
        dir: thing.dir || at.dir, turns: Math.ceil(i / frames) });
      return words;
    }
  }
  words.push({ id: target.nap ? 'safeStep' : 'clear' });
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
  [...SIDES, [0, 0]].forEach(([dc, dr], side) => {
    if (around || side === 0 || (side === 4 && (level.lanes[row].ents || level.lanes[row].guard))) {
      words.push({ id: 'direction', side }, ...inspect(state, dc, dr));
    }
  });
  return words;
}
