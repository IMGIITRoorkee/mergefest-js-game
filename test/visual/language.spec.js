import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';

// The demo can start while the language file is loading.
const englishPrompt = /^(?:Demo · )?Click the board, or Tab to it and press an arrow key, to start running$/;

// The language button on the built game, with the Hindi file in dist/lang/.
const root = fileURLToPath(new URL('../../', import.meta.url));

let server;
test.beforeAll(async () => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root });
  server = await startFixtureServer();
});
test.afterAll(async () => { await server?.close(); });

async function open(page, tag = '<cross-to-the-mess seed="42"></cross-to-the-mess>') {
  await page.goto(server.origin);
  await page.evaluate((html) => { document.body.innerHTML = html; }, tag);
  await page.addScriptTag({ url: `${server.origin}/dist/cross-to-the-mess.js` });
  const board = page.locator('cross-to-the-mess').first();
  const el = (name) => board.locator(`[data-el=${name}]`);
  return { board: board.locator('.board'), el };
}

test('the button switches a paused run to Hindi and back, and the choice is remembered', async ({ page }) => {
  let { board, el } = await open(page);
  await expect(board).toHaveAttribute('lang', 'en');
  await el('canvas').focus();
  await expect(async () => {
    await page.keyboard.press('ArrowLeft'); // does nothing until the board is seen to be on screen
    await expect(el('pause')).toBeEnabled({ timeout: 100 });
  }).toPass();
  await el('pause').click();
  await expect(el('overlay-title')).toHaveText('Paused');

  // Straight to the button: the pause card covers it for the mouse.
  await el('lang').dispatchEvent('click');
  await expect(board).toHaveAttribute('lang', 'hi');
  await expect(el('overlay-title')).toHaveText('खेल रुका है');
  await expect(el('lang')).toHaveText('EN');
  await expect(el('pause')).toHaveAttribute('aria-label', 'रोको');

  ({ board, el } = await open(page));
  await expect(board).toHaveAttribute('lang', 'hi');
  await el('lang').click();
  await expect(board).toHaveAttribute('lang', 'en');
  await expect(el('toast')).toHaveText(englishPrompt);
});

test('clicking again before the language has loaded asks for its file only once', async ({ page }) => {
  let asked = 0;
  let send;
  const ready = new Promise((resolve) => { send = resolve; });
  await page.route('**/lang/hi.js', async (route) => {
    asked++;
    await ready;
    await route.continue();
  });
  const { board, el } = await open(page);
  for (let i = 0; i < 3; i++) await el('lang').click();
  send();
  await expect(board).toHaveAttribute('lang', 'hi');
  expect(asked).toBe(1);
  expect(await page.locator('script[src$="lang/hi.js"]').count()).toBe(1);
});

test('the game stays in English if the file fails, and the next click tries again', async ({ page }) => {
  let fail = true;
  await page.route('**/lang/hi.js', (route) => (fail ? route.abort() : route.continue()));
  const { board, el } = await open(page);
  const failed = page.waitForEvent('requestfailed');
  await el('lang').click();
  await failed;
  await expect(board).toHaveAttribute('lang', 'en');
  await expect(el('toast')).toHaveText(englishPrompt);
  fail = false;
  await expect(async () => {
    await el('lang').click();
    await expect(board).toHaveAttribute('lang', 'hi', { timeout: 500 });
  }).toPass();
});

test.describe('in a browser set to Hindi', () => {
  test.use({ locale: 'hi-IN' });
  test('the game starts in Hindi, unless the page fixes the language', async ({ page }) => {
    let { board, el } = await open(page);
    await expect(board).toHaveAttribute('lang', 'hi');
    ({ board, el } = await open(page, '<cross-to-the-mess lang="en"></cross-to-the-mess>'));
    await expect(board).toHaveAttribute('lang', 'en');
    await expect(el('lang')).toBeHidden();
  });
});
