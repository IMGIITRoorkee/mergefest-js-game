import test from 'node:test';
import assert from 'node:assert/strict';
import { createView } from '../src/ui/view.js';
import { createGame } from '../src/game/game.js';

// The repo has no DOM library, so this is a tiny stand-in for a shadow root:
// it finds every data-el tag in the markup and gives it the bits view.js uses.
function fakeRoot() {
  const els = new Map();
  const root = {
    set innerHTML(html) {
      for (const [, attrs, name] of html.matchAll(/<\w+([^>]*?data-el="([^"]+)"[^>]*)>/g)) {
        const attr = {};
        for (const [, k, v] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) attr[k] = v;
        els.set(name, {
          attr,
          dataset: { label: attr['data-label'] },
          disabled: /\sdisabled(\s|$)/.test(attrs),
          hidden: false,
          textContent: '',
          innerHTML: '',
          children: [0, 1, 2].map(() => ({ classList: { toggle() {} } })),
          classList: { toggle() {}, add() {}, remove() {} },
          setAttribute(k, v) { this.attr[k] = String(v); },
          getAttribute(k) { return this.attr[k]; },
          addEventListener() {},
          focus() {},
        });
      }
    },
    querySelectorAll() {
      return [...els.values()].filter((el) => el.dataset.label);
    },
    querySelector(sel) {
      if (sel === '.board') return {};
      return els.get(/data-el="([^"]+)"/.exec(sel)[1]) || null;
    },
  };
  return root;
}

function setup() {
  const view = createView(fakeRoot());
  view.relabel(['hi', 'हिं', 'हिंदी']); // the labels go on once the language is known
  const game = createGame({ seed: 5 });
  return { view, game };
}

test('the pause button has a label and can be reached with Tab', () => {
  const { view } = setup();
  const b = view.pauseButton;
  assert.ok(b, 'createView exposes pauseButton');
  assert.equal(b.getAttribute('aria-label'), 'Pause');
  assert.equal(b.getAttribute('type'), 'button');
  assert.equal(b.getAttribute('tabindex'), undefined, 'no tabindex: a real button is already in the Tab order');
});

test('the pause button is off before the first move', () => {
  const { view, game } = setup();
  assert.equal(view.pauseButton.disabled, true, 'off before any frame is drawn');
  view.hud(game.state);
  assert.equal(game.state.mode, 'ready');
  assert.equal(view.pauseButton.disabled, true);
});

test('the pause button is on during play', () => {
  const { view, game } = setup();
  view.hud(game.state);
  game.move(0, -1);
  view.hud(game.state);
  assert.equal(game.state.mode, 'play');
  assert.equal(view.pauseButton.disabled, false);
});

test('the pause button is off while paused and on again after resume', () => {
  const { view, game } = setup();
  game.move(0, -1);
  view.hud(game.state);
  game.pause();
  view.hud(game.state);
  assert.equal(view.pauseButton.disabled, true);
  game.resume();
  view.hud(game.state);
  assert.equal(view.pauseButton.disabled, false);
});

test('the pause button is off on the game-over card and on again after a restart', () => {
  const { view, game } = setup();
  game.move(0, -1);
  view.hud(game.state);
  game.state.mode = 'over';
  view.hud(game.state);
  assert.equal(view.pauseButton.disabled, true);
  game.restart();
  view.hud(game.state);
  assert.equal(view.pauseButton.disabled, true, 'off while the new run waits for its first step');
  game.move(0, -1);
  view.hud(game.state);
  assert.equal(view.pauseButton.disabled, false);
});

test('only a change of pause state flips the button, even when the rest of the hud is unchanged', () => {
  const { view, game } = setup();
  game.move(0, -1);
  view.hud(game.state);
  view.pauseButton.disabled = true; // something else touched it
  view.hud(game.state); // same clock, lives and score: the cached frame is kept
  assert.equal(view.pauseButton.disabled, true);
  game.pause();
  view.hud(game.state);
  assert.equal(view.pauseButton.disabled, true);
  game.resume();
  view.hud(game.state);
  assert.equal(view.pauseButton.disabled, false, 'the pause state is part of the cache key');
});

test('the button is off as soon as the game pauses, before any frame is drawn', () => {
  const { view, game } = setup();
  game.move(0, -1);
  view.hud(game.state);
  assert.equal(view.pauseButton.disabled, false);
  game.pause();
  view.setPaused(); // what index.js does on the pause event; the hud doesn't redraw while paused
  assert.equal(view.pauseButton.disabled, true);
});

test('the button comes back on after resume, even though the hud numbers are the same as before the pause', () => {
  const { view, game } = setup();
  game.move(0, -1);
  view.hud(game.state);
  game.pause();
  view.setPaused();
  game.resume(); // the countdown starts, so the run counts as not paused
  view.hud(game.state);
  assert.equal(view.pauseButton.disabled, false);
});
