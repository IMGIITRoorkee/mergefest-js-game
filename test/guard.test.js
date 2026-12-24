import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { advanceLanes, dropCard, generateDay, guardNear, guardSees, isBlocked, placeGuard } from '../src/game/level.js';
import { COLS, GUARD, LIVES, SAFE_TIME } from '../src/game/config.js';
import { createGame } from '../src/game/game.js';
import { describe, inspect } from '../src/game/practice.js';
import { startPractice } from '../src/practice.js';
import { createAnnouncer, phrase } from '../src/ui/announcer.js';
import { createRng } from '../src/engine/rng.js';
import english from '../src/i18n/en.js';
import hi from '../src/i18n/hi.js';
import { addWords, setLang, t } from '../src/i18n/t.js';

const DT = 1 / 60;
const ROW = 20;
// This seed has the guard on day 3, in the MGCL row, on a night with no event.
const DEMO = 13;

const guardRow = (level) => level.lanes.findIndex((lane) => lane.guard);

// A board with nothing on it but a guard in ROW, and the student at `row`, `col`.
function gameWith({ x = 5, dir = 1, wait = 99, row = ROW + 1, col = 7 } = {}) {
  const events = [];
  const game = createGame({ seed: 5, day: 3, onEvent: (type, data) => events.push([type, data]) });
  const { state } = game;
  for (const lane of state.level.lanes) {
    Object.assign(lane, { ents: [], snacks: [], trees: [], blocks: [], puddles: [] });
    delete lane.guard;
  }
  const guard = { x, from: 0, to: COLS - 1, dir, wait };
  state.level.lanes[ROW].guard = guard;
  Object.assign(state.player, { row, col, fromRow: row, fromCol: col });
  game.start();
  const run = (seconds) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) game.step(DT);
  };
  const heard = (type) => events.filter((e) => e[0] === type).map((e) => e[1]);
  return { game, state, guard, run, heard, lanes: state.level.lanes };
}

test('the guard comes by chance from day 3, on a grass row but never row 23, and never at breakfast', () => {
  const rows = new Set();
  let days = 0;
  for (let seed = 1; seed <= 300; seed++) {
    for (let day = 1; day <= 8; day++) {
      const level = generateDay(day, seed);
      assert.equal(guardRow(generateDay(day, seed, true)), -1);
      const row = guardRow(level);
      if (row < 0) continue;
      assert.ok(day >= 3, `day ${day}`);
      const { type, guard } = level.lanes[row];
      assert.equal(type, 'grass');
      assert.notEqual(row, 23);
      assert.ok(guard.to - guard.from >= 2, 'room to walk');
      for (let c = guard.from; c <= guard.to; c++) assert.ok(!isBlocked(level.lanes[row], c));
      for (const c of [guard.from - 1, guard.to + 1]) assert.ok(c < 0 || c === COLS || isBlocked(level.lanes[row], c));
      rows.add(row);
      days += 1;
    }
  }
  assert.deepEqual([...rows].sort((a, b) => a - b), [1, 4, 6, 9, 13, 15, 17, 20]);
  assert.ok(Math.abs(days / (300 * 6) - GUARD.odds) < 0.04, `${days / 1800} of days`);
});

test('one seed has the guard on day 3, for trying him out', () => {
  const level = generateDay(3, DEMO);
  assert.equal(guardRow(level), ROW);
  assert.equal(level.night, null);
});

// The fingerprint was taken from the game as it was before the guard.
test('take the guard away and every day, dinner or breakfast, is what it was before him', () => {
  const hash = createHash('sha256');
  let without = 0;
  for (let seed = 1; seed <= 100; seed++) {
    for (let day = 1; day <= 15; day++) {
      for (const morning of [false, true]) {
        const level = generateDay(day, seed, morning);
        if (guardRow(level) < 0) without += 1;
        for (const lane of level.lanes) if (lane.guard) delete lane.guard;
        hash.update(JSON.stringify(level));
        const rng = createRng(seed);
        for (let i = 0; i < 60; i++) advanceLanes(level.lanes, DT, rng);
        hash.update(JSON.stringify(level.lanes));
      }
    }
  }
  assert.ok(without > 2000);
  assert.equal(hash.digest('hex'), 'ee10763a13c412187424f1a07ddc3bf5db01fcf3b7541de6f271374760abee6d');
});

test('a guard on the board does not change how anything else moves', () => {
  const [a, b] = [generateDay(5, 9), generateDay(5, 9)];
  for (const lane of [...a.lanes, ...b.lanes]) delete lane.guard;
  placeGuard(5, 9, b.lanes, 1);
  const row = guardRow(b);
  const [rngA, rngB] = [createRng(1), createRng(1)];
  for (let i = 0; i < 600; i++) {
    advanceLanes(a.lanes, DT, rngA);
    advanceLanes(b.lanes, DT, rngB);
  }
  delete b.lanes[row].guard;
  assert.deepEqual(b.lanes, a.lanes);
});

test('he walks at one speed and turns, with a pause, at trees, landmarks and the edge', () => {
  const day = [3, 4, 5, 6, 7, 8].flatMap((d) => Array.from({ length: 50 }, (_, s) => generateDay(d, s + 1)));
  for (const level of day.filter((l) => guardRow(l) >= 0)) {
    const { guard } = level.lanes[guardRow(level)];
    let turnsMade = 0;
    let still = 0;
    for (let i = 0; i < 60 * 30; i++) {
      const { x, dir } = guard;
      advanceLanes([level.lanes[guardRow(level)]], DT);
      assert.ok(guard.x >= guard.from && guard.x <= guard.to);
      const moved = Math.abs(guard.x - x);
      assert.ok(moved <= GUARD.speed * DT + 1e-9);
      if (guard.dir !== dir) {
        assert.ok(guard.x === guard.from || guard.x === guard.to);
        assert.equal(guard.dir, guard.x === guard.from ? 1 : -1, 'he turns to face his row');
        turnsMade += 1;
        still = 0;
      } else if (!moved) still += DT;
      else if (still) {
        assert.ok(Math.abs(still - GUARD.pause) < 0.02, `paused ${still}`);
        still = 0;
      }
    }
    assert.ok(turnsMade >= 2);
  }
});

test('the torch covers the two tiles in front of him and stops at a tree', () => {
  const lane = { guard: { x: 5, from: 0, to: 14, dir: 1 } };
  const lit = () => Array.from({ length: COLS }, (_, c) => c).filter((c) => guardSees(lane, c));
  assert.deepEqual(lit(), [6, 7]);
  lane.guard.dir = -1;
  assert.deepEqual(lit(), [3, 4]);
  lane.guard.from = 4;
  assert.deepEqual(lit(), [4]);
  assert.equal(guardSees({}, 6), false);
});

test('stepping into the torch sends the student back one row, safe, with no life lost', () => {
  const { game, state, run, heard } = gameWith();
  game.move(0, -1);
  run(0.3);
  assert.deepEqual([state.player.col, state.player.row], [7, ROW + 1]);
  assert.equal(state.lives, LIVES);
  assert.equal(state.hurt, 0);
  assert.ok(state.safe > SAFE_TIME - 0.3);
  assert.deepEqual(heard('toast'), [[{ id: 'guard', back: true }]]);
  assert.equal(heard('hit').length, 0);
  run(1); // he can't be sent back again until SAFE_TIME is over
  assert.equal(heard('toast').length, 1);
});

test('the torch reaching a student who waits sends them back too, and behind him is safe', () => {
  const caught = gameWith({ x: 3, wait: 0, row: ROW });
  caught.run(3);
  assert.equal(caught.state.player.row, ROW + 1);
  const behind = gameWith({ x: 9, wait: 0, row: ROW });
  behind.run(1.5);
  assert.equal(behind.state.player.row, ROW);
  assert.equal(behind.heard('toast').length, 0);
});

test('a tree or landmark below leaves the student where they are, and they still finish the step', () => {
  const { game, state, lanes, run, heard } = gameWith({ row: ROW, col: 8 });
  lanes[ROW + 1].trees = [7];
  lanes[ROW].snacks = [{ col: 7, kind: 'samosa' }];
  game.move(-1, 0);
  run(0.3);
  assert.deepEqual([state.player.col, state.player.row], [7, ROW]);
  assert.deepEqual(heard('toast'), [[{ id: 'guard', back: false }]]);
  assert.equal(heard('bump').length, 0);
  assert.equal(lanes[ROW].snacks.length, 0);
  assert.ok(state.safe > 0);
});

test('a held key does not walk straight back in, and a queued move is dropped', () => {
  const { game, state, run } = gameWith();
  game.move(0, -1);
  game.hold(0, -1);
  game.move(0, -1);
  run(1);
  assert.equal(state.player.row, ROW + 1);
  game.hold(null);
  game.move(0, -1); // let go and pressed again: past him while safe
  run(0.12);
  assert.equal(state.player.row, ROW);
});

test('being sent back onto a puddle does not slide any further, and the traffic there waits for SAFE_TIME', () => {
  const { game, state, lanes, run } = gameWith();
  lanes[ROW + 1].puddles = [7];
  Object.assign(lanes[ROW + 1], { kind: 'cycle', dir: 1, speed: 0 });
  game.move(0, -1);
  run(0.1);
  lanes[ROW + 1].ents = [{ x: 7, len: 1, phase: 0 }];
  run(0.5);
  assert.equal(state.player.row, ROW + 1);
  assert.equal(state.lives, LIVES);
  run(1);
  assert.equal(state.lives, LIVES - 1);
});

test('sent back onto the ID card, the student picks it up', () => {
  const { game, state, run } = gameWith();
  game.move(0, -1);
  state.card = { col: 7, row: ROW + 1 };
  run(0.3);
  assert.equal(state.card, null);
});

test('nothing else on the board gets in his way: no traffic, study group or crowd in his row', () => {
  for (let seed = 1; seed <= 200; seed++) {
    for (const day of [3, 6, 12]) {
      const level = generateDay(day, seed);
      const lane = level.lanes.find((l) => l.guard);
      if (!lane) continue;
      assert.equal(lane.ents, undefined);
      assert.equal(lane.puddles, undefined);
    }
  }
});

test('a snack or a dropped ID card in his row can always be reached, once he faces away', () => {
  let snacks = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const level = generateDay(3, seed);
    placeGuard(3, seed, level.lanes, 1);
    const row = guardRow(level);
    const lane = level.lanes[row];
    const card = dropCard(level.lanes, 7, row, 99);
    const cols = [...(lane.snacks || []).map((s) => s.col), ...(card?.row === row ? [card.col] : [])];
    for (const col of cols) {
      snacks += 1;
      let clear = 0;
      for (let i = 0; i < 60 * 10; i++) {
        advanceLanes([lane], DT);
        if (!guardSees(lane, col)) clear += 1;
      }
      assert.ok(clear > 60 * 3, `seed ${seed} column ${col}: ${clear}`);
    }
  }
  assert.ok(snacks > 50);
});

test('the same seed gives the same guard at every moment', () => {
  const [a, b] = [0, 1].map(() => createGame({ seed: DEMO, day: 3 }));
  for (let i = 0; i < 1200; i++) {
    a.step(DT);
    b.step(DT);
    assert.deepEqual(a.state.level.lanes[ROW].guard, b.state.level.lanes[ROW].guard);
  }
});

test('screen readers hear him once as he comes near, and again once he faces away', () => {
  const { run, heard } = gameWith({ x: 2, wait: 0 });
  run(8); // from the row below: past the student and on to the edge
  assert.deepEqual(heard('guard').map((m) => phrase('guard', m)), ['Guard 2 left, facing you.', 'Guard in your column, facing right.']);
  const far = gameWith({ x: 2, wait: 0, row: ROW + 2 });
  far.run(8);
  assert.equal(far.heard('guard').length, 0);
});

test('he is described by side and facing, and not through a tree', () => {
  const lane = { guard: { x: 5, from: 0, to: 14, dir: -1 } };
  const says = (col) => t(guardNear(lane, col) || { id: '' });
  assert.equal(says(6), 'Guard 1 left, facing away.');
  assert.equal(says(3), 'Guard 2 right, facing you.');
  assert.equal(says(5), 'Guard in your column, facing left.');
  assert.equal(says(8), '');
  lane.guard.to = 5;
  assert.equal(says(6), '');
});

test('being sent back is read out, but the toast has only his words', (context) => {
  context.after(() => setLang('en'));
  const toast = [{ id: 'guard', back: true }];
  assert.equal(t(toast), 'Keep off the lawn!');
  assert.equal(phrase('toast', toast), 'Keep off the lawn! Back one row.');
  assert.equal(phrase('toast', [{ id: 'guard', back: false }]), 'Keep off the lawn!');
  addWords('hi', hi);
  setLang('hi');
  assert.equal(phrase('toast', toast), 'लॉन पर मत चलो! एक पंक्ति पीछे।');
  assert.equal(phrase('guard', { id: 'say.guard', n: 2, at: -1, facing: 1 }), 'गार्ड 2 बाएँ, मुँह तुम्हारी तरफ़।');
});

test('a guard close by never cuts off a message that matters more', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const heard = [];
  const announcer = createAnnouncer((text) => text && heard.push(text));
  const near = { id: 'say.guard', n: 1, at: 1, facing: 1 };
  announcer.handle('toast', [{ id: 'guard', back: true }]);
  announcer.handle('guard', near);
  context.mock.timers.tick(200);
  announcer.handle('guard', near);
  context.mock.timers.tick(200);
  announcer.stop();
  assert.deepEqual(heard, ['Keep off the lawn! Back one row.', 'Guard 1 right, facing you.']);
});

test('practice says where he is and warns of a step into his torch, without moving him', () => {
  const { state } = gameWith();
  const before = structuredClone(state);
  assert.deepEqual(inspect(state, 0, -1), [{ id: 'say.guard', n: 2, at: -1, facing: 1 }, { id: 'torch' }]);
  describe(state, true);
  assert.deepEqual(state, before);
  const away = gameWith({ dir: -1 });
  assert.deepEqual(inspect(away.state, 0, -1).map((m) => m.id), ['say.guard', 'clear']);
  const here = gameWith({ x: 9, row: ROW });
  assert.ok(describe(here.state).some((m) => m.id === 'say.guard'));
});

test('practice says when a turn ends in being sent back', (context) => {
  const element = () => ({ style: {}, setAttribute() {}, append() {}, before() {}, focus() {}, replaceWith() {} });
  globalThis.document = { createElement: element };
  context.after(() => delete globalThis.document);
  const heard = [];
  const view = { canvas: element(), practice: element(), live: element(), hideToast() {}, announce() {} };
  const announcer = { handle: (type, words) => heard.push(phrase(type, words)), stop() {} };
  const practice = startPractice(view, announcer, createGame, 42, english, () => {}, () => {});
  const { player, level } = practice.state;
  Object.assign(level.lanes[ROW], { trees: [], blocks: [], guard: { x: 5, from: 0, to: 14, dir: 1, wait: 99 } });
  Object.assign(level.lanes[ROW + 1], { ents: [] });
  Object.assign(player, { row: ROW + 1, col: 7, fromRow: ROW + 1, fromCol: 7 });
  practice.walk.onkeydown({ code: 'ArrowUp', preventDefault() {}, stopPropagation() {} });
  assert.match(heard.at(-1), /^Keep off the lawn! Back one row\. MGCL\. Column 8\. Dinner 21 rows north\./);
  assert.equal(practice.state.lives, LIVES);
});
