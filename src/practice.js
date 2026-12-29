import { KEYS } from './engine/input.js';
import { describe, inspect, turns } from './game/practice.js';
import { practiceWords } from './i18n/en.js';
import { arrival } from './ui/arrival.js';

const PRIORITY = {
  over: 7,
  messBell: 6,
  canteenSizzle: 6,
  hit: 5,
  ball: 4,
  bark: 4,
  monkey: 4,
  crunch: 3,
  chai: 3,
  life: 3,
  bell: 2,
  horn: 2,
  closed: 1,
  rush: 1,
  thunder: 1,
  tick: 1,
};

export function createPracticeAudio(
  cues,
  synth,
  { schedule = setTimeout, cancel = clearTimeout, isHidden = () => Boolean(typeof document !== 'undefined' && document.hidden) } = {},
) {
  let pending = [];
  let timer = null;

  function stop() {
    pending = [];
    if (timer !== null) {
      cancel(timer);
      timer = null;
    }
    synth?.silence();
  }

  function record(type, data, state) {
    if (!cues || !synth) return;
    pending.push({ type, data, mode: state.mode, paused: state.paused });
  }

  function flush() {
    if (!cues || !synth || !pending.length) return;
    const events = pending;
    pending = [];
    if (timer !== null) {
      cancel(timer);
      timer = null;
    }
    if (isHidden()) return;

    let step = null;
    let best = null;
    for (const { type, data, mode, paused } of events) {
      const cue = cues.pick(type, data, { mode, paused }, false);
      if (!cue) continue;
      if (cue === 'hop') {
        if (!step) step = { cue, dir: data?.dir };
      } else if (!best || (PRIORITY[cue] || 0) > (PRIORITY[best.cue] || 0)) {
        best = { cue, dir: data?.dir };
      }
    }

    if (step && best) {
      synth.play(step.cue, step.dir);
      timer = schedule(() => {
        timer = null;
        if (!isHidden()) synth.play(best.cue, best.dir);
      }, 85);
    } else if (step) {
      synth.play(step.cue, step.dir);
    } else if (best) {
      synth.play(best.cue, best.dir);
    }
  }

  return { record, flush, stop };
}

// Loaded on first use. The host owns the renderer and normal game loop.
export function startPractice(view, announcer, createGame, seed, english, draw, close, calendar, audio) {
  Object.assign(english, practiceWords);
  const { canvas, practice, live } = view;
  const walk = document.createElement('div');
  walk.tabIndex = 0;
  walk.setAttribute('role', 'application');
  walk.setAttribute('aria-label', practice.textContent);
  walk.style.position = 'absolute';
  walk.style.inset = '0';
  canvas.before(walk);
  walk.append(canvas);
  canvas.tabIndex = -1;
  canvas.style.pointerEvents = 'none';
  practice.hidden = true;
  live.setAttribute('aria-live', 'assertive');
  announcer.stop();
  view.hideToast();

  audio?.unlock?.();
  const sound = createPracticeAudio(audio?.cues, audio?.synth);
  let last, hit, ended;
  const game = createGame({ seed, calendar, onEvent(type, data) {
    if (type === 'hit') hit = data;
    if (type === 'over') ended = data.text[0]; // why the run ended
    sound.record(type, data, game.state);
  } });
  const { state } = game;
  const turn = turns(game);
  state.practice = true;
  state.level.cycleStand = null; // there are no words here for where it stands
  game.start();
  state.banner = null;

  function speak(words) {
    last = words;
    announcer.handle('toast', words);
    draw();
  }

  function exit() {
    sound.stop();
    walk.replaceWith(canvas);
    canvas.style.pointerEvents = '';
    canvas.tabIndex = 0;
    live.setAttribute('aria-live', 'polite');
    announcer.stop();
    view.announce('');
    practice.hidden = false;
    practice.focus();
    close();
  }

  walk.onkeydown = e => {
    const { code } = e;
    const move = KEYS[code];
    if (e.altKey || e.ctrlKey || e.metaKey ||
        (!move && !['Space', 'KeyQ', 'KeyI', 'KeyR', 'KeyH'].includes(code))) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    audio?.unlock?.();
    if (code === 'KeyQ') return exit();
    if (code === 'KeyR') return speak(last);
    if (code === 'KeyH') return speak([{ id: 'help' }]);
    if (state.mode !== 'play') return speak([{ id: 'finish' }]);
    if (code === 'KeyI') return speak(describe(state, true));
    if (move) {
      const check = inspect(state, ...move);
      if (e.shiftKey || check[0].id === 'obstruction') return speak(check);
    }
    hit = null;
    sound.stop();
    turn(...(move || [0, 0]));
    sound.flush();
    const words = hit ? [{ id: 'crash', kind: hit }] : ended ? [ended] : [];
    if (state.meal) words.push(...arrival(state.meal));
    if (!state.lives) words.push({ id: 'outOfLives' });
    if (state.mode !== 'play') words.push({ id: 'finish' });
    else words.push(...describe(state, !!hit));
    speak(words);
  };

  walk.focus();
  last = [{ id: 'intro' }, ...describe(state, true)];
  if (state.level.night) last.splice(1, 0, { id: `night.${state.level.night}` });
  return {
    state,
    walk,
    stopAudio: sound.stop,
    repeat() {
      walk.setAttribute('aria-label', practice.textContent);
      speak(last);
    },
  };
}
