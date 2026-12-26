import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { REPLAY_VERSION, createRecorder, createPlayer, encodeReplay, decodeReplay } from '../src/game/replay.js';

const dt = 1 / 60;

// Recorded on seed 42; if game rules change, bump REPLAY_VERSION and update this snapshot.
const SAVED_REPLAY = 'AioAAcABwAHBAcABwAHBAcABwAHBAcABwAHBAcABwAHAB8ABwQHAAcABwQHAAcABwQHAAcABwQHAAcABwQHAAcABwQHAAcABwQHAAcABwQHAAcABwQHAAcEHwAHAAcEBwAHAAcEBwAHAAcEBwAHAAcEBwAHAAcEBwAHAAcEBwAHAAQ==';
const SAVED_END = { score: 80, day: 1, col: 14, row: 21, lives: 0 };

function play(replay) {
  const game = createGame({ seed: replay.seed });
  const player = createPlayer(replay, game);
  for (let ticks = 0; ticks < 60 * 60 && game.state.mode !== 'over'; ticks++) {
    player.step();
    game.step(dt);
  }
  const { score, day, lives, mode, player: { col, row } } = game.state;
  return { mode, score, day, col, row, lives };
}

test('recorded run with pause, countdown, and held keys replays identically', () => {
  const seed = 42;
  const game = createGame({ seed });
  const recorder = createRecorder(seed);

  function stepGame(ticks = 1) {
    for (let i = 0; i < ticks; i++) {
      recorder.step(game.state);
      game.step(dt);
    }
  }

  function doMove(dc, dr) {
    const res = game.move(dc, dr);
    if (res !== 'rejected') recorder.move(dc, dr, game.state);
    return res;
  }

  // Wait in ready mode, move, start holding, then pause with the key still held.
  stepGame(15);
  doMove(0, -1);
  recorder.hold(0, -1, game.state);
  game.hold(0, -1);
  stepGame(10);

  // Pausing stops the hold (even though state.paused is already true); keys pressed while paused or counting down must be ignored.
  game.pause();
  recorder.hold(null, undefined, game.state);
  doMove(1, 0);
  recorder.hold(1, 0, game.state);
  game.hold(1, 0);
  stepGame(20);

  game.resume();
  doMove(-1, 0); // ignored during 3-2-1 countdown
  recorder.hold(-1, 0, game.state);
  game.hold(-1, 0);
  stepGame(190); // wait out countdown

  // Resume normal walking until game over.
  for (let ticks = 0; ticks < 60 * 30 && game.state.mode !== 'over'; ticks++) {
    if (ticks % 12 === 0) {
      if (ticks % 36 === 0) {
        recorder.hold(0, -1, game.state);
        game.hold(0, -1);
      } else if (ticks % 36 === 12) {
        recorder.hold(null, undefined, game.state);
        game.hold(null);
        doMove(ticks % 24 === 0 ? 1 : -1, 0);
      } else {
        doMove(0, -1);
      }
    }
    stepGame(1);
  }
  assert.equal(game.state.mode, 'over');

  const expected = {
    mode: 'over',
    score: game.state.score,
    day: game.state.day,
    col: game.state.player.col,
    row: game.state.player.row,
    lives: game.state.lives,
  };

  const encoded = encodeReplay(recorder.data());
  assert.ok(encoded.length < 300, `expected compact URL payload, got ${encoded.length} chars`);

  const decoded = decodeReplay(encoded);
  assert.equal(decoded.error, undefined);
  assert.equal(decoded.version, REPLAY_VERSION);
  assert.deepEqual(play(decoded), expected);
});

test('saved replay matches expected outcome and fails if rules change', () => {
  const decoded = decodeReplay(SAVED_REPLAY);
  assert.equal(decoded.error, undefined);
  const result = play(decoded);
  assert.equal(result.mode, 'over');
  assert.deepEqual(
    { score: result.score, day: result.day, col: result.col, row: result.row, lives: result.lives },
    SAVED_END,
  );
});

test('replays from a different rules version are rejected as too old', () => {
  const encoded = encodeReplay({ version: REPLAY_VERSION + 1, seed: 7, events: [[0, 0]] });
  const decoded = decodeReplay(encoded);
  assert.equal(decoded.error, 'replayOld');
  assert.equal(decoded.version, REPLAY_VERSION + 1);
});

test('corrupt or empty replay strings are rejected as invalid', () => {
  assert.equal(decodeReplay('abc').error, 'replayBad');
  assert.equal(decodeReplay('!!!').error, 'replayBad');
  assert.equal(decodeReplay(encodeReplay({ version: REPLAY_VERSION, seed: 7, events: [] })).error, 'replayBad');
});

test('calendar night id is preserved across encode and decode', () => {
  for (const cal of [null, 'diwali', 'endsem', 'winter']) {
    const decoded = decodeReplay(encodeReplay({ version: REPLAY_VERSION, seed: 7, cal, events: [[0, 0]] }));
    assert.equal(decoded.cal, cal);
  }
});
