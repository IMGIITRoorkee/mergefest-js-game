import { createGame } from './game/game.js';
import { createRenderer } from './render.js';
import { createView } from './ui/view.js';
import { startLoop } from './engine/loop.js';
import { bindInput } from './engine/input.js';
import { fitCanvas } from './engine/canvas.js';
import { themeColor } from './ui/theme.js';

const BEST_KEY = 'cross-to-the-mess:best';

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // Private mode or storage turned off: the best score lasts this visit only.
  }
}

// <cross-to-the-mess seed="123" theme="blue"></cross-to-the-mess>
// Both attributes are optional. Leave out `seed` for a new campus every visit,
// and `theme` to follow the visitor's Channel i theme colour.
class CrossToTheMess extends HTMLElement {
  connectedCallback() {
    if (this.teardown) return;
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const view = createView(root);
    this.style.setProperty('--accent', themeColor(this.getAttribute('theme')));

    const seedAttr = Number(this.getAttribute('seed'));
    const seed = seedAttr > 0 ? seedAttr : Math.floor(Math.random() * 2147483646) + 1;

    const game = createGame({
      seed,
      best: loadBest(),
      onEvent(type, data) {
        if (type === 'start') {
          view.hidePrompt();
          view.hideOverlay();
        } else if (type === 'restart') {
          view.hideOverlay();
          view.hideToast();
          const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
          view.prompt(touch ? 'Swipe or tap to start running' : 'Press an arrow key to start running');
        } else if (type === 'arrive') {
          view.hideToast();
        } else if (type === 'toast') {
          view.toast(data);
        } else if (type === 'pause') {
          view.showOverlay('Paused', 'The mess clock has stopped too. Lucky you.', 'Resume');
        } else if (type === 'resume') {
          view.hideOverlay();
          view.canvas.focus();
        } else if (type === 'over') {
          saveBest(data.best);
          view.showOverlay(data.title, `${data.text} Best: ${data.best}.`, 'Run again');
        }
      },
    });

    const renderer = createRenderer(view.canvas);
    const unfit = fitCanvas(view.canvas, (size) => {
      renderer.resize(size);
      renderer.draw(game.state);
    });

    const unbind = bindInput({
      surface: view.canvas,
      onMove: (dc, dr) => game.move(dc, dr),
      onPause: () => (game.state.paused ? game.resume() : game.pause()),
    });

    // No start button: the board is live straight away and the first move
    // starts the stopwatch.
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    view.prompt(touch ? 'Swipe or tap to start running' : 'Press an arrow key to start running');

    view.overlayButton.addEventListener('click', () => {
      if (game.state.mode === 'over') game.restart();
      else game.resume();
      view.canvas.focus();
    });

    const onHidden = () => document.hidden && game.pause();
    document.addEventListener('visibilitychange', onHidden);

    const loop = startLoop({
      step: (dt) => game.step(dt),
      draw: () => {
        renderer.draw(game.state);
        view.hud(game.state);
      },
    });

    this.game = game;
    this.teardown = () => {
      loop.stop();
      unbind();
      unfit();
      view.destroy();
      document.removeEventListener('visibilitychange', onHidden);
    };
  }

  disconnectedCallback() {
    if (this.teardown) this.teardown();
    this.teardown = null;
  }
}

if (!customElements.get('cross-to-the-mess')) customElements.define('cross-to-the-mess', CrossToTheMess);
