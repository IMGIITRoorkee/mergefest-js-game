import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createGame } from '../src/game/game.js';
import { LIVES } from '../src/game/config.js';
import { KINDS } from '../src/game/kinds.js';
import { createRng } from '../src/engine/rng.js';
import { NIGHTS } from '../src/data/nights.js';
import { PLACES } from '../src/data/places.js';
import { BHAWANS } from '../src/data/bhawans.js';
import { routeFor } from '../src/data/route.js';
import { phrase } from '../src/ui/announcer.js';
import { resultText } from '../src/ui/result.js';
import { createView } from '../src/ui/view.js';
import { MENUS, BREAKFAST, CANTEEN } from '../src/data/menus.js';
import english, { practiceWords, runWords, replayWords } from '../src/i18n/en.js';
import { calendarWords } from '../src/calendar.js';
import hi from '../src/i18n/hi.js';
import { addWords, setLang, t } from '../src/i18n/t.js';

Object.assign(english, calendarWords);
const en = { ...english, ...practiceWords, ...runWords, ...replayWords };

// Plays the same clumsy runs every time, and returns everything they say: the
// toasts, the end of a run, the banner, the words that float up, and what
// screen readers hear.
function playRuns() {
  const said = [];
  for (let seed = 1; seed <= 60; seed++) {
    const game = createGame({
      seed,
      day: 1 + (seed % 8),
      onEvent(type, data) {
        if (type === 'over') said.push(t(data.title), t(data.text));
        else said.push(phrase(type, data));
      },
    });
    const { state } = game;
    const rng = createRng(seed * 31);
    const seen = new Set();
    for (let frame = 0; frame < 6000 && state.mode !== 'over'; frame++) {
      // Preserve the pre-cricket wording fingerprint. Match messages have their own tests.
      for (const lane of state.level.lanes) if (lane.match) {
        delete lane.match;
        delete lane.fielders;
        delete lane.kind;
        delete lane.ents;
      }
      if (frame < 4000 && state.lives === 1) state.lives = LIVES - 1; // keep it going for a while
      if (state.day === 2) state.safe = 1; // nothing hits, so some runs see the mess shut sooner on day 3
      if (state.mode === 'won') state.level.morning = true; // dinners only: test/morning.test.js has the mornings
      if (frame % 9 === 0) {
        const roll = rng.next();
        game.move(...(roll < 0.7 ? [0, -1] : roll < 0.85 ? [1, 0] : [-1, 0]));
      }
      game.step(1 / 60);
      for (const thing of [state.banner, ...state.fx]) {
        if (!thing || !thing.says || seen.has(thing)) continue;
        seen.add(thing);
        said.push(t(thing.says));
      }
    }
  }
  return said.filter(Boolean);
}

// The fingerprint was taken from the game when its rules still sent finished
// English sentences. It changes if you change a line, or the order of random
// draws: if you meant to, put in the new one. Last changed for the four bhawan walks.
test('English reads exactly as it did before the words moved out of the rules', () => {
  const said = playRuns();
  const all = said.join('\n');
  assert.doesNotMatch(all, /[{}]|undefined|null|NaN/);
  for (const part of ['Rush x3!', 'Samosa! +', 'Chai! More time', 'Cold coffee! Rush protected', 'Cold coffee protects your rush.', '+1 life', 'Cycle returned.', 'Out of lives', 'From today', 'Canteen reached', 'You went to bed hungry', 'Mess reached', 'Fog has rolled in.', 'CGPA: ', 'Checkpoint!', 'Back to LBS ground.']) {
    assert.ok(all.includes(part), `the runs never say "${part}"`);
  }
  assert.equal(createHash('sha256').update(all).digest('hex'), '3d44a485aac990a454dd627ba51b6a39eee22ecc9386bfbe2338494450090523');
});

test('everything that has a name or a line of its own has one in English', () => {
  const ids = [
    ...Object.keys(KINDS).map((kind) => `hit.${kind}`),
    'hit.dogAsleep',
    'bump.tree',
    ...Object.keys(PLACES).filter((id) => PLACES[id].w).map((id) => `bump.${id}`),
    ...Object.keys(PLACES).map((id) => `place.${id}`),
    ...BHAWANS.flatMap(routeFor).map((lane) => `place.${lane.area}`),
    ...NIGHTS.map(({ id }) => `night.${id}`),
  ];
  for (const id of ids) assert.ok(en[id]?.length, `no English for ${id}`);
});

test('the roll picks the line, from the first to the last', () => {
  const lines = en['hit.rickshaw'];
  lines.forEach((line, i) => assert.equal(t({ id: 'hit.rickshaw', roll: (i + 0.5) / lines.length }), line));
  assert.equal(t({ id: 'hit.rickshaw', roll: 0 }), lines[0]);
  assert.equal(t({ id: 'hit.rickshaw', roll: 1 - 1e-9 }), lines.at(-1));
});

test('blanks are filled in by name, with the words for a value that has some', () => {
  assert.equal(t({ id: 'back', place: 'mgcl' }), 'Back to MGCL.');
  assert.equal(t({ id: 'reached', day: 4, score: 0 }), 'You reached day 4 with 0 points.');
  assert.equal(t({ id: 'bannerNight', day: 2, bhawan: 'Cautley', night: 'rain' }), "Day 2: Cautley mess. It's raining.");
  assert.equal(t([{ id: 'night.fog' }, { id: 'sooner', seconds: 10 }]), 'Fog has rolled in. From today the mess shuts after 10 seconds.');
});

test('the rules do not import any words', () => {
  const dir = new URL('../src/game/', import.meta.url);
  for (const file of readdirSync(dir)) assert.doesNotMatch(readFileSync(new URL(file, dir), 'utf8'), /from '.*i18n/, file);
});

test('the first step hides the prompt, whichever one it is, but no other toast', () => {
  const classes = new Set();
  const part = { textContent: '', classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } };
  const view = createView({ querySelector: () => part });
  for (const id of ['start.click', 'start.keys', 'start.touch']) {
    view.prompt([{ id }]);
    assert.equal(part.textContent, en[id]);
    assert.ok(classes.has('on'));
    view.hidePrompt();
    assert.ok(!classes.has('on'), `${id} stays up`);
  }
  view.toast([{ id: 'night.fog' }]);
  view.hidePrompt();
  assert.ok(classes.has('on'), 'the news of the day is gone too early');
  view.hideToast();
});

const blanks = (line) => (line.match(/{\w+}/g) || []).sort();

for (const [code, words] of Object.entries({ hi })) {
  test(`${code} has every message, with the same blanks and as many lines`, () => {
    const dishes = [...MENUS, ...BREAKFAST, ...CANTEEN].map(({ name }) => `menu.${name}`);
    const own = [...dishes, 'when.am', 'when.pm', 'dish.Breakfast', 'dish.Dinner']; // English already, as they are
    assert.deepEqual(Object.keys(words).sort(), [...Object.keys(en), ...own].sort());
    for (const id of Object.keys(en)) {
      const [ours, theirs] = [en[id], words[id]].map((w) => [w].flat());
      assert.equal(theirs.length, ours.length, `${id} has a different number of lines`);
      ours.forEach((line, i) => {
        assert.ok(theirs[i].trim(), `${id} is empty`);
        assert.deepEqual(blanks(theirs[i]), blanks(line), `${id} has different blanks`);
      });
    }
  });
}

test('Hindi always says तुम to the player, never आप', () => {
  const aap = /(?<![\p{L}\p{M}])(आप|आपका|आपकी|आपके|आपको|आपने|आपसे)(?![\p{L}\p{M}])/u;
  assert.match('यह आप हैं', aap);
  assert.doesNotMatch('आपस में', aap);
  for (const [id, words] of Object.entries(hi)) for (const line of [words].flat()) assert.doesNotMatch(line, aap, id);
});

test('a message is said in the chosen language, or in English if it is missing there', (context) => {
  context.after(() => setLang('en'));
  assert.equal(setLang('hi'), false, 'not loaded yet');
  assert.equal(t({ id: 'stopped' }), 'Paused');
  addWords('hi', { ...hi, resume: undefined });
  assert.equal(setLang('hi'), true);
  assert.equal(t({ id: 'resume' }), 'Resume');
  assert.equal(t({ id: 'back', place: 'road' }), 'वापस मेन रोड से शुरू।');
  assert.equal(t({ id: 'say.mess', menu: 'kheer', dish: 'Dinner' }), 'मेस आ गई। डिनर: खीर।');
  hi['hit.dog'].forEach((line, i) => assert.equal(t({ id: 'hit.dog', roll: (i + 0.5) / 3, when: 'pm' }), line.replace('{when}', 'रात')));
});

test('the end of a daily run is told in Hindi too', (context) => {
  context.after(() => setLang('en'));
  addWords('hi', hi);
  setLang('hi');
  const text = resultText('2026-12-20', { day: 2, score: 1200 }, [{ place: 'canteen', time: 17 }]);
  assert.equal(text, 'Cross to the Mess · 2026-12-20\nदिन 2 · 1,200 पॉइंट\n🍜 कैंटीन 0:17');
});

test('the same seed gives the same run in Hindi', (context) => {
  context.after(() => setLang('en'));
  const run = () => {
    const events = [];
    const game = createGame({ seed: 7, onEvent: (type, data) => events.push([type, structuredClone(data)]) });
    for (let i = 0; i < 3000; i++) {
      if (i % 9 === 0) game.move(0, -1);
      game.step(1 / 60);
      for (const fx of game.state.fx) if (fx.says) t(fx.says);
    }
    return events;
  };
  const english = run();
  addWords('hi', hi);
  setLang('hi');
  assert.deepEqual(run(), english);
});
