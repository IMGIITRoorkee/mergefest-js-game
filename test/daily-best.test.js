import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../src/i18n/en.js';
import { t } from '../src/i18n/t.js';
import { resultText } from '../src/ui/result.js';

globalThis.window = new EventTarget();
const { bestDaily, DAILY, finish, PREFIX, recordDaily } = await import('../src/runs.js');

function storage() {
  return Object.create({
    getItem(key) { return this[key]; },
    setItem(key, value) { this[key] = value; },
    removeItem(key) { delete this[key]; },
  });
}

const DATE = '2026-12-16';
const run = (n, score, date = DATE) =>
  ({ key: `${DAILY}${date}:${n}:1`, score, day: 2, date, crossings: [{ place: 'mess', time: 9.5 }] });
const save = (store, item, today = item.date) => recordDaily(() => store, item, today);
const dailyKeys = store => Object.keys(store).filter(key => key.startsWith(DAILY));

// Just enough of the view for the game-over card.
function card() {
  const node = tag => ({
    tag, style: {}, children: [], textContent: '', hidden: true, isConnected: false,
    setAttribute() {},
    append(...nodes) {
      this.children.push(...nodes);
      for (const child of nodes) child.isConnected = true;
    },
    replaceChildren(...nodes) {
      for (const child of this.children) child.isConnected = false;
      this.children = [];
      this.append(...nodes);
    },
  });
  globalThis.document = { createElement: node };
  const parts = { runs: node('div'), copy: node('button'), result: node('p') };
  const view = {
    $: name => parts[name],
    t,
    write(name, message) { (parts[name] ??= node('p')).textContent = t(message); },
  };
  return {
    view, parts,
    // [title, result, button, title of this run] or nothing
    best: () => parts.runs.children.find(({ tag }) => tag === 'div')?.children ?? [],
  };
}

// Ends a run as src/index.js does, and returns its card.
function end(store, score, at, began = DATE, meals = []) {
  if (store) globalThis.localStorage = store;
  const shown = card();
  const state = { day: meals.length + 1, score };
  if (began) shown.parts.result.textContent = resultText(began, state, meals);
  finish(score, state.day, at, shown.view, { handle() {} }, 'en', en, began, meals, resultText);
  return shown;
}

function clipboard(t) {
  const copied = [];
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true, value: { clipboard: { writeText: async text => copied.push(text) } },
  });
  t.after(() => delete globalThis.navigator);
  return copied;
}

const noon = Date.parse('2026-12-16T06:30:00Z');
const midnight = Date.parse('2026-12-16T18:30:00Z');

test('a worse second attempt still shows and copies the best', async t => {
  const copied = clipboard(t);
  const store = storage();
  const first = end(store, 1230, noon, DATE, [{ place: 'mess', time: 9.8, menu: 'Rajma' }]);
  assert.equal(first.best().length, 0, 'the best run shows one result');
  assert.equal(first.parts.copy.textContent, 'Copy result');
  assert.equal(first.parts.copy.hidden, false);

  const second = end(store, 40, noon + 1000);
  const [title, result, button, own] = second.best();
  const best = 'Cross to the Mess · 2026-12-16\nDay 2 · 1,230 pts\n🍛 Mess 0:09';
  assert.equal(title.textContent, "Today's best");
  assert.equal(result.textContent, best);
  assert.equal(button.textContent, "Copy today's best");
  assert.equal(own.textContent, 'This run');
  assert.equal(second.parts.copy.textContent, 'Copy this run');

  await button.onclick();
  await second.parts.copy.onclick();
  assert.deepEqual(copied, [best, 'Cross to the Mess · 2026-12-16\nDay 1 · 40 pts\nNo completed crossings.']);

  assert.equal(end(store, 2000, noon + 2000).best().length, 0, 'a better run takes over');
});

test('on equal scores the earlier finish is the best', () => {
  const store = storage();
  save(store, run(10, 50));
  assert.equal(save(store, run(9, 50)).key, run(9, 50).key, 'finish times are compared as numbers');
  assert.equal(save(store, run(11, 50)).key, run(9, 50).key);
});

test('two tabs finishing in either order keep the better run', () => {
  for (const [first, second] of [[run(1, 90), run(2, 30)], [run(1, 30), run(2, 90)]]) {
    const store = storage();
    const write = store.setItem;
    // The second tab's whole finish lands just before the first tab's write.
    store.setItem = function (key, value) {
      this.setItem = write;
      save(this, second);
      write.call(this, key, value);
    };
    assert.equal(save(store, first).score, 90);
    assert.equal(bestDaily(store, DATE).score, 90);
  }
});

test("another tab's better run reaches the open card, and only while it is open", () => {
  const store = storage();
  const open = end(store, 100, noon);
  const arrive = item => {
    store.setItem(item.key, JSON.stringify(item));
    const event = Object.assign(new Event('storage'), { key: item.key, newValue: '{}', storageArea: store });
    window.dispatchEvent(event);
  };
  arrive(run(1, 60));
  assert.equal(open.best().length, 0);
  arrive(run(2, 700));
  assert.match(open.best()[1].textContent, /700 pts/);
  assert.equal(open.parts.copy.textContent, 'Copy this run');
  const [, , button] = open.best();
  arrive(run(3, 800));
  assert.match(open.best()[1].textContent, /800 pts/);
  assert.equal(open.best()[2], button, 'the button that may have the focus stays');

  open.view.scores = null; // Run again
  arrive(run(4, 900));
  assert.match(open.best()[1].textContent, /800 pts/);
});

test('a run counts for the date it began, and a new date replaces the best', () => {
  const store = storage();
  end(store, 300, midnight - 5 * 60000);
  // Begun at 23:59, over at 00:04.
  const late = end(store, 20, midnight + 4 * 60000);
  assert.match(late.best()[1].textContent, /2026-12-16\n.*300 pts/);

  const next = end(store, 10, midnight + 10 * 60000, '2026-12-17');
  assert.equal(next.best().length, 0);
  assert.deepEqual(dailyKeys(store).map(key => key.slice(DAILY.length, DAILY.length + 10)), ['2026-12-17']);
});

test("a run that began before midnight doesn't remove the new date's best", () => {
  const store = storage();
  save(store, run(1, 500, '2026-12-17'));
  save(store, run(2, 80), '2026-12-17');
  assert.equal(bestDaily(store, '2026-12-17').score, 500);
  assert.equal(bestDaily(store, DATE).score, 80);
});

test('damaged entries are skipped', () => {
  const store = storage();
  const good = run(1, 20);
  const broken = ['{', 'null', ...[
    { score: '90' }, { date: '2026-12-15' }, { crossings: undefined },
    { crossings: [{ place: 'moon', time: 1 }] }, { crossings: [{ place: 'mess', time: null }] },
  ].map(change => JSON.stringify({ ...run(2, 90), ...change }))];
  broken.forEach((value, i) => { store[`${DAILY}${DATE}:0:${i}`] = value; });
  assert.deepEqual(save(store, good), good);
});

test('blocked, full or unreadable storage copies the run that just ended', async t => {
  const copied = clipboard(t);
  const denied = () => { throw new Error('denied'); };
  const full = storage();
  end(full, 900, noon);
  full.setItem = denied;
  const unreadable = Object.assign(storage(), {});
  Object.defineProperty(unreadable, 'getItem', { value: denied });
  const cases = { full, unreadable, blocked: null };
  for (const [name, store] of Object.entries(cases)) {
    if (!store) Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: denied });
    const shown = end(store, 40, noon + 1000);
    assert.equal(shown.best().length, 0, name);
    assert.equal(shown.parts.copy.textContent, 'Copy result', name);
    await shown.parts.copy.onclick();
    assert.match(copied.pop(), /40 pts/, name);
  }
  delete globalThis.localStorage;
});

test('random and custom-seed runs save no daily run and get no copy button', () => {
  const store = storage();
  const shown = end(store, 70, noon, null);
  assert.deepEqual(dailyKeys(store), []);
  assert.equal(Object.keys(store).filter(key => key.startsWith(PREFIX)).length, 1);
  assert.equal(shown.parts.copy.hidden, true);
  assert.equal(shown.best().length, 0);
});
