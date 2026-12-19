import { COLS, ROWS, START, LIVES, HOP_TIME, HOLD_STEP, COUNTDOWN, SAFE_TIME, WIN_PAUSE, HURT_TIME, RUSH_GAP, BUMP_GAP, SNACKS, DINNER, SOON, STORM } from './config.js';
import { generateDay, advanceLanes, hitAt, blockerAt, isPuddle, approachingTraffic } from './level.js';
import { createRng } from '../engine/rng.js';
import { HIT, CLOSED, BUMP } from '../data/messages.js';
import { CANTEEN } from '../data/menus.js';
import { placeName } from '../data/places.js';
import { nightSays } from '../data/nights.js';

// The rules of the game, with no drawing and no DOM, so they can be tested.
// Modes: ready (every day and restart, traffic runs while waiting for the first
// move), play, won (eating), over (out of lives).
//
// A paused run doesn't carry on at once: `state.countdown` counts down from
// COUNTDOWN first, with the traffic and the clock standing still and moves
// ignored. Pausing during the countdown stops it, and the next one starts
// from the top again.
//
// `state.clock` is a stopwatch from the first step of each day, including after
// a restart. Traffic keeps moving while it waits in ready. The mess shuts when
// it reaches level.closesAt; after that the student can still reach the
// bhawan, but eats at the canteen for fewer points.
//
// `state.fx` lists short-lived effects for the renderer (dust, floating
// text, sparkles); the rules only add them and age them.
const FX_LIFE = { dust: 0.35, text: 1, sparkle: 0.6, bonk: 0.5, splash: 0.4, traffic: 0.45 };
export function createGame({ seed = 1, day = 1, best = 0, onEvent = () => {} } = {}) {
  const rng = createRng(seed ^ 0x5bd1e995);
  const state = {
    mode: 'ready',
    paused: false,
    countdown: 0,
    day,
    lives: LIVES,
    score: 0,
    best,
    level: generateDay(day, seed),
    player: newPlayer(),
    clock: 0,
    safe: 0,
    wait: 0,
    furthest: START.row,
    queued: null,
    held: null,
    holdT: 0,
    holdLock: false,
    blocked: null,
    meal: null,
    hurt: 0,
    hurtAt: null,
    shake: 0,
    bumpWait: 0,
    rush: { streak: 0, mult: 1, at: -9 },
    banner: null,
    fx: [],
  };
  const emit = (type, data) => onEvent(type, data);
  let lastTick = Math.ceil(state.level.closesAt);
  let announced = false; // has a `day` event gone out yet?

  function start() {
    if (state.mode !== 'ready') return;
    state.mode = 'play';
    emit('start');
    // Only the very first day of a page load still needs announcing here.
    // Later days and restarts announce themselves when they begin.
    if (!announced) emitDay();
  }

  function restart() {
    Object.assign(state, {
      mode: 'ready',
      paused: false,
      countdown: 0,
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
      bumpWait: 0,
      rush: { streak: 0, mult: 1, at: -9 },
      fx: [],
    });
    stopHold();
    lastTick = Math.ceil(state.level.closesAt);
    showBanner();
    emit('restart');
    emitDay();
  }

  function pause() {
    // Waiting to start a day cannot be paused.
    if (state.mode !== 'play' || state.paused) return;
    state.paused = true;
    state.countdown = 0;
    state.queued = null;
    stopHold();
    emit('pause');
  }

  // Starts the countdown; the run carries on when it reaches 0.
  function resume() {
    if (!state.paused) return;
    state.paused = false;
    state.countdown = COUNTDOWN;
    emit('countdown', COUNTDOWN);
  }

  // Would a step this way actually move the student? Off the board or into a
  // tree or landmark it wouldn't, and that must not start the day's clock.
  function canStep(dc, dr) {
    const col = state.player.col + dc;
    const row = state.player.row + dr;
    return col >= 0 && col < COLS && row >= 0 && row < ROWS && !blockerAt(state.level.lanes[row], col);
  }

  function countDown(dt) {
    const shown = Math.ceil(state.countdown);
    state.countdown -= dt;
    if (state.countdown < 1e-9) state.countdown = 0; // no extra step for rounding errors
    const now = Math.ceil(state.countdown);
    if (now === shown) return;
    if (now > 0) emit('countdown', now);
    else emit('resume');
  }

  // Says what came of the move: 'moved', 'blocked' (a tree, a landmark or the
  // edge of the board), 'queued' (made mid-hop, so it waits) or 'rejected'
  // (paused, hurt, or the day is over).
  function move(dc, dr) {
    if (state.paused || state.countdown > 0) return 'rejected';
    if (state.mode === 'ready') {
      // Waiting to start: only a real step starts the day. A press against the
      // edge or a tree is still bumped (or ignored), but the clock stays put.
      if (!canStep(dc, dr)) return walk(dc, dr);
      start();
    }
    if (state.mode !== 'play' || state.hurt > 0) return 'rejected';

    if (state.player.hop < 1) {
      state.queued = [dc, dr]; // remember one move made mid-hop
      return 'queued';
    }
    return walk(dc, dr);
  }


  function walk(dc, dr) {
    state.player.face = dr < 0 ? 0 : dc > 0 ? 1 : dr > 0 ? 2 : 3;
    const result = go(dc, dr, false);
    state.blocked = result === 'blocked' ? [dc, dr] : null;
    return result;
  }

  // The direction a key or finger is being held in, or `hold(null)` once it
  // is let go. The press itself is a `move`; this only keeps the student
  // walking, one step every HOLD_STEP seconds of game time. The clock starts
  // at the press, and carries on if the same direction is reported again.
  //
  // A hit, a win, a pause, a restart or a new day stops the walking, and the
  // hold stays locked until `hold(null)` says every key is up. So neither
  // resuming nor pressing another key brings the walking back. A press that
  // the game can't act on (paused, counting down, hurt, day over) starts
  // nothing either.
  function hold(dc, dr) {
    if (dc === null || dc === undefined) {
      Object.assign(state, { held: null, holdT: 0, holdLock: false, blocked: null });
      return;
    }
    if (state.holdLock || state.paused || state.countdown > 0 || state.mode !== 'play' || state.hurt > 0) return;
    const [hc, hr] = state.held || [];
    if (hc === dc && hr === dr) return;
    state.held = [dc, dr];
    state.holdT = 0;
  }

  // Walking stops. If something is still held, it stays locked out until it
  // is let go; if nothing is, the next press works at once.
  function stopHold() {
    if (state.held) state.holdLock = true;
    Object.assign(state, { held: null, holdT: 0, blocked: null });
  }

  // True when the held direction ran into a tree, a landmark or the edge:
  // no more tries until it changes or the key is pressed again.
  function stalled() {
    const [hc, hr] = state.held;
    return Boolean(state.blocked) && state.blocked[0] === hc && state.blocked[1] === hr;
  }

  // Called once per step, after the hop. A step that falls due while the
  // student is still hopping waits for the hop to end. It is never queued,
  // so holding can't pile up moves.
  function repeatHold(dt) {
    if (!state.held || state.mode !== 'play' || state.hurt > 0 || stalled()) return;
    state.holdT += dt;
    if (state.holdT + 1e-9 < HOLD_STEP || state.player.hop < 1) return;
    // The step is paid for; any time it was late is kept, but never enough
    // to be due again before the new hop could end.
    state.holdT = Math.min(state.holdT - HOLD_STEP, HOLD_STEP - HOP_TIME);
    walk(state.held[0], state.held[1]);
  }

  // One tile in some direction, if nothing is in the way.
  function go(dc, dr, slide) {
    const p = state.player;
    const col = p.col + dc;
    const row = p.row + dr;
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return 'blocked'; // off the edge of the board, the program just ignores the step
    const blocker = blockerAt(state.level.lanes[row], col);
    if (blocker) {
      bump(blocker);
      return 'blocked';
    }

    const from = state.level.lanes[p.row].area;
    const { area } = state.level.lanes[row];
    Object.assign(p, { fromCol: p.col, fromRow: p.row, col, row, hop: 0, slide });
    if (!slide) emit('hop'); // one per step taken; feet stay down in a slide
    if (row < state.furthest) gain(state.furthest - row, col, row);
    eatSnack(state.level.lanes[row], col, row);
    if (row === 0) arrive();
    else if (area && area !== from) emit('area', area);
    return 'moved';
  }

  // A step that ends on a puddle carries on one more tile the same way. It's a
  // move like any other: it scores, picks up snacks, and can end in a hit or
  // against a tree, where the student stops on the puddle.
  function slip() {
    const p = state.player;
    if (p.slide || !isPuddle(state.level.lanes[p.row], p.col)) return;
    addFx('splash', p.col + 0.5, p.row + 0.5);
    const [dc, dr] = [p.col - p.fromCol, p.row - p.fromRow];
    if (go(dc, dr, true) === 'blocked') state.blocked = [dc, dr];
  }

  // The code sends a bump event every time the student walks into a tree or a
  // landmark, but shows a toast only once per BUMP_GAP seconds, so holding a
  // key against a wall doesn't spam the screen.
  function bump(what) {
    emit('bump', what);
    if (state.bumpWait > 0) return;
    state.bumpWait = BUMP_GAP;
    emit('toast', rng.pick(BUMP[what] || BUMP.tree));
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
    if (mult > rush.mult) {
      addFx('text', col + 0.5, row - 0.2, { text: `Rush x${mult}!`, big: true });
      emit('rush', mult);
    }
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
    const day = `Day ${state.day}: ${state.level.bhawan} mess`;
    const says = nightSays(state.level.night);
    state.banner = { text: says ? `${day}. ${says}` : day, age: 0, long: Boolean(says) };
  }

  function emitDay(sooner = false) {
    announced = true;
    const { bhawan, closesAt, night } = state.level;
    const news = { day: state.day, bhawan, closesAt, sooner };
    if (night) news.says = nightSays(night);
    emit('day', news);
  }

  function arrive() {
    const { level } = state;
    const late = level.closed;
    const bonus = late ? DINNER.canteen : DINNER.mess + Math.round((level.closesAt - state.clock) * DINNER.perSecond);
    state.score += bonus;
    state.mode = 'won';
    stopHold();
    state.wait = WIN_PAUSE;
    state.meal = {
      place: late ? 'canteen' : 'mess',
      menu: late ? rng.pick(CANTEEN).name : level.menu,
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
    // One toast for all the news: a second one would replace the first.
    const news = [nightSays(state.level.night), state.level.storm?.joke];
    if (sooner) news.push(`From today the mess shuts after ${state.level.closesAt} seconds.`);
    const text = news.filter(Boolean).join(' ');
    if (text) emit('toast', text);
    state.player = newPlayer();
    state.clock = 0;
    state.safe = 0;
    state.furthest = START.row;
    state.queued = null;
    stopHold();
    state.meal = null;
    state.fx = [];
    state.rush = { streak: 0, mult: 1, at: -9 };
    state.mode = 'ready';
    lastTick = Math.ceil(state.level.closesAt);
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
    stopHold();
    state.hurt = HURT_TIME;
    state.hurtAt = { col: p.col, row: p.row, face: p.face };
    state.shake = 0.35;
    state.rush = { streak: 0, mult: 1, at: -9 };
    addFx('bonk', p.col + 0.5, p.row + 0.5);
    emit('hit', kind);
    if (state.lives <= 0) return end('Out of lives', text);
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
    const newBest = state.score > state.best; // a tie is not a new best
    state.best = Math.max(state.best, state.score);
    emit('over', {
      title,
      text: `${text} You reached day ${state.day} with ${state.score} points.`,
      best: state.best,
      newBest,
    });
  }

  // Runs on game time, so a pause holds the lightning and the thunder too.
  function stepStorm(storm, dt) {
    const before = storm.age;
    storm.age += dt;
    if (before < STORM.thunder && storm.age >= STORM.thunder) emit('thunder');
    if (storm.age >= storm.gaps[0]) {
      storm.age = 0;
      storm.gaps.push(storm.gaps.shift());
    }
  }

  function step(dt) {
    if (state.paused) return;
    if (state.countdown > 0) return countDown(dt);
    advanceLanes(state.level.lanes, dt, rng, (_lane, row) => {
      if (Math.abs(row - state.player.row) <= 4) emit('wake');
    });
    if (state.level.storm) stepStorm(state.level.storm, dt);
    for (const f of state.fx) f.age += dt;
    state.fx = state.fx.filter((f) => f.age < f.life);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.bumpWait > 0) state.bumpWait = Math.max(0, state.bumpWait - dt);
    if (state.banner) {
      state.banner.age += dt;
      if (state.banner.age > 2.4) state.banner = null;
    }

    const p = state.player;
    if (p.hop < 1) {
      p.hop = Math.min(1, p.hop + dt / HOP_TIME);
      if (p.hop === 1) {
        addFx('dust', p.col + 0.5, p.row + 0.75);
        slip();
      }
      if (p.hop === 1 && state.queued) {
        const [dc, dr] = state.queued;
        state.queued = null;
        move(dc, dr);
      }
    }
    repeatHold(dt);

    if (state.mode === 'won') {
      state.wait -= dt;
      if (state.wait <= 0) nextDay();
      return;
    }
    if (state.mode !== 'play') return;
    state.clock += dt; // a knock-down costs time too
    // A rush ends as soon as its time runs out, not on the next step forward.
    const rush = state.rush;
    if (rush.streak && state.clock - rush.at >= RUSH_GAP) state.rush = { streak: 0, mult: 1, at: rush.at };
    if (!state.level.closed && state.clock >= state.level.closesAt) closeMess();
    if (!state.level.closed) {
      const left = Math.ceil(state.level.closesAt - state.clock);
      if (!state.level.soon && left <= SOON) {
        state.level.soon = true;
        emit('soon', SOON);
      }
      if (left <= SOON && left > 0 && left < lastTick) {
        lastTick = left;
        emit('tick', left);
      } else if (left > lastTick) {
        lastTick = left; // e.g. chai extended the countdown
      }
    }
    if (state.hurt > 0) {
      state.hurt -= dt;
      if (state.hurt <= 0) getUp();
      return;
    }
    if (state.safe > 0) state.safe -= dt;
    // Switch lanes halfway across the drawn hop. Sideways hits use the exact column.
    const pos = playerPosition(p);
    const row = Math.round(pos.row);
    const lane = state.level.lanes[row];
    const thing = state.safe <= 0 && hitAt(lane, pos.col);
    if (thing) {
      Object.assign(p, { col: pos.col, row, hop: 1 });
      hit(lane, thing);
      return;
    }
    const traffic = approachingTraffic(state.level.lanes, row, pos.col);
    if (traffic) {
      const { vehicle, pass, kind, dir, seconds } = traffic;
      vehicle.warned = pass;
      addFx('traffic', pos.col + 0.5, traffic.row + 0.5, { dir, life: Math.min(seconds, FX_LIFE.traffic) });
      emit('traffic', { kind, dir, row: traffic.row, seconds });
    }
  }

  return { state, start, restart, pause, resume, move, hold, step };
}

function newPlayer() {
  return { col: START.col, row: START.row, fromCol: START.col, fromRow: START.row, hop: 1, slide: false, face: 0 };
}

// Where the student is between two tiles. With `snap`, for reduced motion, a
// slide is drawn as one jump, halfway: that's when the rules change lanes too.
export function playerPosition(p, snap = false) {
  let t = 1 - (1 - p.hop) ** 2;
  if (snap && p.slide) t = Math.round(t);
  return {
    col: p.fromCol + (p.col - p.fromCol) * t,
    row: p.fromRow + (p.row - p.fromRow) * t,
  };
}

// What the board shows about a rush: the multiplier, the steps taken towards
// the next one (out of 4) and the share of RUSH_GAP left before it ends.
// Nothing for a single step, which is every ordinary walk.
export function rushMeter(rush, clock) {
  if (rush.streak < 2) return null;
  const left = Math.max(0, 1 - (clock - rush.at) / RUSH_GAP);
  const steps = rush.mult === 3 ? 4 : rush.streak - (rush.mult === 2 ? 4 : 0);
  return { mult: rush.mult, steps, max: rush.mult === 3, left };
}

// The stopwatch: "0:07", "1:02".
export function timeText(seconds) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
