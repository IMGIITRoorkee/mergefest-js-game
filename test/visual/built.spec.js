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
