import { KEYS } from './engine/input.js';
import { describe, inspect, turns } from './game/practice.js';
import { practiceWords } from './i18n/en.js';
import { arrival } from './ui/arrival.js';

// Loaded on first use. The host owns the renderer and normal game loop.
export function startPractice(view, announcer, createGame, seed, english, draw, close, calendar) {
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

  let last, hit, ended;
  const game = createGame({ seed, calendar, onEvent(type, data) {
    if (type === 'hit') hit = data;
    if (type === 'over') ended = data.text[0]; // why the run ended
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
    turn(...(move || [0, 0]));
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
    repeat() {
      walk.setAttribute('aria-label', practice.textContent);
      speak(last);
    },
  };
}
