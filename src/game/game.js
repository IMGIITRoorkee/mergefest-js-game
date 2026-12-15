import { COLS, ROWS, START, LIVES, HOP_TIME, SAFE_TIME, WIN_PAUSE, HURT_TIME, RUSH_GAP, SNACKS, DINNER, SOON } from './config.js';
import { generateDay, advanceLanes, hitAt, isBlocked } from './level.js';
import { createRng } from '../engine/rng.js';
import { HIT, CLOSED } from '../data/messages.js';
import { CANTEEN } from '../data/menus.js';
import { placeName } from '../data/places.js';

// The rules of the game, with no drawing and no DOM, so they can be tested.
// Modes: ready (traffic runs, waiting for the first move), play, won (eating),
// over (out of lives).
//
// `state.clock` is a stopwatch from the first step of the day. The mess
// shuts when it reaches level.closesAt; after that the student can still
// reach the bhawan, but eats at the canteen for fewer points.
//
// `state.fx` lists short-lived effects for the renderer (dust, floating
// text, sparkles); the rules only add them and age them.
const FX_LIFE = { dust: 0.35, text: 1, sparkle: 0.6, bonk: 0.5 };
export function createGame({ seed = 1, best = 0, onEvent = () => {} } = {}) {
  const rng = createRng(seed ^ 0x5bd1e995);
  const state = {
    mode: 'ready',
    paused: false,
    day: 1,
    lives: LIVES,
    score: 0,
    best,
    level: generateDay(1, seed),
    player: newPlayer(),
    clock: 0,
    safe: 0,
    wait: 0,
    furthest: START.row,
    queued: null,
    meal: null,
    hurt: 0,
    hurtAt: null,
    shake: 0,
    rush: { streak: 0, mult: 1, at: -9 },
    banner: null,
    fx: [],
  };
  const emit = (type, data) => onEvent(type, data);

  function start() {
    if (state.mode !== 'ready') return;
    state.mode = 'play';
    emit('start');
    emitDay();
  }

  function restart() {
    Object.assign(state, {
      mode: 'play',
      paused: false,
      day: 1,
      lives: LIVES,
      score: 0,
      level: generateDay(1, rng.int(1, 2147483646)),
      player: newPlayer(),
      clock: 0,
      safe: 0,
      wait: 0,
      furthest: START.row,
      queued: null,
      meal: null,
      hurt: 0,
      hurtAt: null,
      shake: 0,
      rush: { streak: 0, mult: 1, at: -9 },
      fx: [],
    });
    showBanner();
    emit('start');
    emitDay();
  }

  function pause() {
    if (state.mode !== 'play' || state.paused) return;
    state.paused = true;
    state.queued = null;
    emit('pause');
  }

  function resume() {
    if (!state.paused) return;
    state.paused = false;
    emit('resume');
  }

  function move(dc, dr) {
    if (state.paused) return;
    if (state.mode === 'ready') start();
    if (state.mode !== 'play' || state.hurt > 0) return;

    const p = state.player;
    if (p.hop < 1) {
      state.queued = [dc, dr]; // remember one move made mid-hop
      return;
    }
    p.face = dr < 0 ? 0 : dc > 0 ? 1 : dr > 0 ? 2 : 3;
    const col = p.col + dc;
    const row = p.row + dr;
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return;
    if (isBlocked(state.level.lanes[row], col)) return;

    const from = state.level.lanes[p.row].area;
    const { area } = state.level.lanes[row];
    Object.assign(p, { fromCol: p.col, fromRow: p.row, col, row, hop: 0 });
    if (row < state.furthest) gain(state.furthest - row, col, row);
    eatSnack(state.level.lanes[row], col, row);
    if (row === 0) arrive();
    else if (area && area !== from) emit('area', area);
  }

  function addFx(type, x, y, extra) {
    state.fx.push({ type, x, y, age: 0, life: FX_LIFE[type], ...extra });
  }

  // Points for new ground. Quick steps forward, one after another, build a
  // rush: x2 after four, x3 after eight.
  function gain(rows, col, row) {
    const rush = state.rush;
    rush.streak = state.clock - rush.at < RUSH_GAP ? rush.streak + 1 : 1;
    rush.at = state.clock;
    const mult = rush.streak >= 8 ? 3 : rush.streak >= 4 ? 2 : 1;
    if (mult > rush.mult) addFx('text', col + 0.5, row - 0.2, { text: `Rush x${mult}!`, big: true });
    rush.mult = mult;
    const points = 10 * rows * mult;
    state.score += points;
    state.furthest = row;
    if (mult > 1) addFx('text', col + 0.5, row + 0.1, { text: `+${points}` });
  }

  function eatSnack(lane, col, row) {
    if (!lane.snacks) return;
    const i = lane.snacks.findIndex((s) => s.col === col);
    if (i < 0) return;
    const { kind } = lane.snacks[i];
    lane.snacks.splice(i, 1);
    let text;
    const got = { kind }; // what it gave: points, seconds or lives
    if (kind === 'samosa') {
      got.points = SNACKS.samosa.points;
      state.score += SNACKS.samosa.points;
      text = `Samosa! +${SNACKS.samosa.points}`;
    } else if (kind === 'chai') {
      if (!state.level.closed) {
        state.level.closesAt += SNACKS.chai.seconds;
        state.level.chai = (state.level.chai || 0) + SNACKS.chai.seconds;
        got.seconds = SNACKS.chai.seconds;
        if (state.level.closesAt - state.clock > SOON) state.level.soon = false;
      }
      text = state.level.closed ? 'Chai!' : 'Chai! More time';
    } else if (state.lives < LIVES) {
      state.lives += 1;
      got.lives = state.lives;
      text = '+1 life';
    } else {
      got.points = SNACKS.life.points;
      state.score += SNACKS.life.points;
      text = `+${SNACKS.life.points}`;
    }
    addFx('sparkle', col + 0.5, row + 0.5, { kind });
    addFx('text', col + 0.5, row - 0.1, { text, big: true });
    emit('snack', got);
  }

  function showBanner() {
    state.banner = { text: `Day ${state.day}: ${state.level.bhawan} mess`, age: 0 };
  }

  function emitDay(sooner = false) {
    const { bhawan, closesAt } = state.level;
    emit('day', { day: state.day, bhawan, closesAt, sooner });
  }

  function arrive() {
    const { level } = state;
    const late = level.closed;
    const bonus = late ? DINNER.canteen : DINNER.mess + Math.round((level.closesAt - state.clock) * DINNER.perSecond);
    state.score += bonus;
    state.mode = 'won';
    state.wait = WIN_PAUSE;
    state.meal = {
      place: late ? 'canteen' : 'mess',
      menu: late ? rng.pick(CANTEEN) : level.menu,
      bhawan: level.bhawan,
      bonus,
      time: state.clock,
    };
    emit('arrive', state.meal);
  }

  function closeMess() {
    state.level.closed = true;
    emit('toast', rng.pick(CLOSED));
    emit('closed');
  }

  function nextDay() {
    const before = state.level.closesAt - (state.level.chai || 0);
    state.day += 1;
    state.level = generateDay(state.day, state.level.seed);
    const sooner = state.level.closesAt < before;
    if (sooner) emit('toast', `From today the mess shuts after ${state.level.closesAt} seconds.`);
    state.player = newPlayer();
    state.clock = 0;
    state.safe = 0;
    state.furthest = START.row;
    state.queued = null;
    state.meal = null;
    state.fx = [];
    state.rush = { streak: 0, mult: 1, at: -9 };
    state.mode = 'play';
    showBanner();
    emitDay(sooner);
  }

  function hit(lane, thing) {
    const kind = thing.kind || lane.kind;
    const asleep = kind === 'dog' && lane.nap && lane.nap.sleeping;
    const text = rng.pick(HIT[asleep ? 'dogAsleep' : kind] || ['Ouch.']);
    const p = state.player;
    state.lives -= 1;
    state.queued = null;
    state.hurt = HURT_TIME;
    state.hurtAt = { col: p.col, row: p.row, face: p.face };
    state.shake = 0.35;
    state.rush = { streak: 0, mult: 1, at: -9 };
    addFx('bonk', p.col + 0.5, p.row + 0.5);
    if (state.lives <= 0) return end('Out of lives', text);
    emit('hit');
    emit('toast', `${text} Back to ${placeName(state.level.start)}.`);
  }

  // After a hit the student lies flat for a moment, then goes back to the start.
  function getUp() {
    state.hurtAt = null;
    state.player = newPlayer();
    state.safe = SAFE_TIME;
  }

  function end(title, text) {
    state.mode = 'over';
    state.queued = null;
    state.best = Math.max(state.best, state.score);
    emit('over', {
      title,
      text: `${text} You reached day ${state.day} with ${state.score} points.`,
      best: state.best,
    });
  }

  function step(dt) {
    if (state.paused) return;
    advanceLanes(state.level.lanes, dt, rng);
    for (const f of state.fx) f.age += dt;
    state.fx = state.fx.filter((f) => f.age < f.life);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.banner) {
      state.banner.age += dt;
      if (state.banner.age > 2.4) state.banner = null;
    }

    const p = state.player;
    if (p.hop < 1) {
      p.hop = Math.min(1, p.hop + dt / HOP_TIME);
      if (p.hop === 1) addFx('dust', p.col + 0.5, p.row + 0.75);
      if (p.hop === 1 && state.queued) {
        const [dc, dr] = state.queued;
        state.queued = null;
        move(dc, dr);
      }
    }

    if (state.mode === 'won') {
      state.wait -= dt;
      if (state.wait <= 0) nextDay();
      return;
    }
    if (state.mode !== 'play') return;
    state.clock += dt; // a knock-down costs time too
    const left = state.level.closesAt - state.clock;
    if (!state.level.closed && left <= 0) closeMess();
    else if (!state.level.closed && !state.level.soon && left <= SOON) {
      state.level.soon = true;
      emit('soon', SOON);
    }
    if (state.hurt > 0) {
      state.hurt -= dt;
      if (state.hurt <= 0) getUp();
      return;
    }
    if (state.safe > 0) state.safe -= dt;
    if (state.safe <= 0) {
      const lane = state.level.lanes[p.row];
      const thing = hitAt(lane, p.col);
      if (thing) hit(lane, thing);
    }
  }

  return { state, start, restart, pause, resume, move, step };
}

function newPlayer() {
  return { col: START.col, row: START.row, fromCol: START.col, fromRow: START.row, hop: 1, face: 0 };
}

// The stopwatch: "0:07", "1:02".
export function timeText(seconds) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
