import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
let server;
test.beforeAll(async () => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root });
  server = await startFixtureServer();
});
test.afterAll(async () => { await server?.close(); });

async function open(page, attributes) {
  await page.setViewportSize({ width: 390, height: 680 });
  await page.goto(server.origin);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate((attributes) => {
    localStorage.setItem('cross-to-the-mess:muted', '1');
    Math.random = () => 41 / 2147483646;
    window.soundStarts = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.soundStarts++;
      return start.apply(this, args);
    };
    const board = document.createElement('cross-to-the-mess');
    for (const [name, value] of Object.entries(attributes)) board.setAttribute(name, value);
    board.setAttribute('lang', 'en');
    board.style.cssText = 'width:390px;--board-height:660px';
    document.body.replaceChildren(board);
  }, attributes);
  await page.addScriptTag({ url: server.origin + '/dist/cross-to-the-mess.js' });
  const board = page.locator('cross-to-the-mess');
  await expect(board.locator('canvas')).toBeVisible();
  await expect(board.locator('[data-el=live]')).toContainText('start running');
  return board;
}

// The keys are only listened to once the board is seen on screen, which can be
// just after it first draws, so press until the step counts.
async function firstStep(page, board) {
  await board.locator('canvas').focus();
  await expect(async () => {
    await page.keyboard.press('ArrowLeft');
    expect(await board.evaluate(el => el.game.state.mode)).toBe('play');
  }).toPass();
}

for (const [date, phrase] of [
  ['2026-11-08', 'Diwali! Watch for faster dogs.'],
  ['2026-11-13', 'Endsems! Students crowd the library path.'],
  ['2026-12-05', 'Winter break. Fewer joggers, more fog.'],
]) {
  test(`built calendar night ${date} is announced, including on a muted phone`, async ({ page }) => {
    let downloads = 0;
    page.on('request', request => { if (request.url().endsWith('/dist/calendar.js')) downloads++; });
    const board = await open(page, { seed: '42', date });
    expect(downloads).toBe(1);
    await expect(board.locator('[data-el=mute]')).toHaveAttribute('aria-pressed', 'true');
    await firstStep(page, board);
    await expect(board.locator('[data-el=live]')).toContainText(phrase);
    expect(await page.evaluate(() => window.soundStarts)).toBe(0);
  });
}

test('a fixed seed without a date preserves the ordinary campus even on Diwali', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-07T18:30:00Z'));
  let downloads = 0;
  page.on('request', request => { if (request.url().endsWith('/dist/calendar.js')) downloads++; });
  const board = await open(page, { seed: '42' });
  await firstStep(page, board);
  await expect(board.locator('[data-el=live]')).toContainText('Day 1');
  await expect(board.locator('[data-el=live]')).not.toContainText('Diwali');
  expect(downloads).toBe(0);
});

async function lose(board) {
  await board.evaluate(el => {
    const game = el.game;
    game.state.lives = 1;
    for (let i = 0; i < 400 && game.state.mode !== 'over'; i++) {
      const up = i % 12 < 8;
      game.move(up ? 0 : Math.floor(i / 24) % 2 ? -1 : 1, up ? -1 : 0);
      for (let tick = 0; tick < 14 && game.state.mode !== 'over'; tick++) game.step(1 / 60);
    }
  });
  await expect(board.locator('[data-el=overlay]')).toBeVisible();
}

test('daily results still appear and can be copied after loading the date module', async ({ page }) => {
  const board = await open(page, { daily: '', date: '2026-11-12' });
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text) { window.copied = text; } } });
  });
  await lose(board);
  const result = board.locator('[data-el=result]');
  await expect(result).toContainText('Cross to the Mess · 2026-11-12');
  await board.getByRole('button', { name: 'Copy result' }).click();
  await expect(board.locator('[data-el=overlay-text]')).toHaveText('Copied');
  expect(await page.evaluate(() => window.copied)).toBe(await result.textContent());
  await board.getByRole('button', { name: 'Run again' }).click();
  await expect(result).toBeHidden();
});

test('the board shows a loading message while the date module downloads', async ({ page }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/dist/calendar.js', async route => {
    await gate;
    await route.continue();
  });
  const mounting = open(page, { date: '2026-11-08', seed: '42' });
  try {
    const board = page.locator('cross-to-the-mess');
    await expect(board.locator('canvas')).toBeVisible();
    await expect(board.locator('[data-el=toast]')).toContainText('Loading the campus calendar');
    await expect(board.locator('[data-el=live]')).toContainText('Loading the campus calendar');
  } finally {
    release();
    await mounting;
  }
});

test('a failed calendar download leaves the game playable and keeps daily sharing', async ({ page }) => {
  await page.route('**/dist/calendar.js', route => route.abort());
  const board = await open(page, { daily: '', date: '2026-11-08' });
  await expect(board.locator('[data-el=toast]')).toContainText('Could not load special nights');
  await lose(board);
  await expect(board.locator('[data-el=overlay-text]')).toContainText('Could not load special nights');
  await expect(board.getByRole('button', { name: 'Copy result' })).toBeVisible();
});

test('the built game-over card shows the campus seed and calendar date for replay', async ({ page }) => {
  const board = await open(page, { seed: '42', date: '2026-11-08' });
  await lose(board);
  const text = board.locator('[data-el=overlay-text]');
  await expect(text).toContainText('Campus #42.');
  await expect(text).toContainText('Date: 2026-11-08.');
});

test('a run keeps its original night across IST midnight and refreshes on Run again', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-07T18:29:59Z'));
  const board = await open(page, {});
  await page.clock.setFixedTime(new Date('2026-11-07T18:30:00Z'));
  await firstStep(page, board);
  await expect(board.locator('[data-el=live]')).toContainText('Day 1');
  await expect(board.locator('[data-el=live]')).not.toContainText('Diwali');
  await lose(board);
  await board.getByRole('button', { name: 'Run again' }).click();
  await expect(board.locator('[data-el=live]')).toContainText('Diwali! Watch for faster dogs.');
});
