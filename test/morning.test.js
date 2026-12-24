import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { generateDay } from '../src/game/level.js';
import { LIVES, ROWS, DINNER, MORNING_EVERY, WIN_PAUSE, CANTEEN as BILL } from '../src/game/config.js';
import { BREAKFAST, CANTEEN } from '../src/data/menus.js';
import { KINDS } from '../src/game/kinds.js';
import en from '../src/i18n/en.js';
import { createAnnouncer, phrase } from '../src/ui/announcer.js';
import { t } from '../src/i18n/t.js';
import { gameFor } from './solver.js';

const FRAME = 1 / 60;

function run(game, seconds) {
  for (let i = 0; i < Math.round(seconds / FRAME); i++) game.step(FRAME);
}

// Ends the run the student is on, as if they had just finished eating.
function finish(game) {
  Object.assign(game.state, { mode: 'won', wait: 0 });
  game.step(FRAME);
}

// Walks to the top of a board with nothing on it.
function walkUp(game) {
  for (const lane of game.state.level.lanes) for (const key of ['ents', 'snacks', 'trees', 'blocks']) if (lane[key]) lane[key] = [];
  for (let i = 0; i < ROWS - 1; i++) {
    game.move(0, -1);
    run(game, 0.15);
  }
}

test('a breakfast run comes after every third dinner, and day numbers carry on', () => {
  const game = createGame({ seed: 5 });
  const runs = [];
  for (let i = 0; i < 12; i++) {
    runs.push(`${game.state.day}${game.state.level.morning ? ' morning' : ''}`);
    finish(game);
  }
  assert.equal(MORNING_EVERY, 3);
  assert.deepEqual(runs, ['1', '2', '3', '3 morning', '4', '5', '6', '6 morning', '7', '8', '9', '9 morning']);
});

test('the same seed gives the same morning, unlike the dinner before it', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const morning = gameFor(3, seed, true).state.level;
    assert.deepEqual(morning, gameFor(3, seed, true).state.level);
    assert.deepEqual(morning, generateDay(3, seed, true));
    const dinner = generateDay(3, seed);
    assert.notDeepEqual(morning.lanes, dinner.lanes);
    assert.equal(morning.bhawan, dinner.bhawan, 'breakfast is at the same mess');
    assert.notDeepEqual(morning.lanes, generateDay(6, seed, true).lanes);
  }
});

test("day 4's dinner is the same with and without the morning before it", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const day4 = (withMorning) => {
      const events = [];
      const game = createGame({ seed, day: 3, onEvent: (type, data) => events.push([type, structuredClone(data)]) });
      run(game, 1); // some of the shared random numbers are used up
      if (withMorning) {
        finish(game);
        assert.equal(game.state.level.morning, true);
        // Play it, with time for dogs to wake up and things to hit.
        for (let i = 0; i < 900; i++) {
          game.state.lives = LIVES;
          if (i % 12 === 0) game.move(0, i % 60 ? -1 : 1);
          game.step(FRAME);
        }
        // No one can finish lying flat, and a bump toast holds back the next one.
        // And no dog wakes in the step that ends it.
        for (const lane of game.state.level.lanes) delete lane.nap;
        Object.assign(game.state, { hurt: 0, hurtAt: null, bumpWait: 0, score: 0 });
      }
      game.state.level.morning = true;
      events.length = 0;
      finish(game);
      assert.equal(game.state.day, 4);
      const layout = structuredClone(game.state.level);
      assert.deepEqual(layout, generateDay(4, seed));
      // And it plays the same: naps and the lines picked for hits too.
      game.state.lives = LIVES;
      for (let i = 0; i < 600; i++) {
        if (i % 12 === 0) game.move(0, -1);
        game.step(FRAME);
      }
      return { events, level: structuredClone(game.state.level) };
    };
    assert.deepEqual(day4(true), day4(false), `seed ${seed}`);
  }
});

test('mornings are always clear, and the night events stay on their days', () => {
  for (let seed = 1; seed <= 200; seed++) {
    for (const day of [3, 6, 9]) {
      const level = generateDay(day, seed, true);
      assert.equal(level.night, null);
      assert.equal(level.storm, undefined);
      assert.ok(level.lanes.every((lane) => !lane.puddles && lane.kind !== 'crowd'));
    }
  }
});

test('breakfast has the clock, scoring and lives of that dinner', () => {
  const game = gameFor(3, 5, true);
  assert.equal(game.state.level.closesAt, generateDay(3, 5).closesAt);
  game.state.lives = 2;
  walkUp(game);
  assert.equal(game.state.meal.place, 'mess');
  assert.ok(game.state.meal.bonus > DINNER.mess);
  run(game, WIN_PAUSE + 0.1);
  assert.equal(game.state.day, 4);
  assert.ok(!game.state.level.morning);
  assert.equal(game.state.lives, 2, 'lives carry over');
});

test('too late for breakfast, the canteen is open, and the next day still comes', () => {
  const game = gameFor(3, 5, true);
  game.state.level.lanes.forEach((lane) => lane.ents && (lane.ents = []));
  game.start();
  run(game, game.state.level.closesAt + 0.1);
  assert.equal(game.state.level.closed, true);
  walkUp(game);
  const { meal, level, score } = game.state;
  assert.equal(meal.place, 'canteen');
  // The same bill as at dinner, and never more than the student has.
  const bill = Math.round(BILL.bill + (meal.time - level.closesAt) * BILL.perSecond);
  assert.equal(-meal.bonus, Math.min(bill, score - meal.bonus));
  assert.ok(meal.bonus < 0);
  assert.ok(CANTEEN.some((dish) => dish.name === meal.menu));
  run(game, WIN_PAUSE + 0.1);
  assert.equal(game.state.day, 4);
});

test('when the canteen shuts in the morning, breakfast is missed, not a night', () => {
  const toasts = [];
  const game = createGame({ seed: 5, day: 3, onEvent: (type, data) => type === 'toast' && toasts.push(data) });
  finish(game); // dinner is over: the breakfast run starts
  assert.ok(game.state.level.morning);
  game.state.level.lanes.forEach((lane) => lane.ents && (lane.ents = []));
  game.start();
  run(game, game.state.level.closesAt + BILL.opensFor + 0.1);
  assert.deepEqual([game.state.day, Boolean(game.state.level.morning), game.state.lives], [4, false, LIVES - 1]);
  assert.equal(toasts.at(-1)[0].id, 'hungryMorning');
  assert.equal(t(toasts.at(-1)[0]), 'The canteen shut. No breakfast today.');
});

test('running again after a morning starts from day 1 with the dinner numbers', () => {
  const again = (morning, seed) => {
    const game = gameFor(3, 5, morning);
    if (morning) run(game, 20);
    game.restart(seed);
    run(game, 5);
    assert.equal(game.state.day, 1);
    assert.ok(!game.state.level.morning);
    return structuredClone(game.state.level);
  };
  assert.deepEqual(again(true), again(false));
  assert.deepEqual(again(true, 99), again(false, 99));
});

test('the banner, the toast and screen readers say when a morning starts', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const writes = [];
  const toasts = [];
  const announcer = createAnnouncer((text) => text && writes.push(text));
  const game = createGame({
    seed: 5,
    day: 3,
    onEvent(type, data) {
      announcer.handle(type, data);
      if (type === 'toast') toasts.push(t(data));
    },
  });
  finish(game);
  context.mock.timers.tick(1000);
  const { bhawan } = game.state.level;
  assert.equal(t(game.state.banner.says), `Day 3: ${bhawan} mess. Breakfast run!`);
  assert.equal(toasts.length, 1);
  assert.ok(en['joke.morning'].some((joke) => toasts[0] === `Breakfast run! ${joke}`), toasts[0]);
  assert.deepEqual(writes, [`Day 3. ${bhawan} mess. Breakfast run! 10 seconds.`]);
});

test('only cycles, e-rickshaws and e-buggies are on the roads in the morning', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 50; seed++) {
    for (const lane of generateDay(12, seed, true).lanes) {
      if (lane.type === 'road') for (const e of lane.ents) seen.add(e.kind || lane.kind);
    }
  }
  assert.deepEqual([...seen].sort(), ['buggy', 'cycle', 'rickshaw']);
});

test('the mess serves breakfast in the morning, and screen readers call it that', () => {
  const served = new Set();
  for (let seed = 1; seed <= 50; seed++) served.add(generateDay(3, seed, true).menu);
  assert.deepEqual([...served].sort(), BREAKFAST.map((dish) => dish.name).sort());

  const game = gameFor(3, 5, true);
  walkUp(game);
  const { meal } = game.state;
  assert.equal(phrase('arrive', meal), `Mess reached. Breakfast: ${meal.menu}.`);
  assert.equal(phrase('arrive', { ...meal, place: 'canteen', menu: 'Maggi', bonus: -40 }), 'Canteen reached. Breakfast: Maggi. Bill: 40 points.');
});

test('nothing that hits you in the morning talks about the night', () => {
  const hits = (morning) => Object.keys(KINDS).filter((k) => KINDS[k].from === 1).flatMap((kind) => {
    const lines = [];
    for (let seed = 1; seed <= 30; seed++) {
      const toasts = [];
      const game = gameFor(3, seed, morning, (type, data) => type === 'toast' && toasts.push(data));
      for (const lane of game.state.level.lanes) if (lane.ents) lane.ents = [];
      const lane = game.state.level.lanes[game.state.player.row - 1];
      Object.assign(lane, { kind, speed: 0, dir: 1, blocks: [], trees: [], ents: [{ x: 0, len: 15, phase: 0, look: 0 }] });
      game.move(0, -1);
      run(game, 0.2);
      // A monkey may take the ID card instead: 'hit.monkeyCard'.
      const hit = toasts.map((news) => news[0]).find(({ id }) => id.startsWith(`hit.${kind}`));
      assert.ok(hit, `${kind} never hit`);
      lines.push(t(hit));
    }
    return lines;
  });
  assert.doesNotMatch(hits(true).join('\n'), /pm|evening|night|dinner|undefined/i);
  assert.match(hits(true).join('\n'), /9 am/);
  assert.match(hits(false).join('\n'), /9 pm/);
});
