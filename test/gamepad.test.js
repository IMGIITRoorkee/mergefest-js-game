import test from 'node:test';
import assert from 'node:assert/strict';
import { bindInput } from '../src/engine/input.js';

function setup(t) {
  const oldWindow = globalThis.window;
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const oldRaf = globalThis.requestAnimationFrame;
  const oldCancel = globalThis.cancelAnimationFrame;
  const win = new EventTarget();
  const frames = new Map();
  let frameId = 0;
  let gamepads = [];
  Object.defineProperty(globalThis, 'window', { configurable: true, value: win });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { getGamepads: () => gamepads },
  });
  globalThis.requestAnimationFrame = (callback) => {
    frames.set(frameId, callback);
    return frameId++;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);

  const log = [];
  const surface = new EventTarget();
  surface.getRootNode = () => ({ activeElement: surface });
  const unbind = bindInput({
    surface,
    onMove: (dc, dr) => log.push(['move', dc, dr]),
    onHold: (dc, dr) => log.push(dc == null ? ['hold', null] : ['hold', dc, dr]),
    onPause: () => log.push(['pause']),
    onController: (action) => log.push([action ? 'confirm' : 'disconnect']),
  });
  const stepFrame = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) callback(0);
  };
  const connect = (pad) => {
    gamepads = [pad];
    const event = new Event('gamepadconnected');
    event.gamepad = pad;
    win.dispatchEvent(event);
  };
  const pad = (axes = [0, 0], pressed = []) => ({
    index: 0,
    connected: true,
    axes,
    buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: pressed.includes(index) })),
  });

  t.after(() => {
    unbind();
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else delete globalThis.navigator;
    if (oldRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = oldRaf;
    if (oldCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = oldCancel;
  });
  return { log, stepFrame, connect, pad, setPads: (pads) => { gamepads = pads; } };
}

test('left stick has a dead zone and makes one move per push while holding', (t) => {
  const { log, stepFrame, connect, pad } = setup(t);
  connect(pad([0.2, 0.1]));
  stepFrame();
  assert.deepEqual(log, []);

  // Crossing the threshold is one press. Polling more frames keeps the hold
  // alive without turning each frame into another move.
  connect(pad([0.6, 0.1]));
  stepFrame();
  stepFrame();
  stepFrame();
  assert.deepEqual(log, [['move', 1, 0], ['hold', 1, 0]]);

  connect(pad([0.1, 0.1]));
  stepFrame();
  assert.deepEqual(log.at(-1), ['hold', null]);
  connect(pad([-0.7, 0]));
  stepFrame();
  assert.deepEqual(log.slice(-2), [['move', -1, 0], ['hold', -1, 0]]);
});

test('d-pad steps, Start pauses on its press edge, and A confirms on its press edge', (t) => {
  const { log, stepFrame, connect, pad } = setup(t);
  connect(pad([0, 0], [15, 9, 0]));
  stepFrame();
  stepFrame();
  assert.deepEqual(log, [
    ['move', 1, 0], ['hold', 1, 0], ['confirm'], ['pause'],
  ]);

  connect(pad([0, 0], []));
  stepFrame();
  connect(pad([0, 0], [15, 9, 0]));
  stepFrame();
  assert.equal(log.filter(([type]) => type === 'move').length, 2);
  assert.equal(log.filter(([type]) => type === 'confirm').length, 2);
  assert.equal(log.filter(([type]) => type === 'pause').length, 2);
});

test('unplugging a connected controller releases its hold and pauses', (t) => {
  const { log, stepFrame, connect, pad, setPads } = setup(t);
  connect(pad([0, -1]));
  stepFrame();
  setPads([]);
  stepFrame(); // the next poll notices the unplug
  assert.deepEqual(log.slice(-2), [['hold', null], ['disconnect']]);
  assert.equal(stepFrame(), undefined, 'polling stops without a connected controller');
});
