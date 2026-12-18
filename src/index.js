import { createAnnouncer } from './ui/announcer.js';
import { createGame } from './game/game.js';
import { createRenderer } from './render.js';
import { createView } from './ui/view.js';
import { startLoop } from './engine/loop.js';
import { bindInput } from './engine/input.js';
import { fitCanvas } from './engine/canvas.js';
import { themeColor, themeTextColor } from './ui/theme.js';
import { createCuePicker } from './audio/cue.js';
import { createSynth } from './audio/synth.js';
import { loadBest, settleBest } from './best.js';
import { COUNTDOWN, LIVES, ROWS } from './game/config.js';

const MUTE_KEY = 'cross-to-the-mess:muted';
// Bump the key when the game rules or checkpoint format change.
const RUN = 'cross-to-the-mess:day:2';
const storage = () => localStorage;

function fresh(time) {
  const age = Date.now() - time;
  return age >= 0 && age <= 86400000;
}

// A missing item returns null. Only use the fallback if both reads throw.
function read(key, fallback, retry = true) {
  try {
    return storage().getItem(key);
  } catch {
    return retry ? read(key, fallback, false) : fallback;
  }
}

function saveMuted(muted) {
  try {
    storage().setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors in private mode.
  }
}

// <cross-to-the-mess seed="123" theme="blue"></cross-to-the-mess>
// Both attributes are optional. Leave out `seed` for a new campus on a fresh run,
// and `theme` to follow the visitor's Channel i theme colour.
class CrossToTheMess extends HTMLElement {
  connectedCallback() {
    if (this.teardown) return;
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const view = createView(root);
    const announcer = createAnnouncer(view.announce);
    const accent = themeColor(this.getAttribute('theme'));
    this.style.setProperty('--accent', accent);
    this.style.setProperty('--accent-text', themeTextColor(accent));

    const attr = this.getAttribute('seed');
    const fixed = attr > 0 ? attr >>> 0 : undefined;
    // A new revision distinguishes identical saves made in the same millisecond.
    const random = () => Math.floor(Math.random() * 0xffffffff) + 1;

    let snapshot = read(RUN, null);
    let loaded;
    if (snapshot) {
      // time, seed, day, day-start score, remaining lives, heart rows, revision.
      // Read one field past the end to reject extras. Round-trip before trusting
      // Number(), which would otherwise accept empty fields and whitespace.
      const values = snapshot.split(',', 8).map(Number);
      const [time, seed, day, score, lives, hearts] = values;
      if (values.length === 7 && values.join() === snapshot &&
          values.every(n => n >= 0 && Number.isSafeInteger(n)) &&
          hearts < 2 ** (ROWS - 1) && hearts % 2 === 0 &&
          fresh(time) && seed <= 0xffffffff &&
          day && lives && lives <= LIVES && (fixed === undefined || seed === fixed)) {
        loaded = { seed, day, score, lives, hearts, time };
      }
    }

    // Compare the whole slot, including the revision, before writing or clearing.
    // After a mismatch this tab can still play for best, but can never reclaim
    // even an empty slot (getItem returns null for an absent key, never undefined).
    function checkpoint(values, retry = true) {
      try {
        if (snapshot !== storage().getItem(RUN)) {
          snapshot = undefined;
          return;
        }
        const text = values ? [Date.now(), ...values, random()].join() : null;
        if (text) storage().setItem(RUN, text);
        else storage().removeItem(RUN);
        snapshot = text;
      } catch {
        // Retry once, including the ownership check, on a transient error.
        if (retry) checkpoint(values, false);
      }
    }

    const cues = createCuePicker({ muted: read(MUTE_KEY) === '1' });
    const synth = createSynth();
    view.setMuted(cues.isMuted());

    const unlockAudio = () => {
      if (!cues.isMuted()) synth.unlock();
    };
    window.addEventListener('keydown', unlockAudio);
    view.canvas.addEventListener('pointerdown', unlockAudio);
    view.canvas.addEventListener('touchstart', unlockAudio, { passive: true });

    view.muteButton.addEventListener('click', () => {
      const next = !cues.isMuted();
      cues.setMuted(next);
      saveMuted(next);
      view.setMuted(next);
      if (next) synth.suspend();
      else synth.unlock();
      view.canvas.focus();
    });

    // Keep this run's latest settlement. A local record is provisional until
    // it wins the final comparison or we already saved that exact score.
    let record;
    const game = createGame({
      seed: fixed ?? random(),
      ...loaded,
      best: loadBest(storage),
      onEvent(type, data) {
        if (type === 'save') {
          checkpoint(data);
          return;
        }
        if (type === 'score' || type === 'over') {
          const result = settleBest(storage, data.best, data.newBest || record?.newBest);
          state.best = data.best = result.best;
          data.newBest = result.newBest || record?.saved === data.best;
          record = type === 'over' ? null : result;
        }
        announcer.handle(type, data);
        const cue = cues.pick(type, data, state, document.hidden || !visible);
        if (cue) synth.play(cue, data?.dir);

        if (type === 'start') {
          view.hideToast();
          view.hideOverlay();
          loaded = null;
          view.newButton.hidden = true;
        } else if (type === 'arrive') {
          view.hideToast();
        } else if (type === 'toast') {
          view.toast(data);
        } else if (type === 'pause') {
          synth.suspend();
          view.count(0);
          view.setPaused();
          view.showOverlay('Paused', 'The mess clock has stopped too. Lucky you.', 'Resume');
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
          const text = `${data.text} ${data.newBest ? 'New best!' : `Best: ${state.best}.`}`;
          announcer.handle('toast', text);
          view.showOverlay(data.title, text, 'Run again');
        }
        syncLoop();
      },
    });

    const state = game.state;
    view.pauseButton.addEventListener('click', game.pause);

    const renderer = createRenderer(view.canvas);
    const unfit = fitCanvas(view.canvas, (size) => {
      renderer.resize(size);
      renderer.draw(state);
    });

    const input = {
      surface: view.canvas,
      onMove: game.move,
      onHold: game.hold,
      onPause: () => (state.paused ? game.resume() : game.pause()),
    };

    if (loaded) {
      view.hud(state);
      view.newButton.hidden = false;
      view.showOverlay(`Day ${state.day}`, '', 'Resume');
    } else {
      const touch = window.matchMedia?.('(pointer: coarse)').matches;
      const prompt = touch ? 'Swipe or tap to start running' : 'Press an arrow key to start running';
      view.prompt(prompt);
      announcer.handle('toast', prompt);
    }

    function choose(event) {
      if (state.paused) game.resume();
      else {
        const resume = loaded && event.target === view.overlayButton;
        // Resume needs a verified save. New run can start locally during
        // an outage. checkpoint() still checks the actual slot before writing.
        if (snapshot !== read(RUN, resume ? null : snapshot) || (loaded && !fresh(loaded.time))) {
          return location.reload();
        }
        if (resume) game.start();
        else game.restart(fixed);
      }
      view.canvas.focus();
    }
    view.overlayButton.addEventListener('click', choose);
    view.newButton.addEventListener('click', choose);

    const finalFrameReached = () => state.mode === 'over' && state.shake === 0;

    const loop = startLoop({
      step(dt) {
        game.step(dt);
        if (finalFrameReached()) loop.stop();
      },
      draw: () => {
        if (state.banner) renderer.setKeepOut(view.keepOutRects());
        renderer.draw(state);
        view.hud(state);
      },
    });

    let visible = false;
    let unbind;
    function syncLoop() {
      const inView = visible && !document.hidden && !loaded;
      if (inView && !unbind) unbind = bindInput(input);
      if (!inView && unbind) {
        unbind();
        unbind = null;
        synth.silence();
      }
      if (inView && !state.paused && !finalFrameReached()) loop.start();
      else loop.stop();
    }

    // A run pauses when the board scrolls off screen, so it can't carry on
    // unseen when it scrolls back.
    const observer = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (!visible) game.pause();
      syncLoop();
    });
    syncLoop();
    observer.observe(view.canvas);

    const onVisibilityChange = () => {
      if (document.hidden) {
        game.pause();
        synth.suspend();
      }
      syncLoop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Another window took the keys. Focus moving into a frame on this same
    // page blurs the window too, but the board is still in front of the player.
    const onBlur = () => {
      if (document.activeElement?.tagName === 'IFRAME') return;
      game.pause();
    };
    window.addEventListener('blur', onBlur);

    this.game = game;
    this.teardown = () => {
      observer.disconnect();
      observer.takeRecords();
      loop.stop();
      unbind?.();
      unfit();
      announcer.stop();
      view.destroy();
      synth.suspend();
      window.removeEventListener('keydown', unlockAudio);
      view.canvas.removeEventListener('pointerdown', unlockAudio);
      view.canvas.removeEventListener('touchstart', unlockAudio);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
    };
  }

  disconnectedCallback() {
    if (this.teardown) this.teardown();
    this.teardown = null;
  }
}

if (!customElements.get('cross-to-the-mess')) customElements.define('cross-to-the-mess', CrossToTheMess);
