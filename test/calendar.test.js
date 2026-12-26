import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarNight } from '../src/data/calendar.js';
import { calendarEvent, calendarWords } from '../src/calendar.js';
import { runOptions, dailySeed } from '../src/game/daily.js';
import { generateDay } from '../src/game/level.js';
import { createGame } from '../src/game/game.js';
import { solveDay } from './solver.js';
import hi from '../src/i18n/hi.js';

const dates = { diwali: '2026-11-08', endsem: '2026-11-13', winter: '2026-12-05' };

test('calendar nights use the published inclusive date ranges', () => {
  for (const [date, night] of [
    ['2026-05-01', null], ['2026-05-02', 'endsem'], ['2026-05-11', 'endsem'], ['2026-05-12', null],
    ['2026-11-07', null], ['2026-11-08', 'diwali'], ['2026-11-09', null],
    ['2026-11-12', null], ['2026-11-13', 'endsem'], ['2026-11-24', 'endsem'], ['2026-11-25', null],
    ['2026-12-04', null], ['2026-12-05', 'winter'], ['2027-01-06', 'winter'], ['2027-01-07', null],
    ['2027-05-03', 'endsem'], ['2027-05-12', 'endsem'], ['2027-05-13', null], ['2028-11-08', null],
  ]) assert.equal(calendarNight(date), night, date);
});

test('IST midnight selects the event for random and daily runs, with an explicit replay option', () => {
  const midnight = Date.parse('2026-11-07T18:30:00Z');
  for (const daily of [false, true]) {
    assert.equal(calendarNight(runOptions(0, daily, midnight - 1).date), null);
    assert.equal(calendarNight(runOptions(0, daily, midnight).date), 'diwali');
  }
  assert.deepEqual(runOptions(42, true, midnight), { seed: 42 });
  const pinned = runOptions(42, true, midnight, dates.endsem);
  assert.deepEqual(pinned, { seed: 42, date: dates.endsem });
  assert.deepEqual(runOptions(0, true, midnight, dates.winter), {
    date: dates.winter, seed: dailySeed(dates.winter), daily: true,
  });
  assert.equal(runOptions(42, false, midnight, '2026-02-30').date, undefined);
});

test('ordinary dates preserve seeded levels, special dates override even day one, and breakfast stays clear', () => {
  for (const seed of [1, 42, 2026]) for (let day = 1; day <= 15; day++) {
    assert.deepEqual(generateDay(day, seed, false, calendarEvent('2026-11-12')), generateDay(day, seed));
    for (const [night, date] of Object.entries(dates)) {
      const level = generateDay(day, seed, false, calendarEvent(date));
      if (night === 'winter' && level.night !== 'winter') {
        assert.deepEqual(level, generateDay(day, seed));
      } else assert.equal(level.night, night);
      assert.deepEqual(level, generateDay(day, seed, false, calendarEvent(date)));
      assert.deepEqual(generateDay(day, seed, true, calendarEvent(date)), generateDay(day, seed, true));
    }
  }
});

test('winter selects only some dinners without changing any other seeded night', () => {
  const calendar = calendarEvent(dates.winter);
  const seen = new Set();
  let winter = 0;
  for (let seed = 1; seed <= 40; seed++) for (let day = 1; day <= 15; day++) {
    const level = generateDay(day, seed, false, calendar);
    if (level.night === 'winter') winter++;
    else {
      seen.add(level.night);
      assert.deepEqual(level, generateDay(day, seed));
    }
  }
  assert.ok(winter > 200 && winter < 400, `winter dinners: ${winter}`);
  for (const night of [null, 'rain', 'storm', 'thomso', 'powercut', 'fog']) assert.ok(seen.has(night), night);
});

test('calendar nights change the actual hazards, announce their rules in both languages and retain the date', () => {
  const base = generateDay(1, 42);
  const diwali = generateDay(1, 42, false, calendarEvent(dates.diwali));
  const endsem = generateDay(1, 42, false, calendarEvent(dates.endsem));
  const winter = generateDay(1, 42, false, calendarEvent(dates.winter));
  base.lanes.forEach((lane, row) => {
    if (lane.nap) assert.equal(diwali.lanes[row].speed, lane.speed * 1.2);
    if (lane.kind === 'jogger') assert.equal(winter.lanes[row].ents.length, Math.ceil(lane.ents.length / 2));
  });
  const groups = endsem.lanes.find((lane) => lane.type === 'path' && lane.area === 'mgcl');
  assert.equal(groups.kind, 'crowd');
  assert.ok(groups.ents.length >= 2 && groups.ents.length <= 4);
  for (const [night, date] of Object.entries(dates)) {
    assert.ok(calendarWords[`night.${night}`] && hi[`night.${night}`]);
    const events = [];
    const game = createGame({ seed: 42, calendar: calendarEvent(date), onEvent: (type, data) => events.push([type, data]) });
    game.start();
    assert.equal(events.find(([type]) => type === 'day')[1].night, night);
    // Complete a day, then restart with an explicitly captured new date.
    Object.assign(game.state, { mode: 'won', wait: 0 });
    game.step(1 / 60);
    assert.equal(game.state.day, 2);
    assert.equal(game.state.level.night, night);
    game.restart(42, calendarEvent('2026-11-12'));
    assert.equal(game.state.level.night, null);
  }
});

for (const [night, date] of Object.entries(dates)) {
  test(`every day 1–15 on ${night} has a verified, hit-free route to the mess`, () => {
    for (const seed of [1, 42, dailySeed(date)]) for (let day = 1; day <= 15; day++) {
      const result = solveDay(day, seed, { date, verifyMargin: true });
      assert.ok(result.won, `${night}, seed ${seed}, day ${day}: ${result.failure ?? 'no route'}`);
    }
  });
}
