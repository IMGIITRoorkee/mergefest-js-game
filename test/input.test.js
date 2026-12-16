import test from 'node:test';
import assert from 'node:assert/strict';
import { bindInput } from '../src/engine/input.js';

// A fake canvas for testing keyboard and pointer events.
class FakeSurface extends EventTarget {
  focused = false;

  getRootNode() {
    return { activeElement: this.focused ? this : null };
  }

  focus() {
    this.focused = true;
  }
}

// A fake keyboard event.
class FakeKeyboardEvent extends Event {
  constructor(code) {
    super('keydown', { cancelable: true });
    this.code = code;
    this.repeat = false;
    this.altKey = false;
    this.ctrlKey = false;
    this.metaKey = false;
  }
}

test('arrow keys move the player when the game is focused', () => {
  globalThis.window = new EventTarget();

  const surface = new FakeSurface();
  surface.focus();

  const moves = [];

  const unbind = bindInput({
    surface,
    onMove: (dc, dr) => moves.push([dc, dr]),
    onPause: () => {},
  });

  window.dispatchEvent(new FakeKeyboardEvent('ArrowUp'));

  assert.deepEqual(moves, [[0, -1]]);

  unbind();
});

test('arrow keys do not move the player when the game is not focused', () => {
  globalThis.window = new EventTarget();

  const surface = new FakeSurface();
  const moves = [];

  const unbind = bindInput({
    surface,
    onMove: (dc, dr) => moves.push([dc, dr]),
    onPause: () => {},
  });

  window.dispatchEvent(new FakeKeyboardEvent('ArrowRight'));

  assert.deepEqual(moves, []);

  unbind();
});

test('WASD keys work when the game is focused', () => {
  globalThis.window = new EventTarget();

  const surface = new FakeSurface();
  surface.focus();

  const moves = [];

  const unbind = bindInput({
    surface,
    onMove: (dc, dr) => moves.push([dc, dr]),
    onPause: () => {},
  });

  window.dispatchEvent(new FakeKeyboardEvent('KeyW'));

  assert.deepEqual(moves, [[0, -1]]);

  unbind();
});

test('clicking the game surface focuses it', () => {
  globalThis.window = new EventTarget();

  const surface = new FakeSurface();

  const unbind = bindInput({
    surface,
    onMove: () => {},
    onPause: () => {},
  });

  const pointerEvent = new Event('pointerdown');
  Object.defineProperties(pointerEvent, {
    clientX: { value: 100 },
    clientY: { value: 100 },
    pointerId: { value: 1 },
  });

  surface.dispatchEvent(pointerEvent);

  assert.equal(surface.focused, true);

  unbind();
});

test('only the focused game responds when two games are present', () => {
  globalThis.window = new EventTarget();

  const surface1 = new FakeSurface();
  const surface2 = new FakeSurface();

  surface1.focus();

  const moves1 = [];
  const moves2 = [];

  const unbind1 = bindInput({
    surface: surface1,
    onMove: (dc, dr) => moves1.push([dc, dr]),
    onPause: () => {},
  });

  const unbind2 = bindInput({
    surface: surface2,
    onMove: (dc, dr) => moves2.push([dc, dr]),
    onPause: () => {},
  });

  window.dispatchEvent(new FakeKeyboardEvent('ArrowRight'));

  assert.deepEqual(moves1, [[1, 0]]);
  assert.deepEqual(moves2, []);

  unbind1();
  unbind2();
});

test('P resumes the game when the Resume button has focus', () => {
  globalThis.window = new EventTarget();

  const surface = new FakeSurface();
  let paused = false;
  let pauseCalls = 0;

  const resumeButton = {};

  const unbind = bindInput({
    surface,
    onMove: () => {},
    onPause: () => {
      pauseCalls++;
      paused = !paused;
    },
  });


  surface.focus();
  window.dispatchEvent(new FakeKeyboardEvent('KeyP'));

  assert.equal(paused, true);
  assert.equal(pauseCalls, 1);

  surface.getRootNode = () => ({
    activeElement: resumeButton,
  });


  const event = new FakeKeyboardEvent('KeyP');
  window.dispatchEvent(event);

  assert.equal(paused, false);
  assert.equal(pauseCalls, 2);

  unbind();
});

test('Escape resumes the game when the Resume button has focus', () => {
  globalThis.window = new EventTarget();

  const surface = new FakeSurface();
  let paused = false;
  let pauseCalls = 0;

  const resumeButton = {};

  const unbind = bindInput({
    surface,
    onMove: () => {},
    onPause: () => {
      pauseCalls++;
      paused = !paused;
    },
  });

  // First press: pause the game.
  surface.focus();
  window.dispatchEvent(new FakeKeyboardEvent('Escape'));

  assert.equal(paused, true);
  assert.equal(pauseCalls, 1);

  // Simulate focus moving to the Resume button.
  surface.getRootNode = () => ({
    activeElement: resumeButton,
  });

  // Second press: resume the game.
  window.dispatchEvent(new FakeKeyboardEvent('Escape'));

  assert.equal(paused, false);
  assert.equal(pauseCalls, 2);

  unbind();
});