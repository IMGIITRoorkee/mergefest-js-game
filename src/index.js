import { createGame } from './game/game.js';
import { createRenderer } from './render.js';
import { createView } from './ui/view.js';
import { createAnnouncer } from './ui/announcer.js';
import { addWords, lang, setLang } from './i18n/t.js';
import { startLoop } from './engine/loop.js';
import { bindInput } from './engine/input.js';
import { fitCanvas } from './engine/canvas.js';
import { themeColor, themeTextColor } from './ui/theme.js';
import { createCuePicker } from './audio/cue.js';
import { createSynth } from './audio/synth.js';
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
function speak(code, chosen) {
  const change = () => {
    if (!setLang(code)) return false;
    for (const relabel of games) relabel();
    if (chosen) save(LANG_KEY, code);
    return true;
  };
  if (change()) return;
  const script = document.createElement('script');
  script.src = new URL(`lang/${code}.js`, here);
  script.onload = change;
  document.head.append(script);
}

// <cross-to-the-mess seed="123" theme="blue"></cross-to-the-mess>
// All attributes are optional. Leave out `seed` for a new campus every visit,
// and `theme` to follow the visitor's Channel i theme colour. `lang` fixes the
// language; without it there's a button, and the game starts in the language
// chosen last time, or the browser's.
class CrossToTheMess extends HTMLElement {
  static get observedAttributes() {
    return ['theme'];
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (name === 'theme' && oldValue !== newValue) this.updateTheme?.();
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

    const seedAttr = Number(this.getAttribute('seed'));
    const seed = seedAttr > 0 ? seedAttr : Math.floor(Math.random() * 2147483646) + 1;

    const cues = createCuePicker({ muted: load(MUTE_KEY) === '1' });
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
      save(MUTE_KEY, next ? '1' : '0');
      view.setMuted(next);
      if (next) synth.suspend();
      else synth.unlock();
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

        if (type === 'start') {
          view.hidePrompt();
          view.hideOverlay();
        } else if (type === 'restart') {
          view.hideOverlay();
          view.hideToast();
          const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
          view.prompt([{ id: touch ? 'start.touch' : 'start.keys' }]);
        } else if (type === 'arrive') {
          view.hideToast();
        } else if (type === 'toast') {
          view.toast(data);
        } else if (type === 'pause') {
          synth.suspend();
          view.count(0);
          view.setPaused();
          view.showOverlay({ id: 'paused' }, { id: 'pausedText' }, { id: 'resume' });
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
          view.showOverlay(data.title, [...data.text, { id: data.newBest ? 'newBest' : 'best', best: data.best }], { id: 'again' });
        }
        syncLoop();
      },
    });

    view.pauseButton.addEventListener('click', () => game.pause());

    const renderer = createRenderer(view.canvas);
    this.updateTheme = () => {
      const color = themeColor(this.getAttribute('theme'));
      this.style.setProperty('--accent', color);
      this.style.setProperty('--accent-text', themeTextColor(color));
      renderer.setAccent(color);
      // Also repaint when the animation loop is paused or finished.
      renderer.draw(game.state);
    };
    this.updateTheme();
    const onStorage = (event) => {
      if ((event.key === 'selectedColor' || event.key === null) &&
          !this.hasAttribute('theme') && event.storageArea === localStorage) {
        this.updateTheme();
      }
    };
    window.addEventListener('storage', onStorage);
    const unfit = fitCanvas(view.canvas, (size) => {
      renderer.resize(size);
      renderer.draw(game.state);
    });

    const input = {
      surface: view.canvas,
      onMove: (dc, dr) => game.move(dc, dr),
      onHold: (dc, dr) => game.hold(dc, dr),
      onPause: () => (game.state.paused ? game.resume() : game.pause()),
    };

    // No start button: the board is live straight away and the first move
    // starts the stopwatch.
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const prompt = [{ id: touch ? 'start.touch' : 'start.click' }];
    view.prompt(prompt);

    view.overlayButton.addEventListener('click', () => {
      if (game.state.mode === 'over') game.restart();
      else game.resume();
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
        renderer.draw(game.state);
        view.hud(game.state);
      },
    });

    let visible = false;
    let unbind;
    function syncLoop() {
      const inView = visible && !document.hidden;
      if (inView && !unbind) unbind = bindInput(input);
      if (!inView && unbind) {
        unbind();
        unbind = null;
        synth.silence();
      }
      if (inView && !game.state.paused && !finalFrameReached()) loop.start();
      else loop.stop();
    }

    // A run pauses when the board scrolls off screen, so it can't carry on
    // unseen when it scrolls back.
    const observer = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (!visible) game.pause();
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

    // Another window took the keys. Focus moving into a frame on this same
    // page blurs the window too, but the board is still in front of the player.
    const onBlur = () => {
      if (document.activeElement?.tagName === 'IFRAME') return;
      game.pause();
    };
    window.addEventListener('blur', onBlur);

    const next = () => LANGS[(LANGS.findIndex(([code]) => code === lang) + 1) % LANGS.length];
    const relabel = () => {
      announcer.stop(); // what's waiting to be read out is in the old language
      view.relabel(next());
      if (game.state.mode === 'ready' && game.state.day === 1) announcer.handle('toast', prompt);
      view.hud(game.state);
      renderer.draw(game.state); // a paused board isn't drawn otherwise
    };
    games.add(relabel);
    relabel();
    const wanted = (this.lang || load(LANG_KEY) || navigator.language || '').slice(0, 2).toLowerCase();
    // With several games on the page, only one with the attribute changes the language.
    if ((this.lang || games.size === 1) && wanted !== lang && LANGS.some(([code]) => code === wanted)) speak(wanted);
    view.langButton.hidden = Boolean(this.lang);
    view.langButton.addEventListener('click', () => {
      speak(next()[0], true);
      view.canvas.focus();
    });

    this.game = game;
    this.teardown = () => {
      window.removeEventListener('storage', onStorage);
      this.updateTheme = null;
      observer.disconnect();
      observer.takeRecords();
      games.delete(relabel);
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
