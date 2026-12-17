import { createGame } from './game/game.js';
import { createRenderer } from './render.js';
import { createView } from './ui/view.js';
import { createAnnouncer } from './ui/announcer.js';
import { startLoop } from './engine/loop.js';
import { bindInput } from './engine/input.js';
import { fitCanvas } from './engine/canvas.js';
import { themeColor } from './ui/theme.js';
import { createCuePicker } from './audio/cue.js';
import { createSynth } from './audio/synth.js';
import { loadRun, saveRun, clearRun } from './progress.js';

const BEST_KEY = 'cross-to-the-mess:best';
const MUTE_KEY = 'cross-to-the-mess:muted';

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    const storedBest = loadBest();

    if (score > storedBest) {
      localStorage.setItem(BEST_KEY, String(score));
    }
  } catch {
    // Private mode or storage turned off: the best score lasts this visit only.
  }
}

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
// Both attributes are optional. Leave out `seed` for a random campus
// on a fresh run, and `theme` to follow the visitor's Channel i theme colour.
class CrossToTheMess extends HTMLElement {
  connectedCallback() {
    if (this.teardown) return;

    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const view = createView(root);
    const announcer = createAnnouncer(view.announce);

    this.style.setProperty('--accent', themeColor(this.getAttribute('theme')));

    const seedAttr = Number(this.getAttribute('seed'));

    const fixedSeed = Number.isFinite(seedAttr) && seedAttr > 0
      ? seedAttr >>> 0
      : null;

    let savedRun = loadRun(fixedSeed);
    let checkpoint = null;
    let seed;

    if (savedRun) {
      seed = savedRun.seed;
    } else if (fixedSeed !== null) {
      seed = fixedSeed;
    } else {
      seed = Math.floor(Math.random() * 2147483646) + 1;
    }

    const cues = createCuePicker({ muted: loadMuted() });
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

    const game = createGame({
      seed,
      day: savedRun?.day,
      score: savedRun?.score,
      lives: savedRun?.lives,
      usedLifeRows: savedRun?.usedLifeRows,
      best: loadBest(),

      onEvent(type, data) {
        announcer.handle(type, data);

        const cue = cues.pick(type, data, game.state, document.hidden);
        if (cue) synth.play(cue);

        // Keep the best score even if the player leaves mid-run.
        if (type === 'score' || type === 'snack' || type === 'arrive') {
          saveBest(game.state.score);
        }

        if (type === 'start') {
          view.hideToast();
          view.hideOverlay();

          if (savedRun) {
            checkpoint = savedRun;
            savedRun = null;
          } else {
            checkpoint = {
              seed: game.state.level.seed,
              day: game.state.day,
              score: game.state.score,
              lives: game.state.lives,
              usedLifeRows: [],
            };
          }

          // A new or resumed run takes ownership of the checkpoint.
          checkpoint.runId = crypto.randomUUID();
          saveRun(checkpoint, true);

        } else if (type === 'hit') {
          if (game.state.lives > 0) {
            checkpoint.lives = game.state.lives;
            saveRun(checkpoint);
          }

        } else if (type === 'snack') {
          if (data.lives !== undefined) {
            checkpoint.lives = game.state.lives;
            checkpoint.usedLifeRows.push(game.state.player.row);
            saveRun(checkpoint);
          }

        } else if (type === 'arrive') {
          view.hideToast();

          // Commit the next day before the dinner animation finishes.
          checkpoint.day = game.state.day + 1;
          checkpoint.score = game.state.score;
          checkpoint.lives = game.state.lives;
          checkpoint.usedLifeRows = [];

          saveRun(checkpoint);

        } else if (type === 'toast') {
          view.toast(data);

        } else if (type === 'pause') {
          synth.suspend();

          view.showOverlay(
            'Paused',
            'The mess clock has stopped too. Lucky you.',
            'Resume'
          );

        } else if (type === 'resume') {
          unlockAudio();
          view.hideOverlay();
          view.canvas.focus();

        } else if (type === 'over') {
          saveBest(data.best);

          const best = Math.max(data.best, loadBest());
          game.state.best = best;

          if (checkpoint) {
            clearRun(checkpoint.runId);
            checkpoint = null;
          }

          let bestMessage = `Best: ${best}.`;

          if (data.newBest && game.state.score === best) {
            bestMessage = 'New best!';
          }

          view.showOverlay(
            data.title,
            `${data.text} ${bestMessage}`,
            'Run again'
          );
        }

        syncLoop();
      },
    });

    const renderer = createRenderer(view.canvas);

    const unfit = fitCanvas(view.canvas, (size) => {
      renderer.resize(size);
      renderer.draw(game.state);
    });

    const input = {
      surface: view.canvas,
      onMove: (dc, dr) => game.move(dc, dr),
      onPause: () => (game.state.paused ? game.resume() : game.pause()),
    };

    if (savedRun) {
      let lifeLabel = 'lives';

      if (savedRun.lives === 1) {
        lifeLabel = 'life';
      }

      const message = `Day ${savedRun.day} · ${savedRun.score} points · ${savedRun.lives} ${lifeLabel}`;

      view.newRunButton.hidden = false;
      view.hud(game.state);

      view.showOverlay(
        'Continue your run?',
        message,
        'Carry on'
      );

      announcer.handle('toast', message);

    } else {
      const touch = window.matchMedia &&
        window.matchMedia('(pointer: coarse)').matches;

      const prompt = touch
        ? 'Swipe or tap to start running'
        : 'Press an arrow key to start running';

      view.prompt(prompt);
      announcer.handle('toast', prompt);
    }

    function startNewRun() {
      savedRun = null;
      view.newRunButton.hidden = true;

      if (fixedSeed !== null) {
        game.restart(fixedSeed);
      } else {
        game.restart();
      }

      view.canvas.focus();
    }

    view.overlayButton.addEventListener('click', () => {
      if (savedRun) {
        // Another tab may have updated or finished the saved run.
        const latestRun = loadRun(fixedSeed);

        if (
          !latestRun ||
          latestRun.runId !== savedRun.runId ||
          latestRun.savedAt !== savedRun.savedAt
        ) {
          window.location.reload();
          return;
        }

        view.newRunButton.hidden = true;
        game.start();

      } else if (game.state.mode === 'over') {
        startNewRun();
        return;

      } else {
        game.resume();
      }

      view.canvas.focus();
    });

    view.newRunButton.addEventListener('click', startNewRun);

    function finalFrameReached() {
      return game.state.mode === 'over' && game.state.shake === 0;
    }

    const loop = startLoop({
      step(dt) {
        game.step(dt);

        if (finalFrameReached()) loop.stop();
      },

      draw: () => {
        renderer.draw(game.state);
        view.hud(game.state);
      },
    });

    let visible = false;
    let unbind;

    function syncLoop() {
      // Wait for the player to choose whether to resume the saved run.
      const inView = visible && !document.hidden && !savedRun;

      if (inView && !unbind) {
        unbind = bindInput(input);
      }

      if (!inView && unbind) {
        unbind();
        unbind = null;
      }

      if (inView && !game.state.paused && !finalFrameReached()) {
        loop.start();
      } else {
        loop.stop();
      }
    }

    const observer = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      syncLoop();
    });

    observer.observe(view.canvas);

    const onVisibilityChange = () => {
      if (document.hidden) {
        game.pause();
        synth.suspend();
      }

      syncLoop();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    // Keep the best score in sync with other tabs.
    function onStorageChange(event) {
      if (event.key === BEST_KEY) {
        const latestBest = loadBest();

        if (latestBest > game.state.best) {
          game.state.best = latestBest;
        }
      }
    }

    window.addEventListener('storage', onStorageChange);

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
      window.removeEventListener('storage', onStorageChange);
    };
  }

  disconnectedCallback() {
    if (this.teardown) this.teardown();

    this.teardown = null;
  }
}

if (!customElements.get('cross-to-the-mess')) {
  customElements.define('cross-to-the-mess', CrossToTheMess);
}