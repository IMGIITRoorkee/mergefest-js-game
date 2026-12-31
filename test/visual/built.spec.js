import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';

// The build renames and rewrites a lot, and every other test runs the code in
// src/. So play the same run on both, move for move, and compare.
const root = fileURLToPath(new URL('../../', import.meta.url));
const FRAME = 16; // ms
const SEED = 17186; // the moves below get a snack, dinner in the mess and, on day 2, three hits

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
  await page.clock.runFor(FRAME * 18); // advance the paused traffic clock before the first hop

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

test('the built file plays exactly like the source', async ({ browser, browserName }) => {
  test.skip(
    browserName !== 'chromium',
    'Playwright clock.pauseAt does not freeze requestAnimationFrame timestamps in Firefox/WebKit, causing look 0 canvas.toDataURL() to drift between unbundled src/ modules and dist/',
  );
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

// The built run again, with scenes.js held back by `route` or blocked.
async function playBuilt(browser, route) {
  const page = await browser.newPage();
  if (route) await page.route('**/scenes.js', (request) => route(request, page));
  const result = await playRun(page, () => page.addScriptTag({ url: `${server.origin}/dist/cross-to-the-mess.js` }));
  await page.close();
  return result;
}

const dinnerShown = (page) => page.locator('cross-to-the-mess [data-el=live]').evaluate((el) => /reached\. Dinner/.test(el.textContent));

test('without scenes.js, or with it late, a run plays the same and nothing appears halfway', async ({ browser, browserName }) => {
  test.setTimeout(120000);
  const normal = await playBuilt(browser);
  const blocked = await playBuilt(browser, (request) => request.abort());
  // Held back until dinner has begun: that dinner stays as plain as a blocked one.
  let held = false;
  const late = await playBuilt(browser, async (request, page) => {
    held = true;
    while (!(await dinnerShown(page).catch(() => true))) await new Promise((wait) => setTimeout(wait, 20));
    await request.continue();
  });

  expect(held).toBe(true);
  for (const run of [blocked, late]) {
    expect(run.errors).toEqual([]);
    expect(run.sounds).toEqual(normal.sounds);
    expect(run.seen.map(({ texts, lives }) => [texts, lives])).toEqual(normal.seen.map(({ texts, lives }) => [texts, lives]));
  }
  // Pixel-exact canvas.toDataURL() comparison requires frozen rAF timestamps (Chromium).
  if (browserName === 'chromium') {
    // The only drawing scenes.js does in this run is dinner on day 1.
    const dinner = normal.seen.findIndex(({ texts }) => /reached\. Dinner/.test(texts[4]));
    expect(dinner).toBeGreaterThan(0);
    expect(blocked.seen[dinner].board).not.toEqual(normal.seen[dinner].board);
    late.seen.forEach((look, i) => expect(look.board, `look ${i}`).toEqual(blocked.seen[i].board));
  }
});

test('on a winter date the fog comes with the calendar, before the first draw', async ({ browser }) => {
  const open = async (route) => {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/scenes.js', (request) => route(request));
    await page.goto(server.origin);
    await page.evaluate(() => {
      document.body.innerHTML = '<cross-to-the-mess seed="4" date="2026-12-10" style="display:block;width:390px"></cross-to-the-mess>';
    });
    await page.addScriptTag({ url: `${server.origin}/dist/cross-to-the-mess.js` });
    return { page, errors, board: page.locator('cross-to-the-mess') };
  };
  const frame = async ({ board }) => {
    const canvas = board.locator('canvas');
    // The loading toast can disappear before ResizeObserver sizes the canvas.
    await expect(canvas).toHaveJSProperty('width', await canvas.evaluate((el) => el.clientWidth));
    return canvas.evaluate((el) => el.toDataURL());
  };

  let release;
  const foggy = await open((request) => new Promise((done) => (release = done)).then(() => request.continue()));
  await expect(foggy.board.locator('[data-el=toast]')).toContainText('Loading the campus calendar');
  release();
  await expect(foggy.board.locator('[data-el=toast]')).not.toContainText('Loading');

  const plain = await open((request) => request.abort());
  await expect(plain.board.locator('[data-el=toast]')).not.toContainText('Loading');
  expect(await frame(plain)).not.toEqual(await frame(foggy));
  // Without the fog the day still plays.
  await plain.board.locator('canvas').click({ position: { x: 5, y: 300 }, trial: true });
  await plain.board.locator('canvas').focus();
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowUp', 'ArrowUp']) await plain.page.keyboard.press(key); // Gargi block is above the start
  await expect(plain.board.locator('[data-el=clock]')).not.toHaveText('0:00');
  for (const { page, errors } of [foggy, plain]) {
    expect(errors).toEqual([]);
    await page.close();
  }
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
  // The board already has focus after Run again, so the hint skips "click the board".
  await board.locator('[data-el=overlay-btn]').click();
  await expect(board.getByText('Press an arrow key to start running').first()).toBeAttached();
  await expect(board.getByText('Click the board')).toHaveCount(0);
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
