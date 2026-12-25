import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, playerPosition } from '../src/game/game.js';
import { COLS, SAFE_TIME, WIN_PAUSE } from '../src/game/config.js';
import { createRenderer } from '../src/render.js';
import { dinnerPosition, dinnerSpot } from '../src/sprites/meal.js';

function board(t, reduced) {
  const transforms = [];
  const ctx = new Proxy({
    setTransform(a, b, c, d, x, y) { transforms.push({ x, y }); },
  }, {
    get: (obj, key) => obj[key] ?? (() => ({ addColorStop() {}, width: 32 })),
  });
  const canvas = { getContext: () => ctx };
  globalThis.document = { createElement: () => canvas };
  // The first step shows the day banner, which reads --accent from the page.
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
  t.after(() => {
    delete globalThis.document;
    delete globalThis.getComputedStyle;
  });

  const renderer = createRenderer(canvas);
  renderer.setKeepOut([{ x: 130, y: 48, w: 180, h: 32 }]);
  let width;
  return (state, nextWidth) => {
    if (width !== nextWidth) {
      width = nextWidth;
      renderer.resize({ width, height: 480, dpr: 1 });
    }
    transforms.length = 0;
    renderer.draw(state, reduced);
    return transforms[1];
  };
}

for (const reduced of [false, true]) {
  test(`dinner stays below the HUD from either edge and across resizes (reduced motion: ${reduced})`, (t) => {
    const draw = board(t, reduced);
    for (const closed of [false, true]) {
      for (const col of [0, COLS - 1]) {
        const game = createGame({ seed: 7 });
        const { state } = game;
        state.level.closed = closed;
        Object.assign(state.player, { row: 1, col });
        draw(state, 320);
        game.move(0, -1);
        const spot = dinnerSpot(COLS, state.meal.place);
        for (let tick = 0; tick <= 60; tick++) {
          const width = (tick >= 12 && tick < 20) || tick >= 50 ? 510 : 320;
          const { x, y } = draw(state, width);
          const pos = playerPosition(state.player);
          const from = { x: pos.col + 0.5, y: pos.row + 0.5 };
          const student = dinnerPosition(spot, from, WIN_PAUSE - state.wait, reduced);
          const center = x + student.x * 34;
          assert.ok(center >= 16 && center <= width - 16);
          assert.ok(y >= 80 && y + (spot.tableY + 0.5) * 34 <= 480);
          if (width === 510) assert.ok(x === 0);
          if (student.seated) {
            assert.ok(center - 0.95 * 34 >= 32, 'room for the bonus');
            assert.ok(center + 0.85 * 34 <= width, 'room for the table');
          }
          game.step(1 / 60);
        }
      }
    }
  });

  // The hit is past LBS ground, so the student gets up on the checkpoint, and
  // the first frame shows them there as if the day had started on that tile.
  test(`the first playable frame after a hit shows the checkpoint at 30, 60 and 120 Hz (reduced motion: ${reduced})`, (t) => {
    const draw = board(t, reduced);
    const fresh = board(t, reduced);
    for (const width of [320, 510]) {
      for (const hz of [30, 60, 120]) {
        const game = createGame({ seed: 7 });
        const { state } = game;
        const start = draw(state, width);
        let view;
        const moves = 'UUUUULUUUUUUUUUUULUULUULUU';
        for (let tick = 1; tick <= 406; tick++) {
          const move = moves[(tick - 1) / 10];
          if (move) game.move(...(move === 'U' ? [0, -1] : [-1, 0]));
          game.step(1 / 60);
          if (tick === 358) assert.equal(state.hurtAt.row, 2);
          if (tick < 350 || (hz === 30 && tick % 2)) continue;
          view = draw(state, width);
          if (tick === 404) assert.ok(view.y > start.y, 'still at the gate');
          if (hz === 120 && tick < 406) draw(state, width);
        }
        const { col, row } = state.checkpoint;
        assert.deepEqual([state.player.col, state.player.row], [col, row]);
        assert.equal(state.safe, SAFE_TIME);
        const there = createGame({ seed: 7 }).state;
        Object.assign(there.player, { col, row, fromCol: col, fromRow: row });
        assert.deepEqual(view, fresh(there, width));
      }
    }
  });
}

test('the camera closes the same distance in 100 ms at each refresh rate', (t) => {
  const draw = board(t, false);
  const offsets = [30, 60, 120].map((hz) => {
    const { state } = createGame({ seed: 7 });
    draw(state, 320);
    state.player.row = 2;
    let view;
    for (let frame = 1; frame <= hz / 10; frame++) {
      state.clock = Math.floor(frame * 60 / hz) / 60;
      view = draw(state, 320);
    }
    return view.y;
  });
  assert.ok(offsets[0] > -370 && offsets[0] < 0);
  assert.ok(Math.max(...offsets) - Math.min(...offsets) < 1e-6);
});
