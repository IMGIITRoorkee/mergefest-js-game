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

// Two windows can both finish before either sees the other's write.
// Reconcile once the remote key arrives. Removals never trigger another pass.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.newValue && event.key?.startsWith(PREFIX) && event.storageArea) {
      readRuns(event.storageArea);
    }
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

export function finish(score, day, now, view, announcer, lang, english) {
  const key = PREFIX + now + ':' + crypto.getRandomValues(new Uint32Array(2)).join('-');
  const date = istDate(now);
  previous = recordRun(() => localStorage, { score, day, date, key }, previous);
  const runs = previous;
  if (!view) return;
  Object.assign(english, runWords);
  const daily = !view.$('result').hidden;
  view.scores = language => showRuns(view.$('runs'), view.t, runs, key, language, daily);
  view.scores(lang);
  if (daily) showDaily(view, announcer);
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

function showDaily(view, announcer) {
  const copy = view.$('copy');
  const result = view.$('result');
  copy.hidden = false;
  view.write('copy', { id: 'copy' });
  copy.onclick = async function send() {
    let copied = false;
    try {
      await navigator.clipboard.writeText(result.textContent);
      copied = true;
    } catch {
      // Insecure contexts and denied permission both need manual copy.
    }
    if (copy.onclick !== send) return;
    if (!copied) window.getSelection()?.selectAllChildren(result);
    const message = [{ id: copied ? 'copied' : 'copyFailed' }];
    view.write('overlay-text', message);
    announcer.handle('toast', message);
  };
}
