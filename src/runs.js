import { runWords } from './i18n/en.js';
import { istDate } from './game/daily.js';

// Each finish owns a key. Simultaneous writers never replace a shared array
// with stale data. Only discard keys outranked by five actual runs.
export const PREFIX = 'cross-to-the-mess:run:';

function valid({ score, day, date }) {
  return Number.isSafeInteger(score) && score >= 0 && Number.isSafeInteger(day) && day > 0 &&
    typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
    new Date(date).toISOString().slice(0, 10) === date;
}

// Higher scores first, newest finish first on a tie.
function rank(runs) {
  return runs.sort((a, b) => b.score - a.score ||
    b.key.localeCompare(a.key, 'en', { numeric: true }));
}

function readRuns(store) {
  const runs = [];
  for (const key of Object.keys(store)) {
    if (!key.startsWith(PREFIX)) continue;
    try {
      const item = JSON.parse(store.getItem(key));
      if (item && valid(item)) runs.push({ ...item, key });
    } catch {
      // A damaged entry must not hide the other runs.
    }
  }
  rank(runs);
  for (const item of runs.slice(5)) {
    try {
      store.removeItem(item.key);
    } catch {
      // Even a read-only store can display the five best scores.
    }
  }
  return runs.slice(0, 5);
}

// Daily runs, kept only to find the day's best. Each finish owns a key here too:
// prefix, the date in India when the run began, then the same ending as above.
export const DAILY = 'cross-to-the-mess:daily:';
const PLACES = ['mess', 'canteen', 'hungry'];

// The best run of a date: the higher score, then the one that finished first.
// Runs it beats are removed. That can't lose the best one, whichever tab does it.
export function bestDaily(store, date) {
  const runs = [];
  for (const key of Object.keys(store)) {
    if (!key.startsWith(DAILY + date + ':')) continue;
    try {
      const run = JSON.parse(store.getItem(key));
      if (valid(run) && run.date === date && run.crossings.every(({ place, time }) =>
        PLACES.includes(place) && Number.isFinite(time))) runs.push({ ...run, key });
    } catch {
      // A damaged entry must not hide the other runs.
    }
  }
  runs.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key, 'en', { numeric: true }));
  for (const { key } of runs.slice(1)) remove(store, key);
  return runs[0];
}

function remove(store, key) {
  try {
    store.removeItem(key);
  } catch {
    // It will be ignored or tried again next time.
  }
}

// Saves a daily run and returns the best one of its date. Without storage that's
// undefined, and the card shows the run that just ended, as it always did.
// `today` is kept too: a run that began before midnight can finish after another
// tab's first run of the new date.
export function recordDaily(getStorage, { key, ...run }, today) {
  try {
    const store = getStorage();
    store.setItem(key, JSON.stringify(run));
    for (const other of Object.keys(store)) {
      if (other.startsWith(DAILY) && ![run.date, today].includes(other.slice(DAILY.length).split(':')[0])) {
        remove(store, other);
      }
    }
    return bestDaily(store, run.date);
  } catch {
    // Blocked or full.
  }
}

let refresh; // updates the daily card on screen, if there is one

// Two windows can both finish before either sees the other's write.
// Reconcile once the remote key arrives. Removals never trigger another pass.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (!event.newValue || !event.storageArea) return;
    if (event.key?.startsWith(PREFIX)) readRuns(event.storageArea);
    if (event.key?.startsWith(DAILY)) refresh?.(event.storageArea);
  });
}

export function recordRun(getStorage, run, previous = []) {
  const fallback = new Map(previous.map(item => [item.key, item]));
  try {
    const store = getStorage();
    try {
      store.setItem(run.key, JSON.stringify(run));
      return readRuns(store);
    } catch {
      // Quota exceeded: combine saved scores with this session's runs.
      for (const item of readRuns(store)) fallback.set(item.key, item);
    }
  } catch {
    // Even getting localStorage can throw in private mode.
  }
  fallback.set(run.key, run);
  return rank([...fallback.values()]).slice(0, 5);
}

let previous = [];

// `began`, `crossings` and `resultText` are for daily runs: the date in India when
// the run began, its meals, and the words for a result, in the game's language.
export function finish(score, day, now, view, announcer, lang, english, began, crossings, resultText) {
  const id = now + ':' + crypto.getRandomValues(new Uint32Array(2)).join('-');
  const key = PREFIX + id;
  const date = istDate(now);
  previous = recordRun(() => localStorage, { score, day, date, key }, previous);
  const runs = previous;
  const dailyKey = DAILY + began + ':' + id;
  let best = began && recordDaily(() => localStorage, {
    score, day, date: began, key: dailyKey,
    crossings: crossings.map(({ place, time }) => ({ place, time })),
  }, date);
  if (!view) return;
  Object.assign(english, runWords);
  const show = began && dailyCard(view, announcer, resultText);
  const scores = language => {
    showRuns(view.$('runs'), view.t, runs, key, language, began);
    show?.(best?.key !== dailyKey && best);
  };
  view.scores = scores;
  scores(lang);
  refresh = began && (store => {
    if (view.scores !== scores) return; // the next run has started
    try {
      best = bestDaily(store, began) || best;
    } catch {
      // Keep what's on the card.
    }
    show(best?.key !== dailyKey && best);
  });
}

function showRuns(box, t, runs, key, lang, daily) {
  const title = document.createElement(daily ? 'summary' : 'strong');
  title.textContent = t({ id: 'topRuns' });
  const list = document.createElement('ol');
  list.style.cssText = 'margin:4px 0 8px;padding:0;list-style-position:inside;text-align:left;font:14px/1.5 Lato,Arial,sans-serif;font-variant-numeric:tabular-nums';
  list.setAttribute('aria-label', title.textContent);
  for (const item of runs) {
    const row = document.createElement('li');
    const date = new Date(item.date).toLocaleDateString(lang, {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    });
    row.textContent = t({ id: 'runEntry', score: item.score, day: item.day, date });
    row.style.cssText = 'padding:0 6px;border-radius:4px;overflow-wrap:anywhere';
    if (item.key === key) {
      row.setAttribute('aria-current', 'true');
      row.style.background = 'var(--accent)';
      row.style.color = 'var(--accent-text)';
      row.style.fontWeight = 'bold';
    }
    list.append(row);
  }
  // Keep the daily result and both buttons in reach on short screens.
  if (daily) {
    const details = document.createElement('details');
    details.append(title, list);
    box.replaceChildren(details);
  } else box.replaceChildren(title, list);
}

// Puts today's best and its own Copy button above the run that just ended, if
// that's another run. The parts are made once, so an update from another tab
// doesn't take the focus off a button.
function dailyCard(view, announcer, resultText) {
  const make = (tag, className) => Object.assign(document.createElement(tag), { className });
  const block = make('div', '');
  const title = make('strong', '');
  const text = make('p', 'result');
  const button = make('button', 'btn');
  const own = make('strong', '');
  button.type = 'button';
  for (const heading of [title, own]) heading.style.display = 'block';
  block.append(title, text, button, own);
  copyOnClick(button, text, view, announcer);
  const copy = view.$('copy');
  copyOnClick(copy, view.$('result'), view, announcer);
  copy.hidden = false;

  return best => {
    view.write('copy', { id: best ? 'copyRun' : 'copy' });
    if (!best) return;
    title.textContent = view.t({ id: 'todaysBest' });
    text.textContent = resultText(best.date, best, best.crossings);
    button.textContent = view.t({ id: 'copyBest' });
    own.textContent = view.t({ id: 'thisRun' });
    if (!block.isConnected) view.$('runs').append(block);
  };
}

function copyOnClick(button, result, view, announcer) {
  button.onclick = async () => {
    const { scores } = view;
    let copied = false;
    try {
      await navigator.clipboard.writeText(result.textContent);
      copied = true;
    } catch {
      // Insecure contexts and denied permission both need manual copy.
    }
    if (!scores || view.scores !== scores) return; // the next run has started
    if (!copied) window.getSelection()?.selectAllChildren(result);
    const message = [{ id: copied ? 'copied' : 'copyFailed' }];
    view.write('overlay-text', message);
    announcer.handle('toast', message);
  };
}
