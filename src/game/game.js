import { CHECKPOINT } from '../data/route.js';
import { COLS, ROWS, START, LIVES, HOP_TIME, HOLD_STEP, COUNTDOWN, SAFE_TIME, WIN_PAUSE, HURT_TIME, RUSH_GAP, BUMP_GAP, CYCLE_TIME, SNACKS, DINNER, CANTEEN, SOON, STORM, MORNING_EVERY } from './config.js';
import { generateDay, morningSeed, advanceLanes, hitAt, blockerAt, isPuddle, approachingTraffic, dropCard } from './level.js';
import { createRng } from '../engine/rng.js';
import { CANTEEN as CANTEEN_MENU } from '../data/menus.js';

// The rules of the game, with no drawing and no DOM, so they can be tested.
// No words either: whatever the player should read is sent as a message, a name
// with its values, and src/i18n/ has the words. A toast is a list of messages.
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
// bhawan, but eats at the canteen, which costs points. When the canteen shuts
// too, the student goes to bed hungry: a life is gone and the next day starts.
//
// After the dinner of every MORNING_EVERY-th day, `state.level.morning` is true
// for one extra run, to breakfast. `state.day` only goes up after it.
//
// `state.fx` lists short-lived effects for the renderer (dust, floating
// text, sparkles); the rules only add them and age them.
const FX_LIFE = { dust: 0.35, text: 1, sparkle: 0.6, bonk: 0.5, splash: 0.4, traffic: 0.45 };
export function createGame({ seed = 1, day = 1, best = 0, calendar = null, onEvent: emit = () => {} } = {}) {
  let dinnerRng = createRng(seed ^ 0x5bd1e995);
  let rng = dinnerRng; // a morning swaps in its own, and leaves this one as it was
  const state = {
    ...newRun(day, seed, calendar),
    best,
    held: null,
    holdT: 0,
    holdLock: false,
    blocked: null,
    banner: null,
  };
  let lastTick = Math.ceil(state.level.closesAt);
  let announced = false; // has a `day` event gone out yet?

  function start() {
    if (state.mode !== 'ready') return;
    state.mode = 'play';
    emit('start');
    // Only the very first day of a page load still needs its banner and
    // announcing here. Later days and restarts show and announce themselves
    // when they begin.
    if (!announced) {
      showBanner();
      emitDay();
    }
  }

  function restart(dailySeed, nextCalendar = calendar) {
    // Replay the moving hazards from the same random stream too.
    if (dailySeed !== undefined) dinnerRng = createRng(dailySeed ^ 0x5bd1e995);
    rng = dinnerRng;
    calendar = nextCalendar;
    Object.assign(state, newRun(1, dailySeed ?? rng.int(1, 2147483646), calendar));
    stopHold(state);
    lastTick = Math.ceil(state.level.closesAt);
    showBanner();
    emit('restart');
    emitDay();
  }

  function pause(keep) {
    // Waiting to start a day cannot be paused.
    if (state.mode !== 'play' || state.paused) return;
    state.paused = true;
    state.countdown = 0;
    if (keep !== true) {
      state.queued = null;
      stopHold(state);
    }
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
  function canStep(student, dc, dr) {
    const col = student.player.col + dc;
    const row = student.player.row + dr;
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
  function move(student, dc, dr) {
    if (state.paused || state.countdown > 0) return 'rejected';
    if (state.mode === 'ready') {
      // Waiting to start: only a real step starts the day. A press against the
      // edge or a tree is still bumped (or ignored), but the clock stays put.
      if (!canStep(student, dc, dr)) return walk(student, dc, dr);
      start();
    }
    if (state.mode !== 'play' || student.hurt > 0) return 'rejected';

    if (student.player.hop < 1) {
      student.queued = [dc, dr]; // remember one move made mid-hop
      return 'queued';
    }
    return walk(student, dc, dr);
  }


  function walk(student, dc, dr) {
    student.player.face = dr < 0 ? 0 : dc > 0 ? 1 : dr > 0 ? 2 : 3;
    const result = go(student, dc, dr, false);
    student.blocked = result === 'blocked' ? [dc, dr] : null;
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
  function hold(student, dc, dr) {
    if (dc === false) return stopHold(student);
    if (dc === null || dc === undefined) {
      Object.assign(student, { held: null, holdT: 0, holdLock: false, blocked: null });
      return;
    }
    if (student.holdLock || state.paused || state.countdown > 0 || state.mode !== 'play' || student.hurt > 0) return;
    const [hc, hr] = student.held || [];
    if (hc === dc && hr === dr) return;
    student.held = [dc, dr];
    student.holdT = 0;
  }

  // Walking stops. If something is still held, it stays locked out until it
  // is let go; if nothing is, the next press works at once.
  function stopHold(student) {
    if (student.held) student.holdLock = true;
    Object.assign(student, { held: null, holdT: 0, blocked: null });
  }

  // True when the held direction ran into a tree, a landmark or the edge:
  // no more tries until it changes or the key is pressed again.
  function stalled(student) {
    const [hc, hr] = student.held;
    return Boolean(student.blocked) && student.blocked[0] === hc && student.blocked[1] === hr;
  }

  // Called once per step, after the hop. A step that falls due while the
  // student is still hopping waits for the hop to end. It is never queued,
  // so holding can't pile up moves.
  // On a cycle both the hold and the hop run on a clock that's twice as fast,
  // so `dt` is game time plus the part of it that was ridden.
  function repeatHold(student, dt) {
    if (!student.held || state.mode !== 'play' || student.hurt > 0 || stalled(student)) return;
    student.holdT += dt;
    if (student.holdT + 1e-9 < HOLD_STEP || student.player.hop < 1) return;
    // The step is paid for; any time it was late is kept, but never enough
    // to be due again before the new hop could end.
    student.holdT = Math.min(student.holdT - HOLD_STEP, HOLD_STEP - HOP_TIME);
    walk(student, student.held[0], student.held[1]);
  }

  // One tile in some direction, if nothing is in the way.
  function go(student, dc, dr, slide) {
    const p = student.player;
    const col = p.col + dc;
    const row = p.row + dr;
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return 'blocked'; // off the edge of the board, the program just ignores the step
    const blocker = blockerAt(state.level.lanes[row], col);
    if (blocker) {
      bump(student, blocker);
      return 'blocked';
    }

    const from = state.level.lanes[p.row].area;
    const { area } = state.level.lanes[row];
    Object.assign(p, { fromCol: p.col, fromRow: p.row, col, row, hop: 0, slide });
    if (!slide) emit('hop'); // one per step taken; feet stay down in a slide
    if (student.card && student.card.col === col && student.card.row === row) {
      student.card = null;
      addFx('text', col + 0.5, row - 0.1, { says: { id: 'cardFound' }, big: true });
      emit('card', null);
    }
    if (row === 0) arrive(student);
    else if (area && area !== from) emit('area', area);
    return 'moved';
  }

  // A step that ends on a puddle carries on one more tile the same way. It's a
  // move like any other: it scores, picks up snacks, and can end in a hit or
  // against a tree, where the student stops on the puddle.
  function slip(student) {
    const p = student.player;
    if (p.slide || !isPuddle(state.level.lanes[p.row], p.col)) return;
    addFx('splash', p.col + 0.5, p.row + 0.5);
    const [dc, dr] = [p.col - p.fromCol, p.row - p.fromRow];
    if (go(student, dc, dr, true) === 'blocked') student.blocked = [dc, dr];
  }

  // The code sends a bump event every time the student walks into a tree or a
  // landmark, but shows a toast only once per BUMP_GAP seconds, so holding a
  // key against a wall doesn't spam the screen.
  function bump(student, what) {
    emit('bump', what);
    if (student.bumpWait > 0) return;
    student.bumpWait = BUMP_GAP;
    emit('toast', [{ id: `bump.${what}`, roll: rng.next() }]);
  }

  function addFx(type, x, y, extra) {
    state.fx.push({ type, x, y, age: 0, life: FX_LIFE[type], ...extra });
  }

  // Points for new ground. Quick steps forward, one after another, build a
  // rush: x2 after four, x3 after eight.
  function gain(student, col, row) {
    if (row >= student.furthest) return;
    const rush = student.rush;
    rush.streak = state.clock - rush.at < RUSH_GAP ? rush.streak + 1 : 1;
    // A future `at` is the end of an active coffee protection window.
    rush.at = Math.max(rush.at, state.clock);
    const mult = rush.streak >= 8 ? 3 : rush.streak >= 4 ? 2 : 1;
    if (mult > rush.mult) {
      addFx('text', col + 0.5, row - 0.2, { says: { id: 'rush', mult }, big: true });
      emit('rush', mult);
    }
    rush.mult = mult;
    const points = 10 * (student.furthest - row) * mult;
    student.score += points;
    student.furthest = row;
    if (mult > 1) addFx('text', col + 0.5, row + 0.1, { says: { id: 'points', points } });
  }

  function eatSnack(student, lane, col, row) {
    if (!lane.snacks) return;
    const i = lane.snacks.findIndex((s) => s.col === col);
    if (i < 0) return;
    const { kind } = lane.snacks[i];
    lane.snacks.splice(i, 1);
    let id = kind; // the message that floats up
    const got = { kind }; // what it gave: points, seconds or lives
    if (kind === 'samosa') {
      got.points = SNACKS.samosa.points;
      student.score += SNACKS.samosa.points;
    } else if (kind === 'chai') {
      if (!state.level.closed) {
        state.level.closesAt += SNACKS.chai.seconds;
        state.level.chai = (state.level.chai || 0) + SNACKS.chai.seconds;
        got.seconds = SNACKS.chai.seconds;
        if (state.level.closesAt - state.clock > SOON) state.level.soon = false;
      }
      if (state.level.closed) id = 'chaiLate';
    } else if (kind === 'coffee') {
      if (student.rush.streak) student.rush.at = state.clock + SNACKS.coffee.seconds - RUSH_GAP;
      got.seconds = SNACKS.coffee.seconds;
    } else if (student.lives < LIVES) {
      student.lives += 1;
      got.lives = student.lives;
    } else {
      got.points = SNACKS.life.points;
      student.score += SNACKS.life.points;
      id = 'points';
    }
    addFx('sparkle', col + 0.5, row + 0.5, { kind });
    addFx('text', col + 0.5, row - 0.1, { says: { id, points: got.points }, big: true });
    emit('snack', got);
  }

  function takeCycle(student, col, row) {
    const stand = state.level.cycleStand;
    if (stand?.col !== col || stand.row !== row) return;
    state.level.cycleStand = null;
    student.cycle = CYCLE_TIME;
  }

  // What sets this run apart: a morning, a night event, or nothing.
  function special() {
    return state.level.morning ? 'morning' : state.level.night;
  }

  function showBanner() {
    const { day, level: { bhawan } } = state;
    const night = special();
    state.banner = { says: { id: night ? 'bannerNight' : 'banner', day, bhawan, night }, age: 0, long: Boolean(night) };
  }

  // `hungry` is the message for a run that ended at a shut canteen.
  function emitDay(sooner = false, hungry = null) {
    announced = true;
    const { bhawan, closesAt } = state.level;
    const night = special();
    const news = { day: state.day, bhawan, closesAt, sooner };
    if (night) news.night = night;
    if (hungry) Object.assign(news, { hungry: hungry.id, lives: state.lives }); // it cost a life
    emit('day', news);
  }

  function arrive(student) {
    gain(student, student.player.col, 0);
    student.cycle = 0; // parked outside: no toast over the news of dinner
    const { level } = state;
    const noId = !level.closed && Boolean(student.card);
    const canteen = level.closed || noId;
    const spare = level.closesAt - state.clock; // below 0 once the mess has shut
    // The canteen's bill grows with every second since the mess shut. Turned away
    // for the ID card before that, it's the plain bill.
    const points = canteen ? -CANTEEN.bill - Math.max(0, -spare) * CANTEEN.perSecond : DINNER.mess + spare * DINNER.perSecond;
    const before = student.score;
    student.score = Math.max(0, before + Math.round(points)); // nobody pays more than they have
    state.mode = 'won';
    stopHold(student);
    state.wait = WIN_PAUSE;
    state.meal = {
      place: canteen ? 'canteen' : 'mess',
      ...(noId && { noId }),
      menu: canteen ? rng.pick(CANTEEN_MENU).name : level.menu,
      bhawan: level.bhawan,
      bonus: student.score - before, // below 0 at the canteen
      time: state.clock,
      morning: level.morning, // true for breakfast
    };
    emit('arrive', state.meal);
  }

  function closeMess() {
    state.level.closed = true;
    state.level.soon = false; // the countdown starts again, for the canteen
    lastTick = CANTEEN.opensFor;
    emit('toast', [{ id: 'closed', roll: rng.next() }, { id: 'canteenCloses', seconds: CANTEEN.opensFor }]);
    emit('closed');
  }

  // The canteen has shut as well. Like a hit, this ends the run on the last life,
  // and practice ends there too.
  function goHungry(student) {
    const says = { id: state.level.morning ? 'hungryMorning' : 'hungry' };
    student.lives -= 1;
    if (student.lives <= 0 || state.practice) return end(student, says);
    emit('hungry', { place: 'hungry', time: state.clock }); // a run like any meal, for the daily result
    student.hurt = 0; // the run can end while the student lies flat
    student.hurtAt = null;
    nextDay(says);
  }

  function nextDay(hungry = null) {
    const before = state.level.closesAt - (state.level.chai || 0);
    const { seed, morning } = state.level;
    const toMorning = !morning && state.day % MORNING_EVERY === 0;
    if (!toMorning) state.day += 1;
    rng = toMorning ? createRng(morningSeed(state.day, seed) ^ 0x5bd1e995) : dinnerRng;
    state.level = generateDay(state.day, seed, toMorning, calendar);
    const sooner = state.level.closesAt < before;
    // One toast for all the news: a second one would replace the first.
    const news = hungry ? [hungry] : [];
    if (special()) news.push({ id: `night.${special()}` });
    if (toMorning) news.push({ id: 'joke.morning', roll: rng.next() });
    if (state.level.storm) news.push({ id: 'joke.storm', roll: state.level.storm.joke });
    if (sooner) news.push({ id: 'sooner', seconds: state.level.closesAt });
    if (news.length) emit('toast', news);
    Object.assign(state, newDay());
    stopHold(state);
    lastTick = Math.ceil(state.level.closesAt);
    showBanner();
    emitDay(sooner, hungry);
  }

  function hit(student, lane, thing) {
    const returned = student.cycle > 0 ? [{ id: 'cycleReturned' }] : [];
    student.cycle = 0;
    const kind = thing.kind || lane.kind;
    const asleep = kind === 'dog' && lane.nap && lane.nap.sleeping;
    const p = student.player;
    // Practice has no way to say where the card fell, so monkeys leave it alone there.
    const drop = kind === 'monkey' && !state.practice && student.lives > 1 && !student.card && !state.level.closed
      ? dropCard(state.level.lanes, p.col, p.row, state.level.closesAt - state.clock, student.checkpoint || START)
      : null;
    const says = drop ? { id: 'hit.monkeyCard' } : { id: `hit.${asleep ? 'dogAsleep' : lane.hitId || kind}`, roll: rng.next(), when: state.level.morning ? 'am' : 'pm' };
    student.lives -= 1;
    student.queued = null;
    stopHold(student);
    student.hurt = HURT_TIME;
    student.hurtAt = { col: p.col, row: p.row, face: p.face };
    student.shake = 0.35;
    student.rush = noRush();
    addFx('bonk', p.col + 0.5, p.row + 0.5);
    if (drop) {
      student.card = drop;
      emit('card', drop);
    }
    emit('hit', kind);
    if (student.lives <= 0) return end(student, says, returned);
    const place = student.checkpoint ? state.level.lanes[student.checkpoint.row].area : state.level.start;
    emit('toast', [says, ...returned, { id: 'back', place }]);
  }

  // After a hit the student lies flat for a moment, then goes back to the start,
  // or to LBS ground once they've been there today.
  function getUp(student) {
    student.hurtAt = null;
    student.player = newPlayer(student.checkpoint || START);
    student.safe = SAFE_TIME;
  }

  // `returned` is the message for a cycle the last hit took, if there was one.
  function end(student, says, returned = []) {
    state.mode = 'over';
    student.cycle = 0;
    student.queued = null;
    const newBest = student.score > state.best; // a tie is not a new best
    state.best = Math.max(state.best, student.score);
    emit('over', {
      title: { id: 'outOfLives' },
      text: [says, ...returned, { id: 'reached', day: state.day, score: student.score }, { id: 'cgpa', cgpa: cgpa(student.score) }],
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

  function stepWorld(dt, students) {
    advanceLanes(state.level.lanes, dt, rng, (_lane, row) => {
      if (students.some(s => Math.abs(row - s.player.row) <= 4)) emit('wake');
    }, state.mode === 'play' ? () => emit('ball') : null);
    if (state.level.storm) stepStorm(state.level.storm, dt);
    for (const f of state.fx) f.age += dt;
    state.fx = state.fx.filter((f) => f.age < f.life);
    if (state.banner) {
      state.banner.age += dt;
      if (state.banner.age > 2.4) state.banner = null;
    }

    if (state.mode === 'won') {
      state.wait -= dt;
      return;
    }
    if (state.mode !== 'play') return;
    state.clock += dt; // a knock-down costs time too
    if (!state.level.closed && state.clock >= state.level.closesAt) closeMess();
    const left = secondsLeft(state);
    if (left <= 0) return goHungry(students[0]);
    if (!state.level.soon && left <= SOON) {
      state.level.soon = true;
      emit('soon', SOON);
    }
    if (left <= SOON && left < lastTick) {
      lastTick = left;
      emit('tick', left);
    } else if (left > lastTick) {
      lastTick = left; // e.g. chai extended the countdown
    }
  }

  function stepStudent(student, dt) {
    if (student.shake > 0) student.shake = Math.max(0, student.shake - dt);
    if (student.bumpWait > 0) student.bumpWait = Math.max(0, student.bumpWait - dt);
    const p = student.player;
    // A ride that ends mid-hop slows the rest of the hop down, never stops it.
    const riding = Math.min(dt, student.cycle);
    if (riding) {
      student.cycle -= riding;
      if (student.cycle < 1e-9) { // no extra step for rounding errors
        student.cycle = 0;
        emit('toast', [{ id: 'cycleReturned' }]);
      }
    }
    const hopping = p.hop < 1;
    if (hopping) p.hop = Math.min(1, p.hop + (dt + riding) / HOP_TIME);
    const landed = hopping && p.hop === 1;
    if (landed) addFx('dust', p.col + 0.5, p.row + 0.75);
    if (state.mode !== 'play') return;
    // A rush ends as soon as its time runs out, not on the next step forward.
    const rush = student.rush;
    if (rush.streak && state.clock - rush.at >= RUSH_GAP) student.rush = noRush(rush.at);
    if (student.hurt > 0) {
      student.hurt -= dt;
      if (student.hurt <= 0) getUp(student);
      return;
    }
    if (student.safe > 0) student.safe -= dt;
    // Switch lanes halfway across the drawn hop. Sideways hits use the exact column.
    const pos = playerPosition(p);
    const row = Math.round(pos.row);
    const lane = state.level.lanes[row];
    const thing = student.safe <= 0 && hitAt(lane, pos.col);
    if (thing) {
      Object.assign(p, { col: pos.col, row, hop: 1 });
      hit(student, lane, thing);
      return;
    }
    if (landed) {
      // Remember the first landing on the safe grass halfway to the mess.
      if (!student.checkpoint && p.row === CHECKPOINT) {
        student.checkpoint = { col: p.col, row: p.row };
        addFx('text', p.col + 0.5, p.row - 0.2, { says: { id: 'checkpoint' }, big: true });
      }
      gain(student, p.col, p.row);
      eatSnack(student, lane, p.col, p.row);
      takeCycle(student, p.col, p.row);
      slip(student);
      if (p.hop === 1 && student.queued) {
        const [dc, dr] = student.queued;
        student.queued = null;
        move(student, dc, dr);
      }
    }
    repeatHold(student, dt + riding);
    const traffic = approachingTraffic(state.level.lanes, row, pos.col);
    if (traffic) {
      const { vehicle, pass, kind, dir, seconds } = traffic;
      vehicle.warned = pass;
      addFx('traffic', pos.col + 0.5, traffic.row + 0.5, { dir, life: Math.min(seconds, FX_LIFE.traffic) });
      emit('traffic', { kind, dir, row: traffic.row, seconds });
    }
  }

  // In solo mode the existing state doubles as the student record. Preserve
  // its public fields and route the same controls through the student rules.
  return {
    state, start, restart, pause, resume,
    getUp: () => getUp(state),
    move: (dc, dr) => move(state, dc, dr),
    hold: (dc, dr) => hold(state, dc, dr),
    step: (dt) => {
      if (state.paused) return;
      if (state.countdown > 0) return countDown(dt);
      stepWorld(dt, [state]);
      stepStudent(state, dt);
      if (state.mode === 'won' && state.wait <= 0) nextDay();
    },
  };
}

function noRush(at = -9) {
  return { streak: 0, mult: 1, at };
}

// What a run starts with, the first one and every "Run again".
function newRun(day, seed, calendar) {
  return {
    ...newDay(),
    paused: false,
    countdown: 0,
    day,
    lives: LIVES,
    score: 0,
    level: generateDay(day, seed, false, calendar),
    hurt: 0,
    hurtAt: null,
    shake: 0,
    bumpWait: 0,
  };
}

// What every day starts with.
function newDay() {
  return {
    mode: 'ready',
    player: newPlayer(),
    clock: 0,
    safe: 0,
    wait: 0,
    furthest: START.row,
    checkpoint: null, // where a hit sends the student back to, once they reach halfway
    queued: null,
    meal: null,
    card: null,
    cycle: 0, // seconds left of a ride
    rush: noRush(),
    fx: [],
  };
}

function newPlayer({ col, row } = START) {
  return { col, row, fromCol: col, fromRow: row, hop: 1, slide: false, face: 0 };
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
  const steps = rush.mult === 3 ? 4 : rush.streak - (rush.mult === 2 ? 4 : 0);
  const coffee = rush.at > clock && rush.at + RUSH_GAP - clock;
  const left = Math.min(1, Math.max(0, 1 - (clock - rush.at) / RUSH_GAP));
  return { mult: rush.mult, steps, max: rush.mult === 3, left, ...(coffee > 0 && { coffee }) };
}

// Whole seconds until the mess shuts or, after that, until the canteen does.
export function secondsLeft({ level, clock }) {
  return Math.ceil(level.closesAt + (level.closed ? CANTEEN.opensFor : 0) - clock);
}

// The stopwatch: "0:07", "1:02".
export function timeText(seconds) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// The score as a CGPA for the game-over card: 4.0 to start, 1 more for every
// 1000 points, and never past 10.0. Counted in tenths so 2350 gives "6.4".
export function cgpa(score) {
  return (Math.min(100, 40 + Math.round(score / 100)) / 10).toFixed(1);
}
