import { createGame } from './game/game.js';
import { runOptions } from './game/daily.js';
import { resultText } from './ui/result.js';
import { createRenderer } from './render.js';
import { createView } from './ui/view.js';
import { createAnnouncer } from './ui/announcer.js';
import { t } from './i18n/t.js';
import { startLoop } from './engine/loop.js';
import { describe, inspect } from './game/practice.js';
import { bindBoard, listeners, KEYS } from './engine/input.js';
import { fitCanvas } from './engine/canvas.js';
import { themeColor, themeTextColor } from './ui/theme.js';
import { createCuePicker } from './audio/cue.js';
import { createSynth } from './audio/synth.js';
import { loadBest, settleBest } from './best.js';
import { COUNTDOWN } from './game/config.js';

const MUTE_KEY = 'cross-to-the-mess:muted';
const storage = () => localStorage;

function loadMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMuted(muted) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors in private mode.
  }
}

// <cross-to-the-mess seed="123" theme="blue"></cross-to-the-mess>
// Leave out both `seed` and `daily` for a new campus every visit,
// and `theme` to follow the visitor's Channel i theme colour.
class CrossToTheMess extends HTMLElement {
  static get observedAttributes() {
    return ['theme'];
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue !== newValue) this.updateTheme?.();
  }

  connectedCallback() {
    if (this.teardown) return;
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const view = createView(root);
    const announcer = createAnnouncer(view.announce);

    let run = runOptions(Number(this.getAttribute('seed')), this.hasAttribute('daily'), Date.now());
    const crossings = [];
    const seed = run.seed ?? Math.floor(Math.random() * 2147483646) + 1;

    const cues = createCuePicker({ muted: loadMuted() });
    const synth = createSynth();
    view.setMuted(cues.isMuted());

    const { on, off } = listeners();
    const unlockAudio = () => {
      if (!cues.isMuted()) synth.unlock();
    };
    on(window, 'keydown', unlockAudio);
    on(view.canvas, 'pointerdown', unlockAudio);
    on(view.canvas, 'touchstart', unlockAudio, { passive: true });

    on(view.muteButton, 'click', () => {
      const next = !cues.isMuted();
      cues.setMuted(next);
      saveMuted(next);
      view.setMuted(next);
      if (next) synth.suspend();
      else synth.unlock();
      (practice ? view.walk : view.canvas).focus();
    });

    let practice;
    const game = createGame({
      seed,
      best: loadBest(storage),
      onEvent(type, data) {
        if (type === 'over') {
          // Another tab may have saved a higher best while this one was open.
          Object.assign(data, settleBest(storage, data.best, data.newBest));
          game.state.best = data.best;
        }
        announcer.handle(type, data);
        const cue = cues.pick(type, data, game.state, document.hidden || !visible);
        if (cue) synth.play(cue, data?.dir);

        if (type === 'start') {
          view.practice.hidden = true;
          view.hidePrompt();
        } else if (type === 'restart') {
          view.practice.hidden = false;
          view.hideOverlay();
          view.prompt([{ id: touch ? 'start.touch' : 'start.keys' }]);
        } else if (type === 'arrive') {
          if (run.date) crossings.push(data);
          view.hideToast();
          renderer.setKeepOut(view.keepOutRects());
        } else if (type === 'toast') {
          view.toast(data);
        } else if (type === 'pause') {
          synth.suspend();
          view.count(0);
          view.setPaused();
          view.showOverlay('Paused', 'The mess clock is paused too.', 'Resume');
        } else if (type === 'countdown') {
          if (data === COUNTDOWN) {
            // Resume was just pressed: still inside the click or key press,
            // which browsers need before they play sound again.
            unlockAudio();
            view.hideOverlay();
            view.canvas.focus();
          }
          view.count(data);
        } else if (type === 'resume') {
          view.count(0);
        } else if (type === 'over') {
          if (run.date) view.result(resultText(run.date, game.state, crossings), announcer);
          view.showOverlay(t(data.title), t([...data.text, { id: data.newBest ? 'newBest' : 'best', best: data.best }]), 'Run again');
        }
        syncLoop();
      },
    });

    on(view.pauseButton, 'click', game.pause);

    const current = () => practice?.state ?? game.state;
    const renderer = createRenderer(view.canvas);
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let still = motion?.matches ?? false;
    const onMotionChange = (event) => {
      still = event.matches;
      // Paused games have no animation frame scheduled.
      renderer.draw(current(), still);
    };
    motion?.addEventListener?.('change', onMotionChange);

    this.updateTheme = () => {
      const color = themeColor(this.getAttribute('theme'));
      this.style.setProperty('--accent', color);
      this.style.setProperty('--accent-text', themeTextColor(color));
      renderer.setAccent(color);
      // Also repaint when the animation loop is paused or finished.
      renderer.draw(current(), still);
    };
    this.updateTheme();
    on(window, 'storage', (event) => {
      if ((event.key === 'selectedColor' || event.key === null) &&
          !this.hasAttribute('theme') && event.storageArea === localStorage) {
        this.updateTheme();
      }
    });
    const unfit = fitCanvas(view.canvas, (size) => {
      renderer.resize(size);
      if (current().meal) renderer.setKeepOut(view.keepOutRects());
      renderer.draw(current(), still);
    });

    const input = {
      surface: view.canvas,
      onMove: game.move,
      onHold: game.hold,
      onPause: () => (game.state.paused ? game.resume() : game.pause()),
    };

    // No start button: the board is live straight away and the first move
    // starts the stopwatch.
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    const prompt = [{ id: touch ? 'start.touch' : 'start.click' }];
    view.prompt(prompt);
    announcer.handle('toast', prompt);

    on(view.overlayButton, 'click', () => {
      if (game.state.mode === 'over') {
        if (run.date) run = runOptions(0, true, Date.now());
        crossings.length = 0;
        game.restart(run.date && run.seed);
      } else game.resume();
      view.canvas.focus();
    });

    function finalFrameReached() {
      return game.state.mode === 'over' && game.state.shake === 0;
    }

    const loop = startLoop({
      step(dt) {
        game.step(dt);
        if (finalFrameReached()) loop.stop();
      },
      draw: () => {
        if (game.state.banner) renderer.setKeepOut(view.keepOutRects());
        renderer.draw(current(), still);
        view.hud(current());
      },
    });

    let visible = false;
    let unbind;
    function syncLoop() {
      const inView = !practice && visible && !document.hidden;
      if (inView && !unbind) unbind = bindBoard(input);
      if (!inView && unbind) {
        unbind();
        unbind = null;
        synth.silence();
      }
      if (inView && !game.state.paused && !finalFrameReached()) loop.start();
      else loop.stop();
    }

    // A run pauses once less than half of the board is on screen, so it can't
    // carry on unseen. On a screen too short to ever show half the board, ask
    // for a little less than fits, so the game stays playable there.
    const { walk, live } = view;
    let last, hit;
    function speak(words) {
      last = words;
      announcer.handle('toast', words);
      renderer.draw(current(), still);
      view.hud(current());
    }

    function togglePractice(active) {
      announcer.stop();
      view.announce('');
      live.setAttribute('aria-live', active ? 'assertive' : 'polite');
      view.practice.hidden = active;
      walk.hidden = !active;
      view.canvas.tabIndex = active ? -1 : 0;
      if (active) {
        practice = createGame({ seed, onEvent(type, data) {
          if (type === 'hit') hit = data;
          if (type === 'arrive') renderer.setKeepOut(view.keepOutRects());
        } });
        practice.state.practice = true;
        practice.start();
        view.hideToast();
        walk.focus();
        speak([{ id: 'intro' }, ...describe(current(), true)]);
      } else {
        practice = null;
        view.practice.focus();
        view.prompt(prompt);
        speak(prompt);
      }
      syncLoop();
    }

    on(view.practice, 'click', () => togglePractice(true));
    on(walk, 'keydown', e => {
      const { code } = e;
      const move = KEYS[code];
      if (e.altKey || e.ctrlKey || e.metaKey ||
          (!move && !['Space', 'KeyQ', 'KeyI', 'KeyR', 'KeyH'].includes(code))) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (code === 'KeyQ') return togglePractice(false);
      if (code === 'KeyR') return speak(last);
      if (code === 'KeyH') return speak([{ id: 'help' }]);
      const state = current();
      if (state.mode !== 'play') return speak([{ id: 'finish' }]);
      if (code === 'KeyI') return speak(describe(state, true));
      if (move) {
        const check = inspect(state, ...move);
        if (e.shiftKey || check[0].id === 'blocked') return speak(check);
      }
      hit = null;
      practice.turn(...(move || [0, 0]));
      const words = hit ? [{ id: 'crash', kind: hit }] : [];
      if (state.meal) words.push({ id: 'say.' + state.meal.place, menu: state.meal.menu });
      if (!state.lives) words.push({ id: 'outOfLives' });
      if (state.mode !== 'play') words.push({ id: 'finish' });
      else words.push(...describe(state, !!hit));
      speak(words);
    });

    const observer = new IntersectionObserver(([entry]) => {
      const board = entry.boundingClientRect.height;
      const screen = entry.rootBounds?.height ?? window.innerHeight;
      const needed = Math.min(0.5, (0.9 * screen) / board);
      visible = entry.isIntersecting && entry.intersectionRatio >= needed;
      if (!visible) game.pause();
      syncLoop();
    }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
    observer.observe(view.canvas);

    on(document, 'visibilitychange', () => {
      if (document.hidden) {
        game.pause();
        synth.suspend();
      }
      syncLoop();
    });

    // Another window took the keys. Focus moving into a frame on this same
    // page blurs the window too, but the board is still in front of the player.
    on(window, 'blur', () => {
      if (document.activeElement?.tagName === 'IFRAME') return;
      game.pause();
    });

    this.game = game;
    this.teardown = () => {
      off();
      this.updateTheme = null;
      observer.disconnect();
      observer.takeRecords();
      loop.stop();
      unbind?.();
      unfit();
      motion?.removeEventListener?.('change', onMotionChange);
      announcer.stop();
      view.destroy();
      synth.suspend();
    };
  }

  disconnectedCallback() {
    this.teardown?.();
    this.teardown = null;
  }
}

if (!customElements.get('cross-to-the-mess')) customElements.define('cross-to-the-mess', CrossToTheMess);
