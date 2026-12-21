import { themeColor, themeTextColor } from './ui/theme.js';
import { addWords, lang, setLang } from './i18n/t.js';
import { createGame } from './game/game.js';
import { runOptions } from './game/daily.js';
import { resultText } from './ui/result.js';
import { createRenderer } from './render.js';
import { createView } from './ui/view.js';
import { createAnnouncer } from './ui/announcer.js';
import { startLoop } from './engine/loop.js';
import { bindBoard, listeners } from './engine/input.js';
import { fitCanvas } from './engine/canvas.js';
import { createCuePicker } from './audio/cue.js';
import { createSynth } from './audio/synth.js';
import { createNightSound } from './audio/night.js';
import { loadBest, settleBest } from './best.js';
import { COUNTDOWN } from './game/config.js';

const MUTE_KEY = 'cross-to-the-mess:muted';
const LANG_KEY = 'cross-to-the-mess:lang';
const storage = () => localStorage;

function load(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in private mode.
  }
}

// The languages the game has: code, short name for the button, and name. All
// but English are files in lang/, next to this script.
const LANGS = [
  ['en', 'EN', 'English'],
  ['hi', 'हिं', 'हिंदी'],
];
const here = document.currentScript?.src || document.baseURI;
const games = new Set(); // what to call when the language changes, one per game

// Changes the language of every game on the page, and remembers it if the
// visitor chose it. If its file can't be loaded, nothing changes.
const loading = new Set();
function speak(code, chosen) {
  if (chosen) save(LANG_KEY, code);
  if (setLang(code)) {
    for (const relabel of games) relabel();
  } else if (!loading.has(code)) {
    loading.add(code);
    const script = document.createElement('script');
    script.src = new URL(`lang/${code}.js`, here);
    script.onload = () => speak(code);
    script.onerror = () => loading.delete(code); // the next click tries again
    document.head.append(script);
  }
}

// <cross-to-the-mess seed="123" theme="blue"></cross-to-the-mess>
// All attributes are optional. Leave out both `seed` and `daily` for a new
// campus every visit, and `theme` to follow the visitor's Channel i theme colour.
// `lang` fixes the language; without it there's a button, and the game starts in
// the language chosen last time, or the browser's.
class CrossToTheMess extends HTMLElement {
  static get observedAttributes() {
    return ['theme'];
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue !== newValue) this.updateTheme?.();
  }

  // How a file in lang/ hands over its words.
  static addWords(code, list) {
    addWords(code, list);
  }

  connectedCallback() {
    if (this.teardown) return;
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const view = createView(root);
    const announcer = createAnnouncer(view.announce);

    let run = runOptions(Number(this.getAttribute('seed')), this.hasAttribute('daily'), Date.now());
    const crossings = [];
    const seed = run.seed ?? Math.floor(Math.random() * 2147483646) + 1;

    const cues = createCuePicker({ muted: load(MUTE_KEY) === '1' });
    const synth = createSynth();
    const night = createNightSound(synth.audio);
    view.setMuted(cues.isMuted());

    const showResult = () => {
      if (run.date) view.result(resultText(run.date, game.state, crossings), announcer);
    };

    const { on, off } = listeners();
    const unlockAudio = () => {
      if (!cues.isMuted()) {
        synth.unlock();
        syncNight();
      }
    };
    on(window, 'keydown', unlockAudio);
    on(view.canvas, 'pointerdown', unlockAudio);
    on(view.canvas, 'touchstart', unlockAudio, { passive: true });

    on(view.muteButton, 'click', () => {
      const next = !cues.isMuted();
      cues.setMuted(next);
      save(MUTE_KEY, next ? '1' : '0');
      view.setMuted(next);
      if (next) synth.suspend();
      else synth.unlock();
      syncNight();
      view.canvas.focus();
    });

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
        if (type === 'day') night.setEvent(game.state.level.night);
        else if (type === 'over') night.setEvent(null);

        if (type === 'start') {
          view.hidePrompt();
        } else if (type === 'restart') {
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
          view.showOverlay({ id: 'stopped' }, { id: 'stoppedText' }, { id: 'resume' });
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
          showResult();
          view.showOverlay(data.title, [...data.text, { id: data.newBest ? 'newBest' : 'best', best: data.best }], { id: 'again' });
        }
        syncLoop();
      },
    });

    on(view.pauseButton, 'click', game.pause);

    const renderer = createRenderer(view.canvas);
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let still = motion?.matches ?? false;
    const onMotionChange = (event) => {
      still = event.matches;
      // Paused games have no animation frame scheduled.
      renderer.draw(game.state, still);
    };
    motion?.addEventListener?.('change', onMotionChange);

    this.updateTheme = () => {
      const color = themeColor(this.getAttribute('theme'));
      this.style.setProperty('--accent', color);
      this.style.setProperty('--accent-text', themeTextColor(color));
      renderer.setAccent(color);
      // Also repaint when the animation loop is paused or finished.
      renderer.draw(game.state, still);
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
      if (game.state.meal) renderer.setKeepOut(view.keepOutRects());
      renderer.draw(game.state, still);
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
        renderer.draw(game.state, still);
        view.hud(game.state);
      },
    });

    let visible = false;
    let unbind;
    function syncLoop() {
      const inView = visible && !document.hidden;
      if (inView && !unbind) unbind = bindBoard(input);
      if (!inView && unbind) {
        unbind();
        unbind = null;
        synth.silence();
      }
      if (inView && !game.state.paused && !finalFrameReached()) loop.start();
      else loop.stop();
      syncNight();
    }

    // The night sound plays only while the game is running, visible and not muted.
    function syncNight() {
      night.setActive(visible && !document.hidden && !game.state.paused && !cues.isMuted());
    }

    // A run pauses once less than half of the board is on screen, so it can't
    // carry on unseen. On a screen too short to ever show half the board, ask
    // for a little less than fits, so the game stays playable there.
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

    const next = () => LANGS[(LANGS.findIndex(([code]) => code === lang) + 1) % LANGS.length];
    const relabel = () => {
      announcer.stop(); // what's waiting to be read out is in the old language
      view.relabel(next());
      if (game.state.mode === 'over') showResult();
      if (game.state.mode === 'ready' && game.state.day === 1) announcer.handle('toast', prompt);
      view.hud(game.state);
      if (game.state.meal) renderer.setKeepOut(view.keepOutRects());
      renderer.draw(game.state, still); // a paused board isn't drawn otherwise
    };
    games.add(relabel);
    relabel();
    const wanted = (this.lang || load(LANG_KEY) || navigator.language || '').slice(0, 2).toLowerCase();
    // With several games on the page, only one with the attribute changes the language.
    if ((this.lang || games.size === 1) && wanted !== lang && LANGS.some(([code]) => code === wanted)) speak(wanted);
    view.langButton.hidden = Boolean(this.lang);
    on(view.langButton, 'click', () => {
      speak(next()[0], true);
      view.canvas.focus();
    });

    this.game = game;
    this.teardown = () => {
      off();
      this.updateTheme = null;
      observer.disconnect();
      observer.takeRecords();
      games.delete(relabel);
      loop.stop();
      unbind?.();
      unfit();
      motion?.removeEventListener?.('change', onMotionChange);
      announcer.stop();
      view.destroy();
      synth.suspend();
      night.setActive(false);
    };
  }

  disconnectedCallback() {
    this.teardown?.();
    this.teardown = null;
  }
}

if (!customElements.get('cross-to-the-mess')) customElements.define('cross-to-the-mess', CrossToTheMess);
