import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createGame } from '../src/game/game.js';
import { generateDay, isBlocked } from '../src/game/level.js';
import { CYCLE_ODDS, CYCLE_TIME, HOLD_STEP, HOP_TIME, LIVES, ROWS, SNACKS, START } from '../src/game/config.js';
import { createAnnouncer } from '../src/ui/announcer.js';
import { addWords, setLang, t as words } from '../src/i18n/t.js';
import hi from '../src/i18n/hi.js';

const FRAME = 1 / 60;
const HOP_FRAMES = Math.ceil(HOP_TIME / FRAME);
const RIDE_HOP_FRAMES = Math.ceil(HOP_TIME / 2 / FRAME);
// Day 1 of this seed, the one in the README, has a stand one column right of
// the start. `RIDE` wins that day on the cycle: a letter is a move or a wait,
// 10 frames each on foot and 6 on the cycle.
const DEMO = 42;
const RIDE = '-----LUUUUUUURUUUURUUUUULUUUUUUUU';

const run = (game, frames) => {
  for (let i = 0; i < frames; i++) game.step(FRAME);
};
const returns = (toasts) => toasts.filter((toast) => toast.some(({ id }) => id === 'cycleReturned')).length;

// An open board with only a stand on it, one step up from the start.
function openGame() {
  const toasts = [];
  const events = [];
  const game = createGame({
    seed: 5,
    onEvent(type, data) {
      events.push([type, data]);
      if (type === 'toast') toasts.push(data);
    },
  });
  for (const lane of game.state.level.lanes) Object.assign(lane, { ents: [], snacks: [], trees: [], blocks: [], puddles: [] });
  game.state.level.cycleStand = { col: START.col, row: START.row - 1 };
  return { game, state: game.state, lanes: game.state.level.lanes, toasts, events };
}

// The same, just after stepping on the stand.
function riding() {
  const open = openGame();
  open.game.move(0, -1);
  run(open.game, HOP_FRAMES);
  assert.equal(open.state.cycle, CYCLE_TIME);
  return open;
}

test('a stand is on free grass, never on the first or last row, and the same for the same seed', () => {
  let stands = 0;
  for (let seed = 1; seed <= 100; seed++) {
    for (let day = 1; day <= 15; day++) {
      const { cycleStand, lanes } = generateDay(day, seed);
      assert.deepEqual(cycleStand, generateDay(day, seed).cycleStand);
      assert.ok(!('cycleStand' in generateDay(day, seed, true)), 'no stand on a breakfast run');
      if (!cycleStand) continue;
      stands += 1;
      const { col, row } = cycleStand;
      assert.ok(row > 0 && row < ROWS - 1); // the mess and its canteen are row 0
      assert.equal(lanes[row].type, 'grass');
      assert.ok(!isBlocked(lanes[row], col));
      assert.ok(!lanes[row].snacks?.some((s) => s.col === col));
    }
  }
  assert.ok(Math.abs(stands / 1500 - CYCLE_ODDS) < 0.04, `${stands} of 1500 days`);
});

// The fingerprint predates stands and cricket. Remove both features before
// comparing the ordinary day and morning layout.
test('stands change nothing else about any day or morning', () => {
  const hash = createHash('sha256');
  for (let seed = 1; seed <= 100; seed++) {
    for (let day = 1; day <= 15; day++) {
      for (const morning of [false, true]) {
        const level = generateDay(day, seed, morning);
        if (level.cycleStand) delete level.cycleStand;
        for (const lane of level.lanes) if (lane.match) {
          delete lane.match;
          delete lane.fielders;
          delete lane.kind;
        }
        hash.update(JSON.stringify(level));
      }
    }
  }
  assert.equal(hash.digest('hex'), 'c47e7956f35750af8019db0ca10fa7d64606bb3e5a2623441bcdc4057745dc2f');
});

test('the demo seed can be won on the cycle on day 1', () => {
  const game = createGame({ seed: DEMO });
  const { state } = game;
  assert.deepEqual(state.level.cycleStand, { col: 8, row: 13 });
  let rode = false;
  for (const way of RIDE) {
    const frames = state.cycle ? 6 : 10;
    const step = { U: [0, -1], L: [-1, 0], R: [1, 0] }[way];
    if (step) assert.equal(game.move(...step), 'moved');
    run(game, state.mode === 'won' ? 0 : frames);
    rode ||= state.cycle > 0;
  }
  assert.ok(rode);
  assert.equal(state.lives, LIVES);
  assert.equal(state.meal?.place, 'mess');
});

test('the ride starts on landing at the stand, and uses it up', () => {
  const { game, state } = openGame();
  game.move(0, -1);
  run(game, HOP_FRAMES - 1);
  assert.equal(state.cycle, 0, 'still in the air');
  assert.ok(state.level.cycleStand);
  run(game, 1);
  assert.equal(state.cycle, CYCLE_TIME);
  assert.equal(state.level.cycleStand, null);
});

test('a hit on the way to the stand leaves the cycle there', () => {
  const { game, state, lanes, toasts } = openGame();
  Object.assign(lanes[START.row], { kind: 'cycle', dir: 1, speed: 0, ents: [{ x: START.col, len: 1, phase: 0 }] });
  game.move(0, -1);
  run(game, HOP_FRAMES);
  assert.equal(state.lives, LIVES - 1);
  assert.ok(state.level.cycleStand);
  assert.equal(returns(toasts), 0);
});

test('a hop takes half as long on the cycle', () => {
  const { game, state } = riding();
  game.move(0, -1);
  run(game, RIDE_HOP_FRAMES - 1);
  assert.ok(state.player.hop < 1);
  run(game, 1);
  assert.equal(state.player.hop, 1);
  assert.equal(state.player.row, START.row - 2);
});

test('a held key steps every HOLD_STEP / 2 on the cycle', () => {
  const { game, state, events } = riding();
  events.length = 0;
  game.move(0, -1);
  game.hold(0, -1);
  run(game, Math.round((5 * HOLD_STEP) / 2 / FRAME));
  assert.equal(events.filter(([type]) => type === 'hop').length, 6, 'the press and five more');
  assert.equal(state.player.row, START.row - 7);
});

test('holding through the stand speeds up, and slows down again after the ride', () => {
  const { game, state, events } = openGame();
  const gaps = [];
  let last = 0;
  game.move(-1, 0);
  run(game, HOP_FRAMES);
  state.level.cycleStand = { col: START.col, row: START.row };
  game.move(1, 0);
  run(game, HOP_FRAMES);
  assert.equal(state.cycle, CYCLE_TIME);
  state.cycle = 0.45; // nearly over
  events.length = 0;
  game.move(0, -1);
  game.hold(0, -1);
  for (let frame = 1; frame <= 90; frame++) {
    const before = events.filter(([type]) => type === 'hop').length;
    game.step(FRAME);
    if (events.filter(([type]) => type === 'hop').length === before) continue;
    gaps.push(frame - last);
    last = frame;
  }
  const slow = Math.round(HOLD_STEP / FRAME);
  assert.deepEqual(gaps.slice(0, 4), Array(4).fill(slow / 2));
  assert.deepEqual(gaps.slice(5), Array(gaps.length - 5).fill(slow));
  assert.ok(gaps.length > 6);
});

test('trees, buildings and the edge still block a ride', () => {
  for (const block of [{ trees: [START.col] }, { blocks: [{ id: 'mgcl', col: START.col, w: 1 }] }]) {
    const { game, state, lanes } = riding();
    Object.assign(lanes[START.row - 2], block);
    assert.equal(game.move(0, -1), 'blocked');
    assert.equal(state.player.row, START.row - 1);
    assert.ok(state.cycle > 0);
  }
  const { game, state } = riding();
  Object.assign(state.player, { col: 0, fromCol: 0 });
  assert.equal(game.move(-1, 0), 'blocked');
});

test('a puddle still slides the rider one tile, at the speed of the cycle', () => {
  const { game, state, lanes } = riding();
  lanes[START.row - 2].puddles = [START.col];
  game.move(0, -1);
  run(game, RIDE_HOP_FRAMES);
  assert.equal(state.player.slide, true);
  run(game, RIDE_HOP_FRAMES);
  assert.equal(state.player.row, START.row - 3);
  assert.equal(state.player.hop, 1);
});

test('the ride lasts five seconds of play, and a pause does not use it up', () => {
  const { game, state, toasts } = riding();
  run(game, 60);
  game.pause();
  run(game, 600);
  assert.ok(Math.abs(state.cycle - (CYCLE_TIME - 1)) < 1e-6);
  game.resume();
  while (state.countdown) game.step(FRAME);
  run(game, 60 * (CYCLE_TIME - 1) - 1);
  assert.ok(state.cycle > 0);
  assert.equal(returns(toasts), 0);
  run(game, 1);
  assert.equal(state.cycle, 0);
  run(game, 60);
  assert.equal(returns(toasts), 1, 'said once');
});

test('a ride that ends mid-hop lets the hop finish', () => {
  const { game, state } = riding();
  state.cycle = FRAME;
  game.move(0, -1);
  run(game, 1);
  assert.equal(state.cycle, 0);
  const { hop } = state.player;
  assert.ok(hop > 0 && hop < 1);
  run(game, 1);
  assert.ok(Math.abs(state.player.hop - hop - FRAME / HOP_TIME) < 1e-9, 'on at walking speed');
  run(game, HOP_FRAMES);
  assert.equal(state.player.hop, 1);
  assert.equal(state.player.row, START.row - 2);
});

test('a hit ends the ride at once, with the usual price', () => {
  for (const kind of ['rickshaw', 'studyGroup']) {
    const { game, state, lanes, toasts } = riding();
    Object.assign(lanes[START.row - 2], { kind, dir: 1, speed: 0, ents: [{ x: START.col, len: 1, phase: 0 }] });
    game.move(0, -1);
    run(game, RIDE_HOP_FRAMES);
    assert.equal(state.cycle, 0);
    assert.equal(state.lives, LIVES - 1);
    assert.ok(state.hurt > 0);
    assert.deepEqual(toasts.at(-1).map(({ id }) => id), [`hit.${kind}`, 'cycleReturned', 'back']);
    assert.equal(returns(toasts), 1);
  }
});

test('the last hit says the cycle is back on the game-over card', () => {
  const { game, state, lanes, events } = riding();
  state.lives = 1;
  Object.assign(lanes[START.row - 2], { kind: 'rickshaw', dir: 1, speed: 0, ents: [{ x: START.col, len: 1, phase: 0 }] });
  game.move(0, -1);
  run(game, 60);
  const over = events.find(([type]) => type === 'over')[1];
  assert.deepEqual(over.text.map(({ id }) => id), ['hit.rickshaw', 'cycleReturned', 'reached', 'cgpa']);
});

test('reaching the mess ends the ride quietly, and the next day starts on foot', () => {
  const { game, state, toasts } = riding();
  Object.assign(state.player, { row: 1, fromRow: 1 });
  game.move(0, -1);
  assert.equal(state.mode, 'won');
  run(game, 60 * 6);
  assert.equal(state.day, 2);
  assert.equal(state.cycle, 0);
  assert.equal(returns(toasts), 0);
});

test('ride hops build a rush, and cold coffee keeps it through a wait', () => {
  const { game, state, lanes } = riding();
  const hop = () => {
    game.move(0, -1);
    run(game, RIDE_HOP_FRAMES);
  };
  for (let i = 0; i < 3; i++) hop();
  assert.equal(state.rush.streak, 4);
  assert.equal(state.rush.mult, 2);
  lanes[state.player.row - 1].snacks = [{ col: START.col, kind: 'coffee' }];
  hop();
  run(game, 120);
  assert.ok(state.cycle > 0);
  assert.equal(state.rush.streak, 5);
  assert.ok(state.rush.at - state.clock < SNACKS.coffee.seconds);
  for (let i = 0; i < 3; i++) hop();
  assert.equal(state.rush.mult, 3);
});

// Day 4 has braking e-rickshaws or scooters in a hurry, and study groups.
test('traffic runs the same whether or not somebody is on a cycle', () => {
  let braked = false;
  for (const seed of [3, 7, 11]) {
    const [ride, walk] = [0, 1].map(() => createGame({ seed, day: 4 }));
    for (const { state, start } of [ride, walk]) {
      start();
      state.safe = 99;
    }
    ride.state.cycle = CYCLE_TIME;
    for (let frame = 0; frame < 420; frame++) {
      if (frame % 10 === 0) for (const game of [ride, walk]) game.move(frame % 20 ? 1 : -1, 0);
      for (const game of [ride, walk]) game.step(FRAME);
      braked ||= ride.state.level.lanes.some((lane) => lane.ents?.some((e) => e.cue === 'brake'));
    }
    const where = ({ state }) => state.level.lanes.map((lane) => lane.ents?.map((e) => e.x));
    assert.deepEqual(where(ride), where(walk));
  }
  assert.ok(braked, 'no vehicle braked: pick other seeds');
});

test('screen readers hear the ride end, after the hit if there was one', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => setLang('en'));
  const heard = [];
  const announcer = createAnnouncer((text) => text && heard.push(text));
  announcer.handle('toast', [{ id: 'cycleReturned' }]);
  t.mock.timers.tick(100);
  announcer.handle('toast', [{ id: 'hit.studyGroup', roll: 0 }, { id: 'cycleReturned' }, { id: 'back', place: 'lhc' }]);
  t.mock.timers.tick(100);
  assert.deepEqual(heard, ['Cycle returned.', 'Swept into a late-night study group. Cycle returned. Back to LHC.']);
  addWords('hi', hi);
  setLang('hi');
  assert.equal(words([{ id: 'cycleReturned' }]), 'तुमने साइकिल लौटा दी।');
});
