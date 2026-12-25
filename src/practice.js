import { KEYS } from './engine/input.js';
import { describe, inspect, turns } from './game/practice.js';
import { practiceWords } from './i18n/en.js';
import { arrival } from './ui/arrival.js';

// Loaded on first use. The host owns the renderer and normal game loop.
export function startPractice(view, announcer, createGame, seed, english, draw, close) {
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

  let state, turn, last, hit, ended;

  // Each day is a game of its own, so the same seed, day and keys always play
  // out the same. Returns the news of the day.
  //
  // Fog and the dark hide nothing here. In a run the announcer doesn't know
  // about them either: it says the same things as on a clear night.
  function startDay(day) {
    hit = ended = null;
    const game = createGame({ seed, day, onEvent(type, data) {
      if (type === 'hit') hit = data;
      if (type === 'over') ended = data.text[0]; // why the run ended
    } });
    ({ state } = game);
    turn = turns(game);
    state.practice = true;
    game.start();
    state.banner = null;
    const { bhawan, closesAt, night } = state.level;
    const news = [{ id: 'startDay', day, bhawan, closesAt }];
    if (night) news.push({ id: `night.${night}` }, { id: `about.${night}` });
    return news;
  }

  // What the keys can do once the day is over.
  const over = () => state.meal ? { id: 'nextDay', day: state.day + 1 } : { id: 'finish' };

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
    // The day can change until the first move or wait, and after dinner.
    const day = state.meal ? code === 'KeyN' && state.day + 1
      : !state.clock && Number(/^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1]);
    if (e.altKey || e.ctrlKey || e.metaKey ||
        (!move && !day && !['Space', 'KeyQ', 'KeyI', 'KeyR', 'KeyH'].includes(code))) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (code === 'KeyQ') return exit();
    if (code === 'KeyR') return speak(last);
    if (code === 'KeyH') return speak([{ id: 'help' }]);
    if (day) return speak([...startDay(day), ...describe(state)]);
    if (state.mode !== 'play') return speak([over()]);
    if (code === 'KeyI') return speak(describe(state, true));
    if (move) {
      const check = inspect(state, ...move);
      if (e.shiftKey || check[0].id === 'obstruction') return speak(check);
    }
    hit = null;
    turn(...(move || [0, 0]));
    const words = hit ? [{ id: 'crash', kind: hit }] : ended ? [ended] : [];
    if (move && !hit && state.player.slide) words.push({ id: 'slid' });
    if (state.meal) words.push(...arrival(state.meal));
    if (!state.lives) words.push({ id: 'outOfLives' });
    if (state.mode !== 'play') words.push(over());
    else words.push(...describe(state, !!hit));
    speak(words);
  };

  walk.focus();
  last = [...startDay(1), { id: 'intro' }, ...describe(state, true)];
  return {
    get state() {
      return state; // a new one every day
    },
    walk,
    repeat() {
      walk.setAttribute('aria-label', practice.textContent);
      speak(last);
    },
  };
}
