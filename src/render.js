import { COLS, ROWS, WIN_PAUSE } from './game/config.js';
import { drawSnack, drawKnocked, drawFx, drawBanner } from './sprites/effects.js';
import { isBlocked } from './game/level.js';
import { drawDinner, drawDinnerText, dinnerSpot } from './sprites/meal.js';
import { SPRITES, drawStudent, drawGround, drawTree, drawLamp, drawLandmark, glow } from './sprites/index.js';

const LAMP = 'rgba(255,196,110,0.22)';
const HEADLIGHT = 'rgba(255,240,190,0.16)';
const FLOOD = 'rgba(210,225,255,0.16)';
const MIN_TILE = 34; // px; on narrow screens the camera pans sideways instead
const FOLLOW = 0.62; // keep the student this far down the view

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Where the camera should look so the student stays in view. When the whole
// map fits, it is centred instead.
function target(pos, view, size) {
  if (view >= size) return (size - view) / 2;
  return clamp(pos, 0, size - view);
}

// Draws the part of the campus the camera can see, once per frame.
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let size = { width: 0, height: 0, dpr: 1 };
  const cam = { x: 0, y: 0, level: null };
  const knock = { at: null, start: 0 };
  const scenery = { canvas: document.createElement('canvas'), level: null, closed: false };
  let vignette = null;
  let accent = null;
  const still = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function repaint() {
    scenery.level = null;
  }
  scenery.canvas.addEventListener('contextrestored', repaint); // it comes back blank

  // Runs `draw` with tile units: (0, 0) at (x, y) tiles, one tile = 1.
  function inTiles(ctx, T, x, y, flip, draw) {
    ctx.save();
    ctx.translate(x * T, y * T);
    ctx.scale(flip ? -T : T, T);
    draw();
    ctx.restore();
  }

  // Everything that doesn't move, for the whole map. Painted once and then
  // copied to the board each frame.
  function paintScenery(T, level) {
    const { canvas } = scenery;
    scenery.level = level;
    scenery.closed = level.closed;
    canvas.width = Math.ceil(COLS * T * size.dpr);
    canvas.height = Math.ceil(ROWS * T * size.dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(size.dpr, size.dpr);
    level.lanes.forEach((_, r) => drawGround(ctx, T, level.lanes, r, level));
    level.lanes.forEach((lane, r) => {
      if (lane.trees) for (const c of lane.trees) inTiles(ctx, T, c, r, false, () => drawTree(ctx));
      if (lane.blocks) for (const b of lane.blocks) drawLandmark(ctx, T, b.id, b.col, r, b.w);
      if (lane.lamps) {
        if (!isBlocked(lane, 0)) inTiles(ctx, T, 0.2, r + 0.5, false, () => drawLamp(ctx));
        if (!isBlocked(lane, COLS - 1)) inTiles(ctx, T, COLS - 0.2, r + 0.5, false, () => drawLamp(ctx));
      }
    });
  }

  function draw(state) {
    if (!size.width) return;
    const T = Math.max(size.width / COLS, MIN_TILE);
    const viewCols = size.width / T;
    const viewRows = size.height / T;
    const { lanes } = state.level;

    const p = state.player;
    const t = 1 - (1 - p.hop) ** 2;
    const px = p.fromCol + (p.col - p.fromCol) * t + 0.5;
    const py = p.fromRow + (p.row - p.fromRow) * t + 0.5;

    const tx = target(px - viewCols / 2, viewCols, COLS);
    const ty = target(py - viewRows * FOLLOW, viewRows, ROWS);
    if (cam.level !== state.level) {
      cam.level = state.level; // a new day: jump straight to the start
      cam.x = tx;
      cam.y = ty;
    } else {
      cam.x += (tx - cam.x) * 0.15;
      cam.y += (ty - cam.y) * 0.15;
    }

    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.fillStyle = '#1b1838';
    ctx.fillRect(0, 0, size.width, size.height);
    const now = performance.now() / 1000;
    const shake = still ? 0 : state.shake * 0.5;
    const ox = cam.x + (Math.random() - 0.5) * shake;
    const oy = cam.y + (Math.random() - 0.5) * shake;
    // Whole device pixels, so the copied scenery stays sharp.
    const left = Math.round(-ox * T * size.dpr);
    const top = Math.round(-oy * T * size.dpr);
    if (scenery.level !== state.level || scenery.closed !== state.level.closed) paintScenery(T, state.level);
    ctx.setTransform(1, 0, 0, 1, left, top);
    ctx.drawImage(scenery.canvas, 0, 0);
    ctx.setTransform(size.dpr, 0, 0, size.dpr, left, top);

    const first = Math.max(0, Math.floor(cam.y) - 1);
    const last = Math.min(ROWS - 1, Math.ceil(cam.y + viewRows) + 1);
    const visible = [];
    for (let r = first; r <= last; r++) visible.push(r);
    const from = Math.max(0, cam.x) - 0.2;
    const to = Math.min(COLS, cam.x + viewCols) + 0.2;

    for (const r of visible) {
      const lane = lanes[r];
      for (const s of lane.snacks || []) inTiles(ctx, T, s.col + 0.5, r + 0.5, false, () => drawSnack(ctx, s.kind, still ? 0 : now + s.col));
      if (!lane.ents) continue;
      for (const e of lane.ents) {
        if (e.x > to || e.x + e.len < from) continue;
        const sprite = SPRITES[e.kind || lane.kind];
        inTiles(ctx, T, e.x + e.len / 2, r + 0.5, lane.dir < 0, () => sprite(ctx, e, lane));
      }
    }

    const dinner = state.mode === 'won' && state.meal;
    const eaten = WIN_PAUSE - state.wait;
    if (dinner) {
      drawDinner(ctx, T, COLS, eaten, WIN_PAUSE, { x: px, y: py }, still, state.meal.place);
    } else {
      if (state.hurtAt !== knock.at) {
        knock.at = state.hurtAt;
        knock.start = now;
      }
      const h = state.hurtAt;
      if (h) {
        inTiles(ctx, T, h.col + 0.5, h.row + 0.5, false, () => drawKnocked(ctx, h.face, now - knock.start));
      } else {
        const blink = state.safe > 0 && Math.floor(state.safe * 10) % 2 === 1;
        const arc = Math.sin(p.hop * Math.PI);
        if (!blink) {
          inTiles(ctx, T, px, py, false, () => {
            ctx.scale(1 - 0.1 * arc, 1 + 0.14 * arc); // stretch mid-hop
            drawStudent(ctx, p.face, arc * 0.16);
          });
        }
      }
    }

    // Night lighting: lamps, floodlights, headlights and buildings.
    ctx.globalCompositeOperation = 'lighter';
    for (const r of visible) {
      const lane = lanes[r];
      const y = (r + 0.5) * T;
      if (lane.type === 'mess') {
        const mid = Math.floor(COLS / 2);
        if (!state.level.closed) glow(ctx, (mid + 0.5) * T, 0.8 * T, 1.8 * T, 'rgba(255,180,90,0.24)');
        glow(ctx, (mid + 3.5) * T, 0.7 * T, 1.9 * T, 'rgba(255,200,110,0.22)');
      }
      if (lane.lamps) {
        glow(ctx, 0.2 * T, y, 1.3 * T, LAMP);
        glow(ctx, (COLS - 0.2) * T, y, 1.3 * T, LAMP);
      }
      if (lane.type === 'ground' || lane.type === 'field') {
        glow(ctx, 0.3 * T, y, 2 * T, FLOOD);
        glow(ctx, (COLS - 0.3) * T, y, 2 * T, FLOOD);
      }
      for (const b of lane.blocks || []) {
        const gold = b.id === 'thomason';
        glow(ctx, (b.col + b.w / 2) * T, y, (b.w / 2 + 0.6) * T, gold ? 'rgba(255,200,90,0.22)' : 'rgba(255,210,150,0.12)');
      }
      if (lane.kind === 'rickshaw' || lane.kind === 'scooter') {
        for (const e of lane.ents) {
          const front = lane.dir > 0 ? e.x + e.len : e.x;
          glow(ctx, (front + lane.dir * 0.35) * T, y, 0.8 * T, HEADLIGHT);
        }
      }
    }
    for (const r of visible) {
      for (const s of lanes[r].snacks || []) glow(ctx, (s.col + 0.5) * T, (r + 0.5) * T, 0.6 * T, 'rgba(255,220,140,0.2)');
    }
    if (dinner) {
      const spot = dinnerSpot(COLS, state.meal.place);
      glow(ctx, spot.x * T, spot.tableY * T, 1.5 * T, 'rgba(255,190,110,0.16)');
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const f of state.fx) drawFx(ctx, T, f);
    if (dinner) drawDinnerText(ctx, T, COLS, eaten, state.meal, still);

    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    const W = size.width;
    const H = size.height;
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);

    if (state.banner) {
      if (!accent) accent = getComputedStyle(canvas).getPropertyValue('--accent').trim() || '#6435c9';
      drawBanner(ctx, W, state.banner, accent);
    }
  }

  return {
    resize(next) {
      size = next;
      const { width: W, height: H } = size;
      vignette = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75);
      vignette.addColorStop(0, 'rgba(18,14,44,0)');
      vignette.addColorStop(1, 'rgba(18,14,44,0.45)');
      repaint();
    },
    repaint,
    draw,
  };
}
