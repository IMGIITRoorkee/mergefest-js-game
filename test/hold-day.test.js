import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { LIVES, HOLD_STEP, CYCLE_TIME, START } from '../src/game/config.js';
import { solveDay, replayAndVerify, DT } from './solver.js';

const HOLD_TICKS = Math.round(HOLD_STEP / DT); // 12 ticks per held step at 60 Hz

// Walks a planned route using only what a player's hand can do: press a
// direction (a step now, and walking from then on) and let go. `moves` are
// the planned steps, each at least HOLD_TICKS apart. A step that comes
// exactly one HOLD_STEP after the last one in the same direction is left to
// the hold; anything else is a new press, and the key is let go right after
// the last step wanted, before the hold could take another.
function replayHeld(day, seed, moves) {
  const game = createGame({ seed, day });
  const inputs = new Map(); // tick -> what the hand does first
  const add = (tick, action) => inputs.set(tick, [...(inputs.get(tick) || []), action]);
  let presses = 0;
  let taps = 0; // presses let go of before the hold took a step of its own
  let forwardTaps = 0; // and of those, the ones that went forward
  let col = START.col, row = START.row, rideUntil = -1;
  const riding = moves.map((m) => {
    const stand = game.state.level.cycleStand;
    const pickedUp = stand && col + m.dc === stand.col && row + m.dr === stand.row;
    if (pickedUp) rideUntil = m.tick + CYCLE_TIME / DT;
    const bike = m.tick < rideUntil;
    col += m.dc;
    row += m.dr;
    return bike;
  });
  moves.forEach((m, i) => {
    const prev = moves[i - 1];
    const next = moves[i + 1];
    const continues = prev && !riding[i] && !riding[i - 1] && m.tick === prev.tick + HOLD_TICKS && m.dc === prev.dc && m.dr === prev.dr;
    if (!continues) {
      presses++;
      add(m.tick, ['press', m.dc, m.dr]);
    }
    const goesOn = next && !riding[i] && !riding[i + 1] && next.tick === m.tick + HOLD_TICKS && next.dc === m.dc && next.dr === m.dr;
    if (!goesOn) {
      add(m.tick + 1, ['release']);
      if (!continues) {
        taps++;
        if (m.dr < 0) forwardTaps++;
      }
    }
  });

  let tick = 0;
  while (game.state.mode === 'ready' || game.state.mode === 'play') {
    for (const [action, dc, dr] of inputs.get(tick) || []) {
      if (action === 'press') {
        game.move(dc, dr);
        game.hold(dc, dr);
      } else game.hold(null);
    }
    if (game.state.mode !== 'ready' && game.state.mode !== 'play') break;
    game.step(DT);
    tick++;
    if (tick > 3000) break;
  }
  const won = game.state.mode === 'won' && game.state.meal?.place === 'mess' && game.state.lives === LIVES;
  return { won, time: won ? game.state.clock : null, steps: moves.length, presses, taps, forwardTaps };
}

function compare(day, seeds) {
  const tap = { won: 0, time: 0 };
  const hold = { won: 0, time: 0, steps: 0, presses: 0, taps: 0, forwardTaps: 0 };
  let planned = 0;
  const lost = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const tapPlan = solveDay(day, seed);
    if (tapPlan.won) {
      tap.won++;
      tap.time += tapPlan.time;
    }
    const holdPlan = solveDay(day, seed, { actionTicks: HOLD_TICKS });
    if (!holdPlan.moves.length) {
      lost.push(`day ${day} seed ${seed}: no plan at the held pace`);
      continue;
    }
    planned++;
    const res = replayHeld(day, seed, holdPlan.moves);
    if (res.won) {
      hold.won++;
      hold.time += res.time;
      hold.steps += res.steps;
      hold.presses += res.presses;
      hold.taps += res.taps;
      hold.forwardTaps += res.forwardTaps;
    } else lost.push(`day ${day} seed ${seed}: the held replay did not win`);
  }
  return { day, seeds, tap, hold, planned, lost };
}

test('on an empty board, holding one key reaches the mess with time to spare on day 3', () => {
  const game = createGame({ seed: 5, day: 3 });
  for (const lane of game.state.level.lanes) {
    for (const key of ['ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[key]) lane[key] = [];
  }
  game.move(0, -1);
  game.hold(0, -1);
  let ticks = 0;
  while (game.state.mode === 'play' && ticks < 1200) {
    game.step(DT);
    ticks++;
  }
  assert.equal(game.state.mode, 'won');
  assert.equal(game.state.meal.place, 'mess');
  assert.ok(game.state.meal.time < game.state.level.closesAt - 4, `got there at ${game.state.meal.time.toFixed(2)} s of ${game.state.level.closesAt}`);
  assert.equal(game.state.rush.mult, 3, 'a held walk is a rush, the same as quick taps would be');
});

test('day 3 can be won by pressing and holding, on real boards', () => {
  const r = compare(3, 100);
  console.log(
    `day 3, ${r.seeds} seeds: taps won ${r.tap.won}, held won ${r.hold.won}; ` +
      `mean time taps ${(r.tap.time / r.tap.won).toFixed(2)} s, held ${(r.hold.time / r.hold.won).toFixed(2)} s; ` +
      `held steps ${r.hold.steps}, presses ${r.hold.presses}, single steps ${r.hold.taps} (forward ${r.hold.forwardTaps})`
  );
  assert.deepEqual(r.lost, []);
});

test('every day to 15 can be won by pressing and holding too', () => {
  for (let day = 1; day <= 15; day++) {
    const r = compare(day, 20);
    assert.equal(r.hold.won, r.seeds, `day ${day}: held won ${r.hold.won} of ${r.seeds}`);
    assert.deepEqual(r.lost, [], `day ${day}`);
  }
});
