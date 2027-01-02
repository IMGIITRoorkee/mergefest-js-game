import { themeColor, themeTextColor } from './ui/theme.js';
import { addWords, lang, setLang, t } from './i18n/t.js';
import { createGame } from './game/game.js';
import { createRecorder } from './game/recorder.js';
import { runOptions } from './game/daily.js';
import { resultText } from './ui/result.js';
import { calendarNight } from './data/calendar.js';
import { createRenderer, loadScenes } from './render.js';
import { createView } from './ui/view.js';
import { createAnnouncer } from './ui/announcer.js';
import { startLoop } from './engine/loop.js';
import en from './i18n/en.js';
import { bindBoard, listeners } from './engine/input.js';
import { fitCanvas } from './engine/canvas.js';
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

// A winter night can be foggy from the first draw, so its fog comes with the
// calendar instead of on the first step.
function calendarFor(run) {
  const night = calendarNight(run.date);
  if (!night) return null;
  return Promise.all([import('./calendar.js'), night === 'winter' && loadScenes()]).then(([module]) => {
    Object.assign(en, module.calendarWords);
    return module;
  }, () => null);
}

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

  async connectedCallback() {
    if (this.teardown || this.loadingCalendar) return;
    const options = () => runOptions(Number(this.getAttribute('seed')), this.hasAttribute('daily'), Date.now(), this.getAttribute('date'));
    let run = options();
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const view = createView(root);
    const { canvas } = view;
    let calendarFailed = false;
    let calendarModule = calendarFor(run);
    if (calendarModule) {
      this.loadingCalendar = true;
      view.practice.hidden = true;
      view.prompt([{ id: 'calendarLoading' }]);
      view.announce(t({ id: 'calendarLoading' }));
      calendarModule = await calendarModule;
      this.loadingCalendar = false;
      if (!this.isConnected) return;
      calendarFailed = !calendarModule;
      view.practice.hidden = false;
    }
    let calendar = calendarModule?.calendarEvent(run.date);
    const announcer = createAnnouncer(view.announce);
    const crossings = [];
    const param = new URLSearchParams(globalThis.location?.search).get('replay');
    let lastReplay = null;
    let replayer = null;
    let myBest = loadBest(storage);

    const cues = createCuePicker({ muted: load(MUTE_KEY) === '1' });
    const synth = createSynth();
    view.setMuted(cues.isMuted());

    const showResult = () => {
      if (run.daily && !replayer) view.result(resultText(run.date, state, crossings));
    };

    const { on, off } = listeners();
    const unlockAudio = () => {
      if (!cues.isMuted()) synth.unlock();
    };
    on(window, 'keydown', unlockAudio);
    on(canvas, 'pointerdown', unlockAudio);
    on(canvas, 'touchstart', unlockAudio, { passive: true });

    on(view.muteButton, 'click', () => {
      const next = !cues.isMuted();
      cues.setMuted(next);
      save(MUTE_KEY, next ? '1' : '0');
      view.setMuted(next);
      if (next) synth.suspend();
      else synth.unlock();
      focusGame();
    });

    let practice, demo;
    const game = createGame({
      seed: run.seed ?? Math.floor(Math.random() * 2147483646) + 1,
      calendar,
      best: myBest,
      onEvent(type, data) {
        announcer.handle(type, data);
        const cue = cues.pick(type, data, state, document.hidden || !visible);
        if (cue) synth.play(cue, data?.dir);

        // A blocked move takes over too. A touch that becomes a scroll does not.
        if (type === 'start' || type === 'bump') stopDemo();
        // Someone is playing. Each new day tries again if the fetch failed.
        if (type === 'start' || type === 'bump' || type === 'day') loadScenes();
        if (type === 'start') {
          view.practice.hidden = true;
          view.hidePrompt();
        } else if (type === 'restart') {
          stopDemo();
          view.practice.hidden = false;
          view.hideOverlay();
          if (replayer) view.hideToast();
          else view.prompt(prompt('start.keys'));
        } else if (type === 'arrive' || type === 'hungry') {
          if (run.daily) crossings.push(data);
          view.hideToast();
          if (data.noId) view.toast([{ id: 'noId' }]);
        } else if (type === 'toast') {
          view.toast(data);
        } else if (type === 'pause') {
          if (!replayer) recorder.pause();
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
            canvas.focus();
          }
          view.count(data);
        } else if (type === 'resume') {
          view.count(0);
        } else if (type === 'over') {
          if (replayer) {
            state.best = data.best = myBest;
            data.newBest = false;
          } else {
            // Another tab may have saved a higher best while this one was open.
            Object.assign(data, settleBest(storage, data.best, data.newBest));
            myBest = state.best = data.best;
            lastReplay = recorder.data();
            const now = Date.now();
            // Record the finish even if the player restarts while the card loads.
            import('./runs.js').then(({ finish }) => {
              finish(state.score, state.day, now, state.mode === 'over' && view, announcer, lang, en);
            }, () => {});
          }
          showResult();
          const text = [...data.text, { ...data, id: data.newBest ? 'newBest' : 'best' }, { ...state.level, id: 'campus' }];
          if (!replayer) {
            if (calendar) text.push({ id: 'campusDate', date: run.date });
            if (calendarFailed) text.push({ id: 'calendarFailed' });
          }
          view.showOverlay(data.title, text, { id: replayer ? 'play' : 'again' });
          import('./replay.js').then(({ replayWords, showReplayActions }) => {
            Object.assign(en, replayWords);
            if (state.mode === 'over') showReplayActions(view, announcer, lastReplay, startReplay);
          }, () => {});
        }
        syncLoop();
      },
    });

    const { state } = game;
    const rawPause = game.pause;
    game.pause = () => rawPause(Boolean(replayer));
    let recorder = createRecorder(state.level.seed, calendar?.id || null);
    function startReplay(data, makePlayer, cal) {
      lastReplay = data;
      replayer = makePlayer(data, game);
      crossings.length = 0;
      game.hold(null);
      game.restart(data.seed, calendar = cal);
      focusGame();
    }
    if (param) {
      import('./replay.js').then(({ replayWords, bootReplay }) => {
        Object.assign(en, replayWords);
        bootReplay(param, view, () => { replayer = 1; }, startReplay);
      }, () => {});
    }
    on(view.pauseButton, 'click', game.pause);

    const focusGame = () => (practice?.walk || canvas).focus();
    const renderer = createRenderer(canvas, () => calendar);
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let still = motion?.matches ?? false;
    let eligible = !this.game && !still && !param && this.getAttribute('demo') !== 'off';
    let idle = 60;
    function stopDemo() {
      eligible = false;
      demo?.stop();
      demo = null;
    }
    if (motion?.addEventListener) on(motion, 'change', event => {
      still = event.matches;
      if (still) stopDemo();
      draw();
    });

    this.updateTheme = () => {
      const color = themeColor(this.getAttribute('theme'), load('selectedColor'));
      this.style.setProperty('--accent', color);
      this.style.setProperty('--accent-text', themeTextColor(color));
      renderer.setAccent(color);
      // Also repaint when the animation loop is paused or finished.
      draw();
    };
    this.updateTheme();
    on(window, 'storage', (event) => {
      if ((event.key === 'selectedColor' || event.key === null) &&
          !this.hasAttribute('theme') && event.storageArea === localStorage) {
        this.updateTheme();
      }
    });
    const unfit = fitCanvas(canvas, (size) => {
      renderer.resize(size);
      draw();
    });

    const input = {
      surface: canvas,
      onMove: (dc, dr) => {
        if (replayer) return 'rejected';
        const res = game.move(dc, dr);
        if (res !== 'rejected') recorder.move(dc, dr, state);
        return res;
      },
      onHold: (dc, dr) => {
        if (replayer) return;
        recorder.hold(dc, dr, state);
        game.hold(dc, dr);
      },
      onPause: () => (state.paused ? game.resume() : game.pause()),
    };

    // No start button: the board is live straight away and the first move
    // starts the stopwatch.
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    // `desktop` is the line for players without touch.
    const prompt = (desktop = 'start.click') => [
      { id: touch ? 'start.touch' : desktop },
      ...(calendarFailed ? [{ id: 'calendarFailed' }] : []),
    ];
    if (!param) view.prompt(prompt());

    on(view.overlayButton, 'click', async () => {
      if (state.mode === 'over' || (replayer && !state.paused)) {
        replayer = null;
        run = options();
        const pending = !calendarModule && calendarFor(run);
        calendarFailed = false;
        if (pending) {
          view.overlayButton.disabled = true;
          view.write('overlay-text', { id: 'calendarLoading' });
          view.announce(t({ id: 'calendarLoading' }));
          calendarModule = await pending;
          view.overlayButton.disabled = false;
          if (!this.isConnected) return;
          calendarFailed = !calendarModule;
        }
        calendar = calendarModule?.calendarEvent(run.date) || null;
        crossings.length = 0;
        game.restart(run.seed ?? Math.floor(Math.random() * 2147483646) + 1, calendar);
        recorder = createRecorder(state.level.seed, calendar?.id || null);
      } else game.resume();
      canvas.focus();
    });

    function finalFrameReached() {
      return state.mode === 'over' && state.shake === 0;
    }

    const loop = startLoop({
      step(dt) {
        renderer.capture(demo?.state || state);
        if (replayer) replayer.step?.();
        else recorder.step(state);
        game.step(dt);
        if (!replayer) recorder.sync(state);
        // Give the board a second on screen before fetching an optional walk.
        if (eligible && --idle === 0) {
          import('./demo.js').then(module => {
            if (eligible) demo = module.startDemo(state, view, prompt(), stopDemo);
          }, () => {});
        }
        demo?.step(dt);
        if (finalFrameReached()) loop.stop();
      },
      draw,
    });

    let visible = false;
    let unbind;
    function syncLoop() {
      const inView = !practice && visible && !document.hidden;
      // Browsers decide who owns a swipe before pointerdown.
      canvas.style.touchAction = state.paused || state.mode === 'over' ||
        (state.mode === 'ready' && state.day < 2) ? 'pan-y' : 'none';
      if (inView && !unbind) unbind = bindBoard(input);
      if (!inView && unbind) {
        stopDemo();
        unbind();
        unbind = null;
        synth.silence();
      }
      if (inView && !state.paused && !finalFrameReached()) loop.start();
      else {
        loop.stop();
        renderer.capture(state);
      }
    }

    // Direct repaints and practice turns have no interpolation interval.
    function draw(alpha, elapsed) {
      const board = practice?.state || demo?.state || state;
      // Refresh the camera bounds on HUD changes and direct repaints (e.g. resize).
      if (view.hud(board) || alpha == null || board.banner) renderer.setKeepOut(view.keepOutRects());
      renderer.draw(board, still, alpha, elapsed);
    }

    on(view.practice, 'click', async () => {
      unlockAudio();
      stopDemo();
      const [module] = await Promise.all([import('./practice.js').catch(() => null), loadScenes()]);
      if (view.practice.hidden || !view.practice.isConnected) return;
      if (!module) return announcer.handle('toast', [{ id: 'retryPractice' }]);
      practice = module.startPractice(view, announcer, createGame, state.level.seed, en, draw, () => {
        practice = null;
        view.prompt(prompt());
        draw();
        syncLoop();
      }, calendar, { cues, synth, unlock: unlockAudio });
      practice.repeat();
      syncLoop();
    });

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
    observer.observe(canvas);

    on(document, 'visibilitychange', () => {
      if (document.hidden) {
        game.pause();
        practice?.stopAudio?.();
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
      if (practice) return practice.repeat();
      if (state.mode === 'over') showResult();
      if (state.mode === 'ready' && state.day === 1) announcer.handle('toast', prompt());
      draw();
    };
    games.add(relabel);
    relabel();
    const wanted = (this.lang || load(LANG_KEY) || navigator.language || '').slice(0, 2).toLowerCase();
    // With several games on the page, only one with the attribute changes the language.
    if ((this.lang || games.size === 1) && wanted !== lang && LANGS.some(([code]) => code === wanted)) speak(wanted);
    view.langButton.hidden = Boolean(this.lang);
    on(view.langButton, 'click', () => {
      speak(next()[0], true);
      focusGame();
    });

    this.game = game;
    this.teardown = () => {
      stopDemo();
      off();
      this.updateTheme = null;
      observer.disconnect();
      observer.takeRecords();
      games.delete(relabel);
      loop.stop();
      unbind?.();
      unfit();
      announcer.stop();
      view.hideToast();
      practice?.stopAudio?.();
      synth.close();
    };
  }

  disconnectedCallback() {
    this.teardown?.();
    this.teardown = null;
  }
}

// Language files register their words and optional canvas text placement.
CrossToTheMess.addWords = addWords;
if (!customElements.get('cross-to-the-mess')) customElements.define('cross-to-the-mess', CrossToTheMess);
