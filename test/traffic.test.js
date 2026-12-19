import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { START } from '../src/game/config.js';
import { SPAN } from '../src/game/level.js';

function road(dir, gap, speed = 2) {
  const x = dir > 0 ? START.col + 0.3 - gap - 1 : START.col + 0.7 + gap;
  return { type: 'road', kind: 'cycle', dir, speed, ents: [{ x, len: 1, phase: 0 }] };
}

function trafficGame() {
  const warnings = [];
  const game = createGame({
    onEvent(type, data) {
      if (type === 'traffic') warnings.push(data);
    },
  });
  return { game, warnings };
}

for (const dir of [1, -1]) {
  test(`traffic from the ${dir > 0 ? 'left' : 'right'} warns 0.7 seconds before impact`, () => {
    const { game, warnings } = trafficGame();
    const s = game.state;
    s.level.lanes[START.row] = road(dir, 2);
    game.start();
    const tick = () => game.step(1 / 60);
    for (let i = 0; i < 17; i++) tick();
    assert.equal(warnings.length, 0);
    tick();
    tick();
    assert.equal(warnings.length, 1);
    const [warning] = warnings;
    assert.equal(warning.dir, dir);
    assert.equal(warning.row, START.row);
    assert.ok(warning.seconds > 0.68 && warning.seconds <= 0.7);
    assert.ok(s.fx.some(f => f.type === 'traffic' && f.dir === dir));
    for (let i = 0; i < 42; i++) tick();
    assert.equal(s.hurtAt.row, START.row);
    assert.equal(warnings.length, 1);
  });
}

test('the earliest arrival across both rows wins, including a buggy in a rickshaw lane', () => {
  const { game, warnings } = trafficGame();
  const { lanes } = game.state.level;
  lanes[START.row] = road(1, 1.2);
  const ahead = road(-1, 0.6);
  ahead.kind = 'rickshaw';
  Object.assign(ahead.ents[0], { kind: 'buggy', len: 2.6 });
  lanes[START.row - 1] = ahead;
  lanes[START.row - 2] = road(1, 0.2);
  game.start();
  game.step(1 / 60);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].kind, 'buggy');
  assert.equal(warnings[0].row, START.row - 1);
  assert.equal(warnings[0].dir, -1);
});

test('a warning before the wrap counts for that pass, even after stepping into the lane', () => {
  const { game, warnings } = trafficGame();
  const s = game.state;
  s.player.col = s.player.fromCol = 0;
  const lane = road(1, 0, 5);
  lane.kind = 'scooter';
  lane.ents[0].x = SPAN - 3;
  s.level.lanes[START.row - 1] = lane;
  game.start();
  game.step(1 / 60);
  assert.equal(warnings[0].kind, 'scooter');
  for (let i = 0; i < 10; i++) game.step(1 / 60);
  assert.ok(lane.ents[0].x < 0);
  game.move(0, -1);
  for (let i = 0; i < 8; i++) game.step(1 / 60);
  assert.equal(warnings.length, 1);
  game.move(0, 1);
  for (let i = 0; i < 60 * SPAN / lane.speed; i++) game.step(1 / 60);
  assert.equal(warnings.length, 2);
});

test('no warnings while waiting, paused or when traffic is moving away', () => {
  const { game, warnings } = trafficGame();
  const { lanes } = game.state.level;
  lanes[START.row - 1] = road(-1, 1);
  game.step(1 / 60);
  game.start();
  game.pause();
  game.step(1 / 60);
  lanes[START.row - 1] = road(-1, -2);
  game.resume();
  game.step(1 / 60);
  assert.equal(warnings.length, 0);
});
