import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';

let server;
test.beforeAll(async () => { server = await startFixtureServer(); });
test.afterAll(async () => { await server?.close(); });
test.beforeEach(async ({ page }) => {
  await page.goto(server.origin);
  await page.evaluate(async () => {
    await import('/src/index.js');
    const game = document.createElement('cross-to-the-mess');
    game.setAttribute('theme', 'violet');
    document.body.replaceChildren(game);
  });
});

const colors = (game) => [
  game.style.getPropertyValue('--accent'),
  game.style.getPropertyValue('--accent-text'),
];

test('changing the theme attribute updates the accent and readable text colour', async ({ page }) => {
  const game = page.locator('cross-to-the-mess');
  expect(await game.evaluate(colors)).toEqual(['#6435c9', '#fff']);
  await game.evaluate((element) => element.setAttribute('theme', 'yellow'));
  expect(await game.evaluate(colors)).toEqual(['#fbbd08', '#000']);
  await game.evaluate((element) => element.setAttribute('theme', 'black'));
  expect(await game.evaluate(colors)).toEqual(['#1b1c1d', '#fff']);
});

test('a storage event cannot override an explicit theme', async ({ page, context }) => {
  await page.evaluate(() => {
    window.themeStorageReceived = new Promise((resolve) => {
      window.addEventListener('storage', (event) => resolve(event.key), { once: true });
    });
  });
  const otherTab = await context.newPage();
  await otherTab.goto(server.origin);
  await otherTab.evaluate(() => localStorage.setItem('selectedColor', 'yellow'));
  expect(await page.evaluate(() => window.themeStorageReceived)).toBe('selectedColor');

  const game = page.locator('cross-to-the-mess');
  expect(await game.evaluate(colors)).toEqual(['#6435c9', '#fff']);
  await game.evaluate((element) => element.removeAttribute('theme'));
  expect(await game.evaluate(colors)).toEqual(['#fbbd08', '#000']);
});
