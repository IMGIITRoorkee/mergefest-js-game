import test from 'node:test';
import assert from 'node:assert/strict';
import { bindInput } from '../src/engine/input.js';
import { createGame } from '../src/game/game.js';
import { ROWS } from '../src/game/config.js';

// A bound input with a fake window and board, and a log of what it told the game.
class FakeSurface extends EventTarget {
  constructor() {
    super();
    this.activeElement = null;
    this.style = { touchAction: 'none' };
  }

  getRootNode() {
    return this;
  }

  focus() {
    this.activeElement = this;
  }

  blur() {
    this.activeElement = null;
    this.dispatchEvent(new Event('blur'));
  }
}

let binds = 0; // a test may bind more than once; the fake window goes with the last
function setup(t, extra = {}) {
  globalThis.window ??= new EventTarget();
  binds++;
  const log = [];
  const surface = new FakeSurface();
  surface.focus();
  const unbind = bindInput({
    surface,
    onMove: (dc, dr) => log.push(['move', dc, dr]),
    onHold: (dc, dr) => log.push(dc === null ? ['hold', null] : ['hold', dc, dr]),
    onPause: () => log.push(['pause']),
    ...extra,
  });
  t.after(() => {
    unbind();
    if (--binds === 0) delete globalThis.window;
  });
  return { log, unbind, surface };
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

test('optional direction buttons move once per press and stop after unbinding', (t) => {
  const button = Object.assign(new EventTarget(), { dataset: { move: '0,-1' } });
  const { log, unbind } = setup(t, { buttons: [button] });
  const click = detail => button.dispatchEvent(Object.assign(new Event('click'), { detail }));
  button.dispatchEvent(new Event('pointerdown'));
  click(1);
  assert.deepEqual(log, [['move', 0, -1]]);
  click(0);
  assert.equal(log.length, 2);
  unbind();
  button.dispatchEvent(new Event('pointerdown'));
  click(0);
  assert.equal(log.length, 2);
});

test('arrow keys do not move the player when the game is not focused', (t) => {
  const { log, surface } = setup(t);
  surface.blur();

  down('ArrowRight');
  assert.deepEqual(log, []);
});

test('clicking the game surface focuses it', (t) => {
  const { surface } = setup(t);
  surface.blur();

  pointer(surface, 'pointerdown');

  assert.equal(surface.getRootNode().activeElement, surface);
});

test('only the focused game responds when two games are present', (t) => {
  const { log: log1, surface: surface1 } = setup(t);
  const { log: log2, surface: surface2 } = setup(t);

  surface1.focus();
  surface2.blur();

  down('ArrowRight');

  assert.ok(log1.some((entry) => entry[0] === 'move'));
  assert.deepEqual(log2, []);
});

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
    for (const k of ['fielders', 'ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[k]) lane[k] = [];
    lane.match = null;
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
    for (const k of ['fielders', 'ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[k]) lane[k] = [];
    lane.match = null;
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

// ---- Touch and mouse ----

function pointer(surface, type, props = {}) {
  const e = new Event(type, { cancelable: true });
  Object.assign(e, { pointerId: 1, clientX: 100, clientY: 100, isPrimary: true, pointerType: 'touch' }, props);
  surface.dispatchEvent(e);
  return e;
}

function touchSetup(t, extra) {
  try {
    t.mock.timers.enable({ apis: ['setTimeout'] });
  } catch {
    // already on: a test that binds twice
  }
  return setup(t, extra);
}

test('a scrollable board ignores vertical drags and resting fingers but accepts a tap or sideways start', (t) => {
  const { log, surface } = touchSetup(t);
  surface.style.touchAction = 'pan-y';
  for (const clientY of [40, 160]) {
    pointer(surface, 'pointerdown');
    pointer(surface, 'pointermove', { clientY });
    pointer(surface, 'pointerup');
  }
  pointer(surface, 'pointerdown');
  t.mock.timers.tick(500);
  pointer(surface, 'pointerup');
  pointer(surface, 'pointerdown');
  pointer(surface, 'pointerup', { clientY: 40 });
  assert.deepEqual(log, []);

  pointer(surface, 'pointerdown');
  pointer(surface, 'pointerup');
  pointer(surface, 'pointerdown');
  pointer(surface, 'pointerup', { clientX: 160 });
  assert.deepEqual(log, [['move', 0, -1], ['move', 1, 0]]);
});

test('a tap is one step forward and nothing is held', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown');
  t.mock.timers.tick(100);
  pointer(surface, 'pointerup');
  t.mock.timers.tick(1000);
  assert.deepEqual(log, [['move', 0, -1]]);
});

test('a finger kept down and still walks forward until it lifts, and lifting is no extra step', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown');
  t.mock.timers.tick(299);
  assert.deepEqual(log, []);
  t.mock.timers.tick(1);
  assert.deepEqual(log, [['move', 0, -1], ['hold', 0, -1]]);
  t.mock.timers.tick(5000);
  pointer(surface, 'pointerup');
  assert.deepEqual(log.slice(2), [['hold', null]]);
});

test('swipes work as before, in every direction, and never start a hold', (t) => {
  const { log, surface } = touchSetup(t);
  const swipes = [[40, 0, [1, 0]], [-40, 0, [-1, 0]], [0, 40, [0, 1]], [0, -40, [0, -1]]];
  for (const [dx, dy, [dc, dr]] of swipes) {
    log.length = 0;
    pointer(surface, 'pointerdown');
    pointer(surface, 'pointermove', { clientX: 100 + dx, clientY: 100 + dy });
    pointer(surface, 'pointerup', { clientX: 100 + dx, clientY: 100 + dy });
    t.mock.timers.tick(1000);
    assert.deepEqual(log, [['move', dc, dr]]);
  }
});

test('moving past the swipe distance before the threshold makes it a swipe, even if held on', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown');
  pointer(surface, 'pointermove', { clientX: 140 });
  t.mock.timers.tick(2000);
  assert.deepEqual(log, [], 'no hold');
  pointer(surface, 'pointerup', { clientX: 140 });
  assert.deepEqual(log, [['move', 1, 0]]);
});

test('a finger that shakes a little still counts as still', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown');
  pointer(surface, 'pointermove', { clientX: 108, clientY: 93 });
  t.mock.timers.tick(300);
  assert.deepEqual(log, [['move', 0, -1], ['hold', 0, -1]]);
});

test('once walking has started, moving the finger does not turn it into a swipe', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown');
  t.mock.timers.tick(300);
  pointer(surface, 'pointermove', { clientX: 300, clientY: 100 });
  pointer(surface, 'pointerup', { clientX: 300, clientY: 100 });
  assert.deepEqual(log, [['move', 0, -1], ['hold', 0, -1], ['hold', null]]);
});

test('a cancelled press leaves nothing held, before or after the walking starts', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown');
  pointer(surface, 'pointercancel');
  t.mock.timers.tick(1000);
  assert.deepEqual(log, [], 'cancelled before the threshold: no walking');

  pointer(surface, 'pointerdown');
  t.mock.timers.tick(300);
  pointer(surface, 'pointercancel');
  assert.deepEqual(log, [['move', 0, -1], ['hold', 0, -1], ['hold', null]]);
  pointer(surface, 'pointerup'); // a late lift does nothing
  assert.equal(log.filter((l) => l[0] === 'hold' && l[1] === null).length, 1);
  assert.equal(log.filter((l) => l[0] === 'move').length, 1);
});

test('losing the capture, or the focus, lets go of a walk, once', (t) => {
  for (const [type, target] of [['lostpointercapture', 'surface'], ['blur', 'window']]) {
    const { log, surface } = touchSetup(t);
    pointer(surface, 'pointerdown');
    t.mock.timers.tick(300);
    (target === 'surface' ? surface : window).dispatchEvent(new Event(type));
    assert.deepEqual(log.slice(2), [['hold', null]], type);
    pointer(surface, 'pointerup'); // and the lift that follows
    (target === 'surface' ? surface : window).dispatchEvent(new Event(type));
    assert.equal(log.filter((l) => l[0] === 'hold' && l[1] === null).length, 1, type);
    assert.equal(log.filter((l) => l[0] === 'move').length, 1, type);
  }
});

test('the lift after a normal lift-and-capture-release is not counted twice', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown');
  pointer(surface, 'pointerup');
  surface.dispatchEvent(new Event('lostpointercapture')); // browsers send this after every lift
  assert.deepEqual(log, [['move', 0, -1]]);
});

test('unbinding during a press lets go of the walk and stops the timer', (t) => {
  const first = touchSetup(t);
  pointer(first.surface, 'pointerdown');
  t.mock.timers.tick(300);
  first.unbind();
  assert.deepEqual(first.log.slice(2), [['hold', null]]);

  const second = touchSetup(t);
  pointer(second.surface, 'pointerdown');
  second.unbind();
  t.mock.timers.tick(1000);
  assert.deepEqual(second.log, [], 'the timer never fires after unbinding');
  pointer(second.surface, 'pointerdown');
  assert.deepEqual(second.log, []);
});

test('a second finger is ignored while the first is down', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown', { pointerId: 1 });
  pointer(surface, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 10 });
  pointer(surface, 'pointerup', { pointerId: 2, isPrimary: false, clientX: 300 });
  assert.deepEqual(log, []);
  t.mock.timers.tick(300);
  pointer(surface, 'pointerup', { pointerId: 1 });
  assert.deepEqual(log, [['move', 0, -1], ['hold', 0, -1], ['hold', null]]);
});

test('a lift that never came does not leave the next press ignored or the walk stuck', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown');
  t.mock.timers.tick(300);
  pointer(surface, 'pointerdown', { pointerId: 7 }); // a new finger, the old lift was lost
  assert.deepEqual(log.slice(2), [['hold', null]]);
  pointer(surface, 'pointerup', { pointerId: 7 });
  assert.deepEqual(log.slice(3), [['move', 0, -1]], 'and the new press is a tap');
});

test('the mouse works the same: kept down it walks, a click is a step', (t) => {
  const { log, surface } = touchSetup(t);
  pointer(surface, 'pointerdown', { pointerType: 'mouse' });
  pointer(surface, 'pointerup', { pointerType: 'mouse' });
  assert.deepEqual(log, [['move', 0, -1]]);
  log.length = 0;
  pointer(surface, 'pointerdown', { pointerType: 'mouse' });
  t.mock.timers.tick(300);
  pointer(surface, 'pointerup', { pointerType: 'mouse' });
  assert.deepEqual(log, [['move', 0, -1], ['hold', 0, -1], ['hold', null]]);
});

test('the pointer is captured, and a pointer that cannot be captured still works', (t) => {
  const { log, surface } = touchSetup(t);
  const captured = [];
  surface.setPointerCapture = (id) => captured.push(id);
  pointer(surface, 'pointerdown', { pointerId: 4 });
  assert.deepEqual(captured, [4]);
  pointer(surface, 'pointerup', { pointerId: 4 });

  surface.setPointerCapture = () => {
    throw new Error('InvalidStateError');
  };
  pointer(surface, 'pointerdown');
  t.mock.timers.tick(300);
  pointer(surface, 'pointerup');
  assert.deepEqual(log, [['move', 0, -1], ['move', 0, -1], ['hold', 0, -1], ['hold', null]]);
});

test('a long press does not open the browser menu, but a right click on a mouse still does', (t) => {
  const { surface } = touchSetup(t);
  assert.equal(pointer(surface, 'contextmenu').defaultPrevented, false, 'nothing pressed');
  pointer(surface, 'pointerdown');
  t.mock.timers.tick(300);
  assert.equal(pointer(surface, 'contextmenu').defaultPrevented, true);
  pointer(surface, 'pointerup');
  assert.equal(pointer(surface, 'contextmenu').defaultPrevented, false, 'after the lift');
  pointer(surface, 'pointerdown', { pointerType: 'mouse' });
  assert.equal(pointer(surface, 'contextmenu', { pointerType: 'mouse' }).defaultPrevented, false);
});

test('the real game: a long press walks the whole way at the game pace, and the lift stops it', (t) => {
  const game = createGame({ seed: 5 });
  for (const lane of game.state.level.lanes) {
    for (const k of ['fielders', 'ents', 'snacks', 'trees', 'blocks', 'puddles']) if (lane[k]) lane[k] = [];
    lane.match = null;
  }
  const { surface } = touchSetup(t, { onMove: (dc, dr) => game.move(dc, dr), onHold: (dc, dr) => game.hold(dc, dr) });
  const run = (seconds) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.step(1 / 60);
  };
  pointer(surface, 'pointerdown');
  t.mock.timers.tick(300);
  assert.equal(game.state.player.row, ROWS - 2, 'the first step comes with the hold');
  run(1.05);
  assert.equal(game.state.player.row, ROWS - 7);
  pointer(surface, 'pointerup');
  run(2);
  assert.equal(game.state.player.row, ROWS - 7);
});
