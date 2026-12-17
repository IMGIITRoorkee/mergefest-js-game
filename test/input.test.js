import test from 'node:test';
import assert from 'node:assert/strict';
import { bindInput } from '../src/engine/input.js';
import { createGame } from '../src/game/game.js';
import { ROWS } from '../src/game/config.js';

// A bound input with a fake window and board, and a log of what it told the game.
function setup(t, extra = {}) {
  globalThis.window = new EventTarget();
  const log = [];
  const unbind = bindInput({
    surface: new EventTarget(),
    onMove: (dc, dr) => log.push(['move', dc, dr]),
    onHold: (dc, dr) => log.push(dc === null ? ['hold', null] : ['hold', dc, dr]),
    onPause: () => log.push(['pause']),
    ...extra,
  });
  t.after(() => {
    unbind();
    delete globalThis.window;
  });
  return { log, unbind };
}

function key(type, code, props = {}) {
  const e = new Event(type, { cancelable: true });
  const { target, ...rest } = props;
  Object.assign(e, { code, repeat: false, altKey: false, ctrlKey: false, metaKey: false }, rest);
  if (target) Object.defineProperty(e, 'target', { value: target }); // the real one is read-only
  window.dispatchEvent(e);
  return e;
}
const down = (code, props) => key('keydown', code, props);
const up = (code, props) => key('keyup', code, props);

test('a press moves at once and holds; letting go stops', (t) => {
  const { log } = setup(t);
  assert.equal(down('ArrowUp').defaultPrevented, true);
  up('ArrowUp');
  assert.deepEqual(log, [['move', 0, -1], ['hold', 0, -1], ['hold', null]]);
});

test('every direction key works for holding, arrows and WASD', (t) => {
  const { log } = setup(t);
  const keys = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
  for (const [code, [dc, dr]] of Object.entries(keys)) {
    log.length = 0;
    down(code);
    up(code);
    assert.deepEqual(log, [['move', dc, dr], ['hold', dc, dr], ['hold', null]], code);
  }
});

test('key repeat is ignored: no extra moves and no extra holds', (t) => {
  const { log } = setup(t);
  down('ArrowUp');
  for (let i = 0; i < 20; i++) down('ArrowUp', { repeat: true });
  assert.deepEqual(log, [['move', 0, -1], ['hold', 0, -1]]);
  assert.equal(down('ArrowUp', { repeat: true }).defaultPrevented, true, 'the page still does not scroll');
});

test('with two keys the newest wins, and letting it go brings the other back', (t) => {
  const { log } = setup(t);
  down('ArrowUp');
  down('ArrowRight');
  up('ArrowRight');
  up('ArrowUp');
  assert.deepEqual(log, [
    ['move', 0, -1], ['hold', 0, -1],
    ['move', 1, 0], ['hold', 1, 0],
    ['hold', 0, -1],
    ['hold', null],
  ]);
});

test('letting go of the older of two keys changes nothing', (t) => {
  const { log } = setup(t);
  down('ArrowUp');
  down('ArrowRight');
  log.length = 0;
  up('ArrowUp');
  assert.deepEqual(log, []);
  up('ArrowRight');
  assert.deepEqual(log, [['hold', null]]);
});

test('three keys fall back in order', (t) => {
  const { log } = setup(t);
  down('ArrowUp');
  down('ArrowRight');
  down('ArrowDown');
  log.length = 0;
  up('ArrowDown');
  up('ArrowRight');
  up('ArrowUp');
  assert.deepEqual(log, [['hold', 1, 0], ['hold', 0, -1], ['hold', null]]);
});

test('two keys for the same way are one hold: no restart, and it ends with the last one', (t) => {
  const { log } = setup(t);
  down('ArrowUp');
  down('KeyW'); // a press of its own, so a step, but the same way is still held
  assert.deepEqual(log, [['move', 0, -1], ['hold', 0, -1], ['move', 0, -1]]);
  log.length = 0;
  up('ArrowUp');
  assert.deepEqual(log, [], 'W is still down');
  up('KeyW');
  assert.deepEqual(log, [['hold', null]]);
});

test('a key whose keyup was missed and is pressed again is not counted twice', (t) => {
  const { log } = setup(t);
  down('ArrowUp');
  down('ArrowUp'); // a new press, not a repeat
  up('ArrowUp');
  assert.deepEqual(log.filter((l) => l[0] === 'hold'), [['hold', 0, -1], ['hold', null]]);
});

test('the newest key is the one that last went down, even if it was down before', (t) => {
  const { log } = setup(t);
  down('ArrowUp');
  down('ArrowRight');
  down('ArrowUp'); // up again, a missed keyup: now newest
  log.length = 0;
  up('ArrowUp');
  assert.deepEqual(log, [['hold', 1, 0]]);
});

test('a key is let go even with a modifier down or while typing elsewhere', (t) => {
  const { log } = setup(t);
  down('ArrowUp');
  up('ArrowUp', { ctrlKey: true, target: { tagName: 'INPUT' } });
  assert.deepEqual(log.at(-1), ['hold', null]);
});

test('a press with a modifier or while typing is ignored, and the page keeps the key', (t) => {
  const { log } = setup(t);
  assert.equal(down('ArrowUp', { ctrlKey: true }).defaultPrevented, false);
  assert.equal(down('ArrowUp', { altKey: true }).defaultPrevented, false);
  assert.equal(down('ArrowUp', { metaKey: true }).defaultPrevented, false);
  assert.equal(down('ArrowUp', { target: { tagName: 'TEXTAREA' } }).defaultPrevented, false);
  assert.equal(down('ArrowUp', { target: { isContentEditable: true } }).defaultPrevented, false);
  assert.deepEqual(log, []);
  up('ArrowUp');
  assert.deepEqual(log, [], 'and a keyup for a key never pressed is nothing');
});

test('other keys do not hold, and P and Esc still pause', (t) => {
  const { log } = setup(t);
  down('KeyX');
  up('KeyX');
  down('KeyP');
  up('KeyP');
  down('Escape');
  up('Escape');
  assert.deepEqual(log, [['pause'], ['pause']]);
});

test('losing focus lets go of every key, once', (t) => {
  const { log } = setup(t);
  down('ArrowUp');
  down('ArrowLeft');
  log.length = 0;
  window.dispatchEvent(new Event('blur'));
  assert.deepEqual(log, [['hold', null]]);
  up('ArrowUp'); // let go in another window: this one never hears it, or hears it late
  up('ArrowLeft');
  window.dispatchEvent(new Event('blur'));
  assert.deepEqual(log, [['hold', null]]);
  down('ArrowUp');
  assert.deepEqual(log.slice(1), [['move', 0, -1], ['hold', 0, -1]], 'and a new press holds as new');
});

test('unbinding lets go and removes every listener', (t) => {
  const { log, unbind } = setup(t);
  down('ArrowUp');
  unbind();
  assert.deepEqual(log.at(-1), ['hold', null]);
  log.length = 0;
  down('ArrowUp');
  down('KeyP');
  up('ArrowUp');
  window.dispatchEvent(new Event('blur'));
  assert.deepEqual(log, []);
});

test('unbinding with nothing held says nothing', (t) => {
  const { log, unbind } = setup(t);
  unbind();
  assert.deepEqual(log, []);
});

test('onHold is optional', (t) => {
  const { log } = setup(t, { onHold: undefined });
  down('ArrowUp');
  up('ArrowUp');
  assert.deepEqual(log, [['move', 0, -1]]);
});

test('the real game: holding a key walks at the game pace, and releasing stops', (t) => {
  const game = createGame({ seed: 5 });
  for (const lane of game.state.level.lanes) {
    for (const k of ['ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[k]) lane[k] = [];
  }
  setup(t, { onMove: (dc, dr) => game.move(dc, dr), onHold: (dc, dr) => game.hold(dc, dr) });
  const run = (seconds) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.step(1 / 60);
  };
  down('ArrowUp');
  for (let i = 0; i < 50; i++) down('ArrowUp', { repeat: true }); // a fast keyboard repeats as it likes
  run(1.05);
  assert.equal(game.state.player.row, ROWS - 7);
  up('ArrowUp');
  run(2);
  assert.equal(game.state.player.row, ROWS - 7, 'let go, so it stops');
});

test('the real game: a tap is one step, and tapping quickly is as fast as before', (t) => {
  const game = createGame({ seed: 5 });
  for (const lane of game.state.level.lanes) {
    for (const k of ['ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[k]) lane[k] = [];
  }
  setup(t, { onMove: (dc, dr) => game.move(dc, dr), onHold: (dc, dr) => game.hold(dc, dr) });
  down('ArrowUp');
  up('ArrowUp');
  for (let i = 0; i < 120; i++) game.step(1 / 60);
  assert.equal(game.state.player.row, ROWS - 2);
  for (let tap = 0; tap < 5; tap++) {
    down('ArrowUp');
    up('ArrowUp');
    for (let i = 0; i < 7; i++) game.step(1 / 60); // a tap every 0.117 s, faster than the held pace
  }
  assert.equal(game.state.player.row, ROWS - 7, 'five taps, five steps');
});
