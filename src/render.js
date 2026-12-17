import { COLS, ROWS, WIN_PAUSE } from './game/config.js';
import { playerPosition } from './game/game.js';
import { drawSnack, drawKnocked, drawFx, drawBanner } from './sprites/effects.js';
import { isBlocked } from './game/level.js';
import { drawDinner, drawDinnerText, dinnerSpot } from './sprites/meal.js';
import { drawPuddle, drawRain, drawNotes, createDark, createFog, litSpots, hasHeadlight } from './sprites/nights.js';
import { SPRITES, drawStudent, drawGround, drawTree, drawLamp, drawLandmark, glow } from './sprites/index.js';

const LAMP = 'rgba(255,196,110,0.22)';
const HEADLIGHT = 'rgba(255,240,190,0.16)';
const FOG_LAMP = 'rgba(255,160,70,0.42)'; // in fog, lights are bigger and softer
const FOG_HEADLIGHT = 'rgba(255,236,180,0.3)';
const WET = 'rgba(255,236,180,0.5)';
const FAINT = 'rgba(190,205,255,0.14)'; // round things without a headlight, in a power cut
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
  let accent = null;
  let drawDark = null;
  let drawFog = null;
  const still = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Runs `draw` with tile units: (0, 0) at (x, y) tiles, one tile = 1.
  function inTiles(T, x, y, flip, draw) {
    ctx.save();
    ctx.translate(x * T, y * T);
    ctx.scale(flip ? -T : T, T);
    draw();
    ctx.restore();
  }

  function draw(state) {
    if (!size.width) return;
    const T = Math.max(size.width / COLS, MIN_TILE);
    const viewCols = size.width / T;
    const viewRows = size.height / T;
    const { lanes, night } = state.level;
    const dark = night === 'powercut';
    const fog = night === 'fog';

    const p = state.player;
    const pos = playerPosition(p, still);
    const px = pos.col + 0.5;
    const py = pos.row + 0.5;

    const tx = target(px - viewCols / 2, viewCols, COLS);
    const ty = target(py - viewRows * FOLLOW, viewRows, ROWS);
    if (cam.level !== state.level) {
      cam.level = state.level; // Snap to the target on a new day or after a resize.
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
    ctx.setTransform(size.dpr, 0, 0, size.dpr, -ox * T * size.dpr, -oy * T * size.dpr);

    const first = Math.max(0, Math.floor(cam.y) - 1);
    const last = Math.min(ROWS - 1, Math.ceil(cam.y + viewRows) + 1);
    const visible = [];
    for (let r = first; r <= last; r++) visible.push(r);

    for (const r of visible) drawGround(ctx, T, lanes, r, state.level);

    for (const r of visible) {
      const lane = lanes[r];
      for (const c of lane.puddles || []) inTiles(T, c + 0.5, r + 0.5, false, () => drawPuddle(ctx, still ? 0 : now + c));
      if (lane.trees) for (const c of lane.trees) inTiles(T, c, r, false, () => drawTree(ctx));
      if (lane.blocks) for (const b of lane.blocks) drawLandmark(ctx, T, b.id, b.col, r, b.w, dark);
      if (lane.lamps) {
        if (!isBlocked(lane, 0)) inTiles(T, 0.2, r + 0.5, false, () => drawLamp(ctx, !dark));
        if (!isBlocked(lane, COLS - 1)) inTiles(T, COLS - 0.2, r + 0.5, false, () => drawLamp(ctx, !dark));
      }
      for (const s of lane.snacks || []) inTiles(T, s.col + 0.5, r + 0.5, false, () => drawSnack(ctx, s.kind, still ? 0 : now + s.col));
      if (!lane.ents) continue;
      for (const e of lane.ents) {
        if (e.x > COLS + 0.2 || e.x + e.len < -0.2) continue;
        const sprite = SPRITES[e.kind || lane.kind];
        inTiles(T, e.x + e.len / 2, r + 0.5, (e.dir || lane.dir) < 0, () => sprite(ctx, e, lane));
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
        inTiles(T, h.col + 0.5, h.row + 0.5, false, () => drawKnocked(ctx, h.face, now - knock.start));
      } else {
        const blink = !still && state.safe > 0 && Math.floor(state.safe * 10) % 2 === 1;
        const arc = p.slide ? 0 : Math.sin(p.hop * Math.PI); // feet stay down in a slide
        if (!blink) {
          inTiles(T, px, py, false, () => {
            if (still && state.safe > 0) ctx.globalAlpha = 0.5;
            ctx.scale(1 - 0.1 * arc, 1 + 0.14 * arc); // stretch mid-hop
            drawStudent(ctx, p.face, arc * 0.16);
          });
        }
      }
    }

    const spot = dinner && dinnerSpot(COLS, state.meal.place);
    if (dark) {
      const spots = litSpots(lanes, visible);
      spots.push([px, py, 1.8, 1.8]);
      if (dinner) spots.push([spot.x, spot.tableY, 2.2, 1.6]);
      if (!drawDark) drawDark = createDark();
      ctx.save();
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      drawDark(ctx, size.width, size.height, T, ox, oy, spots);
      ctx.restore();
    }
    if (fog) {
      if (!drawFog) drawFog = createFog();
      ctx.save();
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      drawFog(ctx, size.width, size.height, T, ox, oy, px, py, still ? 0 : now);
      ctx.restore();
    }

    // Night lighting: lamps, floodlights, headlights and buildings. A power cut
    // leaves only the floodlights and headlights.
    ctx.globalCompositeOperation = 'lighter';
    for (const r of visible) {
      const lane = lanes[r];
      const y = (r + 0.5) * T;
      if (lane.type === 'mess' && !dark) {
        const mid = Math.floor(COLS / 2);
        if (!state.level.closed) glow(ctx, (mid + 0.5) * T, 0.8 * T, 1.8 * T, 'rgba(255,180,90,0.24)');
        glow(ctx, (mid + 3.5) * T, 0.7 * T, 1.9 * T, 'rgba(255,200,110,0.22)');
      }
      if (lane.lamps && !dark) {
        const [reach, color] = fog ? [1.9, FOG_LAMP] : [1.3, LAMP];
        glow(ctx, 0.2 * T, y, reach * T, color);
        glow(ctx, (COLS - 0.2) * T, y, reach * T, color);
      }
      if (lane.type === 'ground' || lane.type === 'field') {
        glow(ctx, 0.3 * T, y, 2 * T, FLOOD);
        glow(ctx, (COLS - 0.3) * T, y, 2 * T, FLOOD);
      }
      for (const b of (!dark && lane.blocks) || []) {
        const gold = b.id === 'thomason';
        glow(ctx, (b.col + b.w / 2) * T, y, (b.w / 2 + 0.6) * T, gold ? 'rgba(255,200,90,0.22)' : 'rgba(255,210,150,0.12)');
      }
      if (hasHeadlight(lane)) {
        for (const e of lane.ents) {
          const front = lane.dir > 0 ? e.x + e.len : e.x;
          glow(ctx, (front + lane.dir * 0.35) * T, y, (fog ? 1.4 : 0.8) * T, fog ? FOG_HEADLIGHT : HEADLIGHT);
          // On a wet road the light also shines back up, in a long streak.
          if (night === 'rain') inTiles(T, front + lane.dir * 0.35, r + 0.75, false, () => {
            ctx.scale(0.35, 1);
            glow(ctx, 0, 0, 0.9, WET);
          });
        }
      } else if (dark) {
        for (const e of lane.ents || []) glow(ctx, (e.x + e.len / 2) * T, y, (e.len / 2 + 0.4) * T, FAINT);
      }
    }
    for (const r of visible) {
      for (const s of lanes[r].snacks || []) glow(ctx, (s.col + 0.5) * T, (r + 0.5) * T, 0.6 * T, 'rgba(255,220,140,0.2)');
    }
    if (dinner) {
      glow(ctx, spot.x * T, spot.tableY * T, 1.5 * T, 'rgba(255,190,110,0.16)');
    }
    ctx.globalCompositeOperation = 'source-over';
    if (night === 'thomso') inTiles(T, 0, lanes.findIndex((l) => l.type === 'field'), false, () => drawNotes(ctx, now, still));
    for (const f of state.fx) drawFx(ctx, T, f);
    if (dinner) drawDinnerText(ctx, T, COLS, eaten, state.meal, still);

    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    const W = size.width;
    const H = size.height;
    if (night === 'rain') drawRain(ctx, W, H, now, still);
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(18,14,44,0)');
    v.addColorStop(1, 'rgba(18,14,44,0.45)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);

    if (state.banner) {
      if (!accent) accent = getComputedStyle(canvas).getPropertyValue('--accent').trim() || '#6435c9';
      drawBanner(ctx, W, state.banner, accent);
    }
  }

  return {
    resize(next) {
      size = next;
      cam.level = null;
    },
    draw,
  };
}
