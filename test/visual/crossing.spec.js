import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';

let server;
test.beforeAll(async () => { server = await startFixtureServer(); });
test.afterAll(async () => { await server?.close(); });

// One move every ten ticks, with '-' for a wait. Stop just before the gate.
const right = 'UUUURURUUUURUUUUUUUUUURUUUU';
for (const { seed, route, width, height = 480, lang } of [
  { seed: 17, route: right, width: 320, lang: 'en' },
  { seed: 1818, route: 'LLLLUUUU-UUUUL-LU---UUUUU-UUUUUUUUU', width: 510, lang: 'hi' },
  { seed: 17, route: right, width: 960, height: 360, lang: 'hi' },
]) {
  test(`last warning and student clear the controls (${lang}, ${width}px)`, async ({ page }) => {
    if (lang === 'hi') await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(server.origin);
    await page.evaluate(async ({ seed, route, width, height, lang }) => {
      window.requestAnimationFrame = (fn) => { window.frame = fn; return 1; };
      await import('/src/index.js');
      if (lang === 'hi') await import('/src/lang/hi.js');
      const board = document.createElement('cross-to-the-mess');
      board.setAttribute('seed', seed);
      if (lang === 'hi') board.lang = lang;
      board.style.cssText = `width:${width}px;--board-height:${height}px`;
      document.body.replaceChildren(board);
      const root = board.shadowRoot;
      const canvas = root.querySelector('canvas');
      const ctx = canvas.getContext('2d');
      // Read the painted shirt and chevrons, including camera interpolation.
      let student, arrow;
      const { fill, stroke } = ctx;
      ctx.fill = function (...args) {
        if (this.fillStyle === '#3fb6a8') student = this.getTransform().f;
        fill.apply(this, args);
      };
      ctx.stroke = function (...args) {
        if (this.strokeStyle === '#ffdf54') arrow = this.getTransform().f;
        stroke.apply(this, args);
      };
      const moves = { U: [0, -1], L: [-1, 0], R: [1, 0] };
      let tick = 0;
      window.cross = (end) => {
        if (!tick) window.frame(0);
        while (tick < end) {
          // Exercise the longer closing message and a missing ID on a short board.
          if (height === 360 && tick === 186) {
            board.game.state.card = { col: 1, row: 20 };
            board.game.state.level.closesAt = 3.15;
          }
          const move = moves[route[tick / 10]];
          if (move) board.game.move(...move);
          student = arrow = null;
          window.frame(++tick * 1000 / 60 + 0.001);
        }
        const boxes = [...root.querySelectorAll('.chip, .toast.on')];
        const bottom = Math.max(...boxes.map((el) => el.getBoundingClientRect().bottom));
        return { student, arrow, row: board.game.state.player.row, bottom: bottom - canvas.getBoundingClientRect().top };
      };
    }, { seed, route, width, height, lang });
    await expect(page.locator('.board')).toHaveAttribute('lang', lang);
    await expect(page.locator('[data-el=id]')).toBeVisible();
    const canvas = page.locator('cross-to-the-mess canvas');
    await expect(canvas).toHaveAttribute('width', String(width));
    const warning = route.length * 10 - 21;
    const tile = Math.max(34, width / 15);
    if (height === 360) {
      const first = await page.evaluate(() => window.cross(243));
      await expect(page.locator('.toast.on')).toBeVisible();
      expect(first.arrow).toBeGreaterThan(first.bottom + 0.22 * tile);
    }
    for (const row of [3, 2, 1]) {
      const tick = warning + (3 - row) * 10;
      const frame = await page.evaluate((end) => window.cross(end), tick);
      expect(frame.row).toBe(row);
      expect(frame.student).toBeGreaterThan(frame.bottom + 0.35 * tile);
      expect(frame.student).toBeLessThan(height - 0.35 * tile);
      if (row === 3) {
        expect(frame.arrow).toBeGreaterThan(frame.bottom + 0.22 * tile);
        if (width === 510) {
          await page.evaluate(() => { document.body.firstElementChild.style.width = '320px'; });
          await expect(canvas).toHaveAttribute('width', '320');
        }
      }
    }
  });
}
