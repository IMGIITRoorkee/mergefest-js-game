import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnnouncer, phrase } from '../src/ui/announcer.js';
import { createView } from '../src/ui/view.js';
import { createGame } from '../src/game/game.js';
import { CLOSES_IN, WIN_PAUSE } from '../src/game/config.js';
import { t as words } from '../src/i18n/t.js';

// An announcer on a fake clock. `writes` is everything put in the live region,
// `heard` leaves out the times it was emptied.
function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const writes = [];
  const announcer = createAnnouncer((text) => writes.push(text));
  // In small ticks, so a timer set by another timer starts at the right moment.
  const wait = (ms) => {
    for (let left = ms; left > 0; left -= 10) t.mock.timers.tick(Math.min(10, left));
  };
  return { announcer, writes, heard: () => writes.filter(Boolean), wait };
}

// A real game with nothing in the way, sharing the announcer's clock.
function setupGame(t) {
  const s = setup(t);
  const toasts = [];
  const game = createGame({
    seed: 5,
    onEvent(type, data) {
      s.announcer.handle(type, data);
      if (type === 'toast') toasts.push(data);
    },
  });
  const clear = () => {
    for (const lane of game.state.level.lanes) Object.assign(lane, { ents: [], snacks: [], trees: [], blocks: [] });
  };
  const run = (seconds) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.step(1 / 60);
      s.wait(1000 / 60);
    }
  };
  const walk = (until) => {
    while (!until()) {
      game.move(0, -1);
      run(0.15);
    }
  };
  clear();
  return { ...s, game, toasts, clear, run, walk };
}

test('walking fast through three areas reads out only the last one', (t) => {
  const { game, heard, run, walk } = setupGame(t);
  game.start();
  run(1);
  const before = heard().length;
  walk(() => game.state.level.lanes[game.state.player.row].area === 'thomason');
  run(2);
  assert.deepEqual(heard().slice(before), ['Main Building']);
});

test('stepping back and forth over a boundary stays quiet', (t) => {
  const { announcer, heard, wait } = setup(t);
  announcer.handle('area', 'mgcl');
  wait(2000);
  announcer.handle('area', 'road');
  wait(300);
  announcer.handle('area', 'mgcl');
  wait(2000);
  assert.deepEqual(heard(), ['MGCL']);
});

test('the region is emptied first, so the same message is read twice', (t) => {
  const { announcer, writes, wait } = setup(t);
  for (let i = 0; i < 2; i++) {
    announcer.handle('snack', { kind: 'samosa', points: 50 });
    wait(500);
  }
  assert.deepEqual(writes, ['', 'Samosa. 50 points.', '', 'Samosa. 50 points.']);
});

test('both students are announced when they pick up snacks together', (t) => {
  const { announcer, heard, wait } = setup(t);
  announcer.handle('snack', { kind: 'samosa', points: 50 }, 1);
  announcer.handle('snack', { kind: 'chai', seconds: 3 }, 2);
  wait(200);
  assert.deepEqual(heard(), ['Player 1. Samosa. 50 points. Player 2. Chai. 3 more seconds.']);
});

test('both hits and the winner are announced when the race ends on a hit', (t) => {
  const { announcer, heard, wait } = setup(t);
  announcer.handle('hit', 'cycle', 1);
  announcer.handle('hit', 'cycle', 2);
  announcer.handle('raceOver', { winner: 2 });
  wait(1500);
  assert.deepEqual(heard(), ['Player 1 hit.', 'Player 2 hit. Player 2 wins!']);
});

test('an area waits its turn after another message', (t) => {
  const { announcer, heard, wait } = setup(t);
  announcer.handle('area', 'mgcl');
  wait(950);
  announcer.handle('soon', 5);
  wait(900);
  assert.deepEqual(heard(), ['5 seconds left.']);
  wait(300);
  assert.deepEqual(heard(), ['5 seconds left.', 'MGCL']);
});

test('a hit, dinner, a new day and the end of a run drop a waiting area', (t) => {
  const { announcer, heard, wait } = setup(t);
  const events = [
    ['hit', 'cycle'],
    ['arrive', { place: 'mess', menu: 'kheer' }],
    ['day', { day: 2, bhawan: 'Cautley', closesAt: 15 }],
    ['over', {}],
  ];
  for (const [type, data] of events) {
    announcer.handle('area', 'mgcl');
    wait(500);
    announcer.handle(type, data);
    wait(3000);
  }
  assert.ok(!heard().includes('MGCL'));
});

// What the game sends, and what is heard.
const HIT_TOAST = [{ id: 'hit.cycle', roll: 0 }, { id: 'back', place: 'lhc' }];
const HIT = 'A cycle got you. Nobody rang the bell. Back to LHC.';
const SHUT_TOAST = [{ id: 'closed', roll: 0 }];
const SHUT = 'The mess just shut. The canteen is still open. Keep going.';

// The game sends a hit with what it was, then the toast, with nothing between.
function hit(announcer) {
  announcer.handle('hit', 'cycle');
  announcer.handle('toast', HIT_TOAST);
}

test('a hit is read out in full before the mess shutting, however close they are', (t) => {
  const { announcer, writes, heard, wait } = setup(t);
  for (const gap of [0, 50, 500, 2000]) {
    writes.length = 0;
    hit(announcer);
    wait(gap);
    announcer.handle('toast', SHUT_TOAST);
    wait(2900 - gap);
    assert.deepEqual(writes, ['', HIT], `nothing cuts in on the hit, ${gap} ms apart`);
    wait(5000);
    assert.deepEqual(heard(), [HIT, SHUT], `both are said, ${gap} ms apart`);
  }
});

test('a hit goes first when the mess shut just before it', (t) => {
  const { announcer, heard, wait } = setup(t);
  announcer.handle('toast', SHUT_TOAST);
  hit(announcer);
  wait(8000);
  assert.deepEqual(heard(), [HIT, SHUT]);
});

test('a real hit in the same moment as the mess shutting is heard', (t) => {
  const { game, toasts, heard, run } = setupGame(t);
  const { player, level } = game.state;
  game.start();
  run(CLOSES_IN.early - 0.5);
  toasts.length = 0;
  const before = heard().length;
  level.lanes[player.row].ents = [{ x: player.col, len: 1, phase: 0, look: 0 }];
  Object.assign(level.lanes[player.row], { kind: 'cycle', speed: 0, dir: 1 });
  game.state.clock = level.closesAt; // the next step shuts the mess and hits
  run(1 / 60);
  level.lanes[player.row].ents = [];
  const [shut, knocked] = toasts.map(words);
  assert.match(knocked, /Back to LHC/);
  run(8);
  assert.deepEqual(heard().slice(before), [knocked, shut]);
});

test('after a hit, the rest is one message, without an old countdown or old news', (t) => {
  const { announcer, heard, wait } = setup(t);
  hit(announcer);
  wait(300);
  announcer.handle('soon', 5);
  announcer.handle('toast', SHUT_TOAST);
  announcer.handle('snack', { kind: 'samosa', points: 50 });
  announcer.handle('area', 'mgcl');
  wait(8000);
  assert.deepEqual(heard(), [HIT, `${SHUT} Samosa. 50 points.`, 'MGCL']);

  hit(announcer);
  wait(300);
  announcer.handle('toast', SHUT_TOAST);
  announcer.handle('arrive', { place: 'canteen', menu: 'Maggi' });
  wait(8000);
  assert.deepEqual(heard().slice(3), [HIT, 'Canteen reached. Dinner: Maggi.']);
});

test('a second hit keeps what was waiting behind the first', (t) => {
  const { announcer, heard, wait } = setup(t);
  hit(announcer);
  wait(1000);
  announcer.handle('toast', SHUT_TOAST);
  wait(1500);
  hit(announcer);
  wait(8000);
  assert.deepEqual(heard(), [HIT, HIT, SHUT]);
});

test('a second hit replaces the first, and a new run drops what was waiting', (t) => {
  const { announcer, heard, wait } = setup(t);
  hit(announcer);
  wait(2500);
  announcer.handle('hit', 'dog');
  announcer.handle('toast', [{ id: 'hit.dogAsleep', roll: 0.5 }, { id: 'back', place: 'lhc' }]);
  wait(300);
  announcer.handle('toast', SHUT_TOAST);
  announcer.handle('restart');
  wait(8000);
  assert.deepEqual(heard(), [HIT, 'Never wake a sleeping dog. Back to LHC.']);
});

test('the hit that ends a run has no toast, so the next toast is an ordinary one', (t) => {
  const { announcer, heard, wait } = setup(t);
  announcer.handle('hit', 'cycle');
  announcer.handle('over', {});
  announcer.handle('restart');
  announcer.handle('toast', SHUT_TOAST);
  wait(500);
  announcer.handle('snack', { kind: 'chai' });
  wait(500);
  assert.deepEqual(heard(), [SHUT, 'Chai.'], 'not held back as if it were a hit');
});

test('a quick first step on a new day does not drop its announcement', (t) => {
  const { game, heard, clear, run, walk } = setupGame(t);
  walk(() => game.state.mode === 'won');
  run(WIN_PAUSE);
  assert.equal(game.state.day, 2);
  clear();
  game.move(0, -1); // a real step, well inside the 100 ms the message waits
  run(1);
  assert.ok(heard().some((message) => message.startsWith('Day 2.')));
});

test('walking into a tree never takes the place of another message', (t) => {
  const { game, heard, run } = setupGame(t);
  game.move(0, -1); // a real step starts day 1 and queues its announcement
  game.state.player.hop = 1; // let the test make the next input immediately
  const { level, player } = game.state;
  level.lanes[player.row - 1].trees = [player.col];
  game.move(0, -1); // the student bumps, but the day announcement stays queued
  run(1);
  assert.deepEqual(heard(), [`Day 1. ${level.bhawan} mess. ${CLOSES_IN.early} seconds.`]);
});

test('walking into a tree is read out, but not while a hit is', (t) => {
  const { announcer, heard, wait } = setup(t);
  const bump = [{ id: 'bump.tree', roll: 0 }];
  const tree = words(bump);
  announcer.handle('toast', bump);
  wait(3000);
  assert.deepEqual(heard(), [tree]);

  hit(announcer);
  wait(2000);
  announcer.handle('bump', 'tree');
  announcer.handle('toast', bump);
  wait(8000);
  assert.deepEqual(heard(), [tree, HIT], 'old news by the time the hit is read');

  announcer.handle('toast', bump);
  hit(announcer);
  wait(8000);
  assert.deepEqual(heard(), [tree, HIT, HIT], 'a hit just after it wins');
});

test('nothing is written after it stops', (t) => {
  const { announcer, heard, wait } = setup(t);
  announcer.handle('toast', SHUT_TOAST);
  announcer.handle('area', 'mgcl');
  announcer.stop();
  wait(5000);
  assert.deepEqual(heard(), []);
});

test('the day the mess starts shutting sooner is one message, and the toast still shows', (t) => {
  const { game, toasts, heard, clear, run, walk } = setupGame(t);
  walk(() => game.state.mode === 'won');
  run(WIN_PAUSE);
  assert.equal(game.state.day, 2);
  clear();
  walk(() => game.state.mode === 'won');
  run(WIN_PAUSE - 0.5);
  const before = heard().length;
  run(1);
  assert.equal(game.state.day, 3);
  assert.deepEqual(heard().slice(before), [`Day 3. ${game.state.level.bhawan} mess. Now only ${CLOSES_IN.later} seconds.`]);
  assert.match(words(toasts.at(-1)), /From today the mess shuts after/);
});

test('messages are short and start with what matters', () => {
  assert.equal(phrase('area', 'road'), 'Main road');
  assert.equal(phrase('area', 'lbs'), 'LBS ground');
  assert.equal(phrase('soon', 5), '5 seconds left.');
  assert.equal(phrase('snack', { kind: 'samosa', points: 70 }), 'Samosa. 70 points.');
  assert.equal(phrase('snack', { kind: 'chai', seconds: 6 }), 'Chai. 6 more seconds.');
  assert.equal(phrase('snack', { kind: 'chai' }), 'Chai.');
  assert.equal(phrase('snack', { kind: 'life', lives: 3 }), 'Extra life. 3 lives.');
  assert.equal(phrase('snack', { kind: 'life', points: 100 }), 'Extra life. 100 points.');
  assert.equal(phrase('arrive', { place: 'mess', menu: 'rajma chawal' }), 'Mess reached. Dinner: rajma chawal.');
  assert.equal(phrase('arrive', { place: 'canteen', menu: 'Maggi' }), 'Canteen reached. Dinner: Maggi.');
  assert.equal(phrase('day', { day: 2, bhawan: 'Cautley', closesAt: 15, sooner: false }), 'Day 2. Cautley mess. 15 seconds.');
  assert.equal(phrase('pause'), '');
  assert.equal(phrase('countdown', 3), 'Carrying on in 3 seconds.');
  assert.equal(phrase('countdown', 2), '', 'only the start of the countdown is read out');
  assert.equal(phrase('resume'), 'Go! The game has carried on.');
});

test('the countdown is big, hidden from screen readers, and still under reduced motion', () => {
  const root = { innerHTML: '', querySelector: () => null };
  createView(root);
  assert.match(root.innerHTML, /<p class="count" data-el="count" aria-hidden="true" hidden>/);
  const css = root.innerHTML.match(/<style>([^]*)<\/style>/)[1];
  assert.match(css, /\.count\{[^}]*font:900 clamp\(72px/);
  const reduced = css.match(/@media \(prefers-reduced-motion:reduce\)\{(.*)\}/)[1];
  assert.match(reduced, /\.count\.a,\.count\.b\{animation:none\}/);
});

test('the board has one live region, and it is not the visible toast', () => {
  const root = { innerHTML: '', querySelector: () => null };
  createView(root);
  const live = root.innerHTML.match(/<[^>]*(aria-live|role="(status|alert|log)")[^>]*>/g);
  assert.equal(live.length, 1);
  assert.match(live[0], /data-el="live"/);
  assert.match(live[0], /aria-live="polite"/);
  assert.match(root.innerHTML, /<button [^>]*data-el="copy"/);
});
