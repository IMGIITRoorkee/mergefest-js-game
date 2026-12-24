import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';

// The build renames and rewrites a lot, and every other test runs the code in
// src/. So play the same run on both, move for move, and compare.
const root = fileURLToPath(new URL('../../', import.meta.url));
const FRAME = 16; // ms
const SEED = 3522; // the moves below get a snack, dinner in the mess and, on day 2, three hits

let server;
test.beforeAll(async () => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root });
  server = await startFixtureServer();
});
test.afterAll(async () => { await server?.close(); });

async function playRun(page, load) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.install({ time: 0 });
  await page.goto(server.origin);
  await page.clock.pauseAt(1000);
  await page.evaluate((seed) => {
    let random = 1;
    Math.random = () => (random = (random * 16807) % 2147483647) / 2147483647;
    window.sounds = [];
    const { start } = OscillatorNode.prototype;
    OscillatorNode.prototype.start = function (...args) {
      window.sounds.push([this.type, this.frequency.value]);
      return start.apply(this, args);
    };
    document.body.innerHTML = `<cross-to-the-mess seed="${seed}" style="display:block;width:390px"></cross-to-the-mess>`;
  }, SEED);
  await load();
  const board = page.locator('cross-to-the-mess');
  await board.locator('canvas').click({ position: { x: 5, y: 300 }, trial: true });
  await board.locator('canvas').focus();
  await expect(board.locator('[data-el=toast]')).toHaveClass(/on/);
  await page.keyboard.press('KeyX'); // wakes the sound up, without a move
  await page.waitForTimeout(300);

  const seen = [];
  const look = async () => seen.push(await board.evaluate((el) => {
    const text = (name) => el.shadowRoot.querySelector(`[data-el="${name}"]`).textContent;
    return {
      texts: ['clock', 'closing', 'score', 'toast', 'live', 'overlay-title', 'overlay-text'].map(text),
      lives: el.shadowRoot.querySelectorAll('.lives .on').length,
      board: el.shadowRoot.querySelector('canvas').toDataURL(),
    };
  }));
  // Up the map, with a few steps aside now and then to get round buildings,
  // until the run is over.
  const aside = (i) => (Math.floor(i / 24) % 2 ? 'ArrowLeft' : 'ArrowRight');
  const over = board.locator('[data-el=overlay]');
  for (let i = 0; i < 400 && (await over.isHidden()); i++) {
    await page.keyboard.press(i % 12 < 8 ? 'ArrowUp' : aside(i));
    await page.clock.runFor(FRAME * 14);
    if (i % 3 === 0) await look();
  }
  await look();
  const top = board.getByRole('list', { name: 'Top 5 runs' });
  await expect(top.getByRole('listitem')).toHaveCount(1);
  await expect(top.locator('[aria-current=true]')).toContainText('Day 2');
  const sounds = await page.evaluate(() => window.sounds);
  return { errors, seen, sounds };
}

test('the built file plays exactly like the source', async ({ browser }) => {
  test.setTimeout(120000);
  const run = async (load) => {
    const page = await browser.newPage();
    const result = await playRun(page, () => load(page));
    await page.close();
    return result;
  };
  const source = await run((page) => page.evaluate(() => import('/src/index.js')));
  const built = await run((page) => page.addScriptTag({ url: `${server.origin}/dist/cross-to-the-mess.js` }));

  expect(source.errors).toEqual([]);
  expect(built.errors).toEqual([]);
  expect(source.seen.at(-1).texts.join(' ')).toContain('Out of lives');
  expect(source.seen.some(({ texts }) => /reached\. Dinner/.test(texts[4]))).toBe(true);
  expect(source.sounds.length).toBeGreaterThan(10);
  expect(built.sounds).toEqual(source.sounds);
  expect(built.seen.length).toBe(source.seen.length);
  built.seen.forEach((look, i) => expect(look, `look ${i}`).toEqual(source.seen[i]));
});

function finishRun(board) {
  // Finish on the starting row as in the daily retry test.
  return board.evaluate(({ game }) => {
    game.move(1, 0);
    const { state } = game;
    state.score = 250;
    state.lives = 1;
    state.level.lanes[state.player.fromRow] = {
      type: 'road', kind: 'cycle', dir: 1, speed: 0,
      ents: [{ x: state.player.fromCol, len: 1, phase: 0 }],
    };
    game.step(1 / 60);
  });
}

test('five runs fit a small phone and restarting clears the highlights', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  await page.goto(server.origin);
  await page.evaluate(() => {
    document.body.innerHTML = '<cross-to-the-mess seed="42"></cross-to-the-mess>';
    localStorage.setItem('cross-to-the-mess:best', '900');
    for (let i = 1; i <= 4; i++) {
      localStorage.setItem('cross-to-the-mess:run:' + i, JSON.stringify({ score: i * 100, day: i, date: '2026-12-20' }));
    }
  });
  await page.evaluate(() => import('/src/index.js'));
  await page.evaluate(() => import('/src/lang/hi.js'));
  const board = page.locator('cross-to-the-mess');
  await finishRun(board);
  const top = board.getByRole('list', { name: 'Top 5 runs' });
  await expect(top.getByRole('listitem')).toHaveCount(5);
  await expect(top.locator('[aria-current=true]')).toContainText('250 pts');
  const overlay = board.locator('[data-el=overlay]');
  await expect(overlay).toContainText('Best: 900');
  await expect(overlay).toContainText('CGPA: 4.3.');
  expect(await overlay.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
  await board.locator('[data-el=lang]').dispatchEvent('click');
  await expect(board.getByRole('list', { name: 'सर्वश्रेष्ठ 5 खेल' })).toBeVisible();
  await board.locator('[data-el=overlay-btn]').tap();
  await expect(board.locator('[data-el=runs]')).toBeEmpty();
  await page.close();
});

test('a daily run still copies its result without the device history', async ({ page }) => {
  await page.goto(server.origin);
  await page.evaluate(async () => {
    document.body.innerHTML = '<cross-to-the-mess daily></cross-to-the-mess>';
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: text => { window.copied = text; } } });
    await import('/src/index.js');
  });
  const board = page.locator('cross-to-the-mess');
  await finishRun(board);
  const text = await board.locator('[data-el=result]').innerText();
  await board.getByRole('button', { name: 'Copy result' }).click();
  expect(await page.evaluate(() => window.copied)).toBe(text);
  expect(text).toContain('250 pts');
  expect(text).not.toContain('Top 5');
});

test('concurrent finishes in two tabs keep the best five after reload', async ({ context }) => {
  const tabs = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all(tabs.map(page => page.goto(server.origin)));
  for (let i = 1; i <= 4; i++) {
    await Promise.all(tabs.map((page, tab) => page.evaluate(async score => {
      const { finish } = await import('/dist/runs.js');
      finish(score, 1, Date.now(), null);
    }, i * 100 + tab)));
  }
  await tabs[0].reload();
  await expect.poll(() => tabs[0].evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith('cross-to-the-mess:run:'))
    .map(key => JSON.parse(localStorage.getItem(key)).score)
    .sort((a, b) => b - a))).toEqual([401, 400, 301, 300, 201]);
});

test('a worse second daily run keeps the best to copy, and other tabs hear of a better one', async ({ context }) => {
  const open = async () => {
    const page = await context.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(server.origin);
    await page.evaluate(() => {
      document.body.innerHTML = '<cross-to-the-mess daily lang="en"></cross-to-the-mess>';
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
    });
    await page.addScriptTag({ url: `${server.origin}/dist/cross-to-the-mess.js` });
    return [page, page.locator('cross-to-the-mess')];
  };
  // Sets the score of the run that finishRun is about to end.
  const finishWith = (board, score) => board.evaluate(({ game }, points) => {
    game.move(1, 0);
    const { state } = game;
    // Property names differ in the build, so end the run through the public ones only.
    state.score = points;
    state.lives = 1;
    for (let i = 0; i < 200000 && state.mode !== 'over'; i++) game.step(1 / 60);
  }, score);
  const [page, board] = await open();
  await finishWith(board, 1200);
  const copyBest = board.getByRole('button', { name: "Copy today's best" });
  await expect(board.getByRole('button', { name: 'Copy result' })).toBeVisible();
  await expect(copyBest).toHaveCount(0);
  await board.getByRole('button', { name: 'Run again' }).click();

  await finishWith(board, 30);
  await copyBest.click();
  expect(await page.evaluate(() => window.copied)).toMatch(/^Cross to the Mess · \d{4}-\d\d-\d\d\nDay \d+ · 1,200 pts\n/);
  await board.getByRole('button', { name: 'Copy this run' }).click();
  expect(await page.evaluate(() => window.copied)).toContain(' · 30 pts');
  const overlay = board.locator('[data-el=overlay]');
  expect(await overlay.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

  const [, other] = await open();
  await finishWith(other, 5000);
  await expect(board.locator('[data-el=runs] .result')).toContainText('5,000 pts');
});
