import { SPRITES, drawBike, drawStand, drawStudent, drawGround, drawTree, drawLamp, drawLandmark, glow, inTiles, rect } from './sprites/index.js';
import { COLS, ROWS, SAFE_TIME, WIN_PAUSE, HOP_TIME } from './game/config.js';
import { CUE_TIME, KINDS } from './game/kinds.js';
import { lang } from './i18n/t.js';
import { playerPosition, rushMeter } from './game/game.js';
import { drawTrafficCue } from './sprites/traffic-cue.js';
import { drawFielder } from './sprites/cricket.js';
import { drawSnack, drawKnocked, drawFx, drawBanner, drawRush } from './sprites/effects.js';
import { drawPuddle, lampsAt, hasHeadlight } from './sprites/nights.js';
import { isBlocked } from './game/level.js';
import { drawDinnerText, dinnerSpot, dinnerPosition } from './sprites/meal.js';

const LAMP = 'rgba(255,196,110,0.22)';
const HEADLIGHT = 'rgba(255,240,190,0.16)';
const FOG_LAMP = 'rgba(255,160,70,0.42)'; // in fog, lights are bigger and softer
const FOG_HEADLIGHT = 'rgba(255,236,180,0.3)';
const WET = 'rgba(255,236,180,0.5)';
const FAINT = 'rgba(190,205,255,0.14)'; // round things without a headlight, in a power cut
const FLOOD = 'rgba(210,225,255,0.16)';
const DAY = '#3c4a20'; // the light a morning adds to the ground
const MIN_TILE = 34; // px; on narrow screens the camera pans sideways instead
const FOLLOW = 0.62; // keep the student this far down the view

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const blend = (from, to, alpha) => from + (to - from) * alpha;
const hopArc = (p) => p.slide ? 0 : Math.sin(p.hop * Math.PI);

// The table and plate at dinner and the looks of special nights are in
// scenes.js, fetched once someone plays. Until it arrives, and if it never
// does, those are drawn plainer and the rules are the same. A failed fetch is
// tried again by the next call.
let scenes = null;
let fetching = null;
export function loadScenes() {
  fetching ??= import('./scenes.js').then((module) => {
    scenes = module;
  }, () => {
    fetching = null;
  });
  return fetching;
}

// Where the camera should look so the student stays in view. When the whole
// map fits, it is centred instead.
function target(pos, view, size) {
  if (view >= size) return (size - view) / 2;
  return clamp(pos, 0, size - view);
}

// Draws the part of the campus the camera can see, once per frame.
export function createRenderer(canvas, getCalendar) {
  const ctx = canvas.getContext('2d');
  let size = { width: 0, height: 0, dpr: 1 };
  const cam = { x: 0, y: 0, player: null, clock: 0 };
  const knock = { at: null, start: 0 };
  const rushUp = { mult: 1, at: -9 };
  let background, vignette;
  let campusLevel, closed, signs;
  const vehicles = new Map();
  let accent = null;
  let keepOut = [];
  let hudBottom = 0;
  let drawDark = null;
  let drawFog = null;
  // What scenes.js had brought when the day, and the dinner, began. A file that
  // arrives later waits for the next one, so nothing appears halfway through.
  let dayLevel, dayScenes, dinnerMeal, dinnerScenes;
  const previousX = new WeakMap();
  let previousLevel, previousPlayer, previousPosition, previousArc, previousSlide;
  let previousMeal, previousWait;

  // Save only the values that need blending before the rules mutate them.
  function capture(state) {
    previousLevel = state.level;
    previousPlayer = state.player;
    previousPosition = playerPosition(previousPlayer);
    previousArc = hopArc(previousPlayer);
    previousSlide = previousPlayer.slide;
    previousMeal = state.meal;
    previousWait = state.wait;
    for (const lane of previousLevel.lanes) {
      if (lane.ents) for (const e of lane.ents) previousX.set(e, e.x);
    }
  }

  function drawCampus(ctx, T, level, rows) {
    const { lanes, morning } = level;
    const dark = morning || level.night === 'powercut';
    for (const r of rows) drawGround(ctx, T, lanes, r, level);
    if (morning) {
      // Daylight, on all the ground but the mess, before anything stands on it.
      ctx.globalCompositeOperation = 'lighter';
      rect(ctx, 0, T, COLS * T, ROWS * T, DAY);
      ctx.globalCompositeOperation = 'source-over';
    }

    for (const r of rows) {
      const lane = lanes[r];
      if (lane.trees) for (const c of lane.trees) inTiles(ctx, T, c, r, () => drawTree(ctx));
      if (lane.blocks) for (const b of lane.blocks) drawLandmark(ctx, T, b.id, b.col, r, b.w, dark);
      for (const x of lampsAt(lane)) inTiles(ctx, T, x, r + 0.5, () => drawLamp(ctx, !dark));
    }
    getCalendar?.()?.paint(ctx, T, level, rows);
  }

  function cacheCampus(T, level) {
    const scale = T * size.dpr;
    // Limit the extra RGBA surface to 8 MiB. Draw directly on larger displays.
    const w = Math.round(COLS * scale);
    const h = Math.round(ROWS * scale);
    if (w * h > 2 ** 21) return null;
    const layer = background || document.createElement('canvas');
    if (!background) {
      layer.width = w;
      layer.height = h;
    }
    const brush = layer.getContext('2d');
    if (!brush) return null;
    brush.setTransform(w / (COLS * T), 0, 0, h / (ROWS * T), 0, 0);
    brush.clearRect(0, 0, COLS * T, ROWS * T);
    drawCampus(brush, T, level, Array.from(level.lanes.keys()));
    return layer;
  }

  // These vehicles move but their artwork never changes with animation phase.
  function drawEntity(kind, e, lane, T) {
    const sprite = SPRITES[kind];
    if (!background || (kind !== 'rickshaw' && kind !== 'scooter' && kind !== 'buggy')) {
      return sprite(ctx, e, lane);
    }
    const key = kind === 'scooter' ? kind : kind + e.look;
    let image = vehicles.get(key);
    if (!image) {
      const scale = T * size.dpr;
      image = document.createElement('canvas');
      image.width = Math.ceil((e.len + 0.4) * scale);
      image.height = Math.ceil(1.4 * scale);
      const brush = image.getContext('2d');
      if (!brush) return sprite(ctx, e, lane);
      brush.setTransform(scale, 0, 0, scale, image.width / 2, image.height / 2);
      sprite(brush, e, lane);
      vehicles.set(key, image);
    }
    const w = image.width / (T * size.dpr);
    const h = image.height / (T * size.dpr);
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
  }

  // Draws outside the animation loop still follow the simulation clock.
  function draw(state, still = false, alpha = 1, elapsed = state.clock - cam.clock) {
    if (!size.width) return;
    const T = Math.max(size.width / COLS, MIN_TILE);
    const viewCols = size.width / T;
    const viewRows = size.height / T;
    const { lanes, night, storm, morning, cycleStand } = state.level;
    const dark = night === 'powercut' || Boolean(storm);
    const wet = night === 'rain' || Boolean(storm);
    const fog = night === 'fog' || night === 'winter';
    if (state.level !== dayLevel) [dayLevel, dayScenes] = [state.level, scenes];
    if (state.level !== previousLevel) alpha = 1;
    const entityX = (e) => {
      if (alpha === 1) return e.x;
      const from = previousX.get(e) ?? e.x;
      // Both ends of a wrap are off board. A blend would cross the whole lane.
      return Math.abs(e.x - from) > COLS ? e.x : blend(from, e.x, alpha);
    };

    const p = state.player;
    const pos = playerPosition(p, still);
    let arc = hopArc(p);
    if (alpha < 1 && p === previousPlayer && !state.hurtAt && !(still && (p.slide || previousSlide))) {
      pos.col = blend(previousPosition.col, pos.col, alpha);
      pos.row = blend(previousPosition.row, pos.row, alpha);
      arc = blend(previousArc, arc, alpha);
    }
    const dinner = state.mode === 'won' && state.meal;
    if (dinner !== dinnerMeal) [dinnerMeal, dinnerScenes] = [dinner, scenes];
    const wait = dinner === previousMeal && alpha < 1 ? blend(previousWait, state.wait, alpha) : state.wait;
    const eaten = WIN_PAUSE - wait;
    const spot = dinner && dinnerSpot(COLS, dinner.place);
    const from = { x: pos.col + 0.5, y: pos.row + 0.5 };
    const student = dinner ? dinnerPosition(spot, from, eaten, still) : from;
    const { x: px, y: py } = student;

    const tx = target(px - viewCols / 2, viewCols, COLS);
    // Follow within the area below the controls, including on short boards.
    // Shift back to canvas coordinates so row 0 can sit below the HUD.
    const inset = hudBottom / T;
    const usable = viewRows - inset;
    let ty = target(py - usable * FOLLOW, usable, ROWS) - inset;
    if (dinner) ty = Math.min(ty, -inset);
    if (state.practice || dinner || cam.player !== p) {
      cam.player = p; // A new day, respawn or resize starts a fresh view.
      cam.x = tx;
      cam.y = ty;
    } else {
      const follow = 1 - 0.85 ** (elapsed * 60);
      cam.x = blend(cam.x, tx, follow);
      cam.y = blend(cam.y, ty, follow);
    }
    // On a short board the camera can still be catching up when an arrow
    // appears. Its top is 0.55 tiles above the lane centre. Keep the student
    // on screen too if there isn't room for both.
    if (inset && !dinner) {
      for (const f of state.fx) {
        if (f.type === 'traffic') cam.y = Math.max(py + 0.5 - viewRows, Math.min(cam.y, f.y - 0.55 - inset));
      }
    }
    cam.clock = state.clock;

    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    rect(ctx, 0, 0, size.width, size.height, '#1b1838');
    const now = performance.now() / 1000;
    const shake = still ? 0 : state.shake * 0.5;
    const ox = cam.x + (Math.random() - 0.5) * shake;
    const oy = cam.y + (Math.random() - 0.5) * shake;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, -ox * T * size.dpr, -oy * T * size.dpr);

    const first = Math.max(0, Math.floor(cam.y) - 1);
    const last = Math.min(ROWS - 1, Math.ceil(cam.y + viewRows) + 1);
    const visible = [];
    for (let r = first; r <= last; r++) visible.push(r);

    // Keep the changing sprites and lights out of the background.
    // Measuring a sign may start a web font load. Draw directly until it settles.
    if (document.fonts?.status === 'loading') {
      campusLevel = background = null;
    } else if (campusLevel !== state.level || closed !== state.level.closed || signs !== lang) {
      background = cacheCampus(T, state.level);
      campusLevel = state.level;
      closed = state.level.closed;
      signs = lang;
    }
    if (background) ctx.drawImage(background, 0, 0, COLS * T, ROWS * T);
    else drawCampus(ctx, T, state.level, visible);

    for (const r of visible) {
      // Allow for sprites extending beyond their lane and for camera shake.
      if (r + 1.5 < oy || r - 0.5 > oy + viewRows) continue;
      const lane = lanes[r];
      if (cycleStand?.row === r) inTiles(ctx, T, cycleStand.col + 0.5, r + 0.5, () => drawStand(ctx));
      for (const c of lane.puddles || []) inTiles(ctx, T, c + 0.5, r + 0.5, () => drawPuddle(ctx, still ? 0 : now + c));
      for (const s of lane.snacks || []) inTiles(ctx, T, s.col + 0.5, r + 0.5, () => drawSnack(ctx, s.kind, still ? 0 : now + s.col));
      for (let i = 0; i < lane.fielders?.length; i++) {
        const x = lane.fielders[i] + (i ? -1 : 1) * (still ? Math.round(lane.match.shift) : lane.match.shift);
        inTiles(ctx, T, x + 0.5, r + 0.5, () => drawFielder(ctx), i);
      }
      // Class is over: students stand about outside the LHC. Nothing here can hit.
      if (morning && lane.type === 'start') for (const x of [3, 12]) inTiles(ctx, T, x, r + 0.4, () => SPRITES.crowd(ctx, { phase: 0, look: x }));
      if (!lane.ents) continue;
      for (const e of lane.ents) {
        const x = entityX(e);
        if (x > COLS + 0.2 || x + e.len < -0.2) continue;
        if (x > ox + viewCols + 0.3 || x + e.len < ox - 0.3) continue;
        inTiles(ctx, T, x + e.len / 2, r + 0.5, () => {
          if (e.cue === 'lean') ctx.rotate(0.13);
          drawEntity(e.kind || lane.kind, e, lane, T);
        }, (e.dir || lane.dir) < 0);
      }
    }

    if (dinner) {
      if (dinnerScenes) dinnerScenes.drawDinner(ctx, T, spot, eaten, WIN_PAUSE, student, still, dinner);
      else inTiles(ctx, T, px, py, () => drawStudent(ctx, student.face, 0));
    } else {
      if (state.hurtAt !== knock.at) {
        knock.at = state.hurtAt;
        knock.start = now;
      }
      const h = state.hurtAt;
      if (h) {
        inTiles(ctx, T, h.col + 0.5, h.row + 0.5, () => drawKnocked(ctx, h.face, now - knock.start, still));
      } else {
        const blink = !still && state.safe > 0 && Math.floor(state.safe * 10) % 2 === 1;
        if (!blink) {
          inTiles(ctx, T, px, py, () => {
            if (still && state.safe > 0) {
              // Show the remaining protection without blinking.
              rect(ctx, -0.39, -0.82, 0.78, 0.14, '#172338');
              rect(ctx, -0.36, -0.79, 0.72 * state.safe / SAFE_TIME, 0.08, '#80ffde');
              ctx.globalAlpha = 0.5;
            }
            ctx.scale(1 - 0.1 * arc, 1 + 0.14 * arc); // stretch mid-hop
            if (state.cycle) {
              ctx.save();
              if (p.face === 3) ctx.scale(-1, 1);
              drawBike(ctx);
              ctx.restore();
              ctx.translate(0, -0.16); // up on the saddle
            }
            drawStudent(ctx, p.face, arc * 0.16, p.demo);
          });
        }
      }
    }

    if (dark && dayScenes) {
      const { litSpots, createDark, stormLight } = dayScenes;
      const spots = litSpots(lanes, visible, storm, entityX);
      spots.push([px, py, 1.8, 1.8]);
      if (dinner) spots.push([spot.x, spot.tableY, 2.2, 1.6]);
      if (!drawDark) drawDark = createDark();
      ctx.save();
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      const light = storm ? stormLight(storm.age, still) : 0;
      ctx.globalAlpha = 1 - light;
      drawDark(ctx, size.width, size.height, T, ox, oy, spots);
      if (light && !still) {
        ctx.globalAlpha = 0.35 * light;
        rect(ctx, 0, 0, size.width, size.height, '#e6ebff');
      }
      ctx.restore();
    }
    if (fog && dayScenes) {
      if (!drawFog) drawFog = dayScenes.createFog();
      ctx.save();
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      drawFog(ctx, size.width, size.height, T, ox, oy, px, py, still ? 0 : now);
      ctx.restore();
    }

    // Night lighting: lamps, floodlights, headlights and buildings. A power cut
    // leaves only the floodlights and headlights, a storm the lamps as well.
    // None of them are on in the morning.
    ctx.globalCompositeOperation = 'lighter';
    const lit = morning ? [] : visible;
    for (const r of lit) {
      const lane = lanes[r];
      const y = (r + 0.5) * T;
      if (lane.type === 'mess' && !dark) {
        const mid = Math.floor(COLS / 2);
        if (!state.level.closed) glow(ctx, (mid + 0.5) * T, 0.8 * T, 1.8 * T, 'rgba(255,180,90,0.24)');
        glow(ctx, (mid + 3.5) * T, 0.7 * T, 1.9 * T, 'rgba(255,200,110,0.22)');
      }
      if (!dark || storm) {
        const [reach, color] = fog ? [1.9, FOG_LAMP] : [1.3, LAMP];
        for (const x of lampsAt(lane)) glow(ctx, x * T, y, reach * T, color);
      }
      if (lane.type === 'ground' || lane.type === 'field') {
        for (const x of [0.3, COLS - 0.3]) glow(ctx, x * T, y, 2 * T, FLOOD);
      }
      for (const b of (!dark && lane.blocks) || []) {
        const gold = b.id === 'thomason';
        glow(ctx, (b.col + b.w / 2) * T, y, (b.w / 2 + 0.6) * T, gold ? 'rgba(255,200,90,0.22)' : 'rgba(255,210,150,0.12)');
      }
      if (hasHeadlight(lane)) {
        for (const e of lane.ents) {
          const x = entityX(e) + (lane.dir > 0 ? e.len : 0) + lane.dir * 0.35;
          const [reach, color] = fog ? [1.4, FOG_HEADLIGHT] : [0.8, HEADLIGHT];
          if (x + reach < ox || x - reach > ox + viewCols) continue;
          glow(ctx, x * T, y, reach * T, color);
          // On a wet road the light also shines back up, in a long streak.
          if (wet) inTiles(ctx, T, x, r + 0.75, () => {
            ctx.scale(0.35, 1);
            glow(ctx, 0, 0, 0.9, WET);
          });
        }
      } else if (dark) {
        for (const e of lane.ents || []) glow(ctx, (entityX(e) + e.len / 2) * T, y, (e.len / 2 + 0.4) * T, FAINT);
      }
    }
    for (const r of lit) {
      for (const s of lanes[r].snacks || []) glow(ctx, (s.col + 0.5) * T, (r + 0.5) * T, 0.6 * T, 'rgba(255,220,140,0.2)');
    }
    if (dinner) {
      glow(ctx, spot.x * T, spot.tableY * T, 1.5 * T, 'rgba(255,190,110,0.16)');
    }
    ctx.globalCompositeOperation = 'source-over';
    if (night === 'thomso' && dayScenes) inTiles(ctx, T, 0, lanes.findIndex((l) => l.type === 'field'), () => dayScenes.drawNotes(ctx, now, still));
    for (const f of state.fx) drawFx(ctx, T, f);
    const meter = !dinner && !state.hurtAt && rushMeter(state.rush, state.clock);
    if (meter) {
      if (meter.mult > rushUp.mult) rushUp.at = now;
      const pop = still ? 0 : Math.max(0, 1 - (now - rushUp.at) / 0.25);
      drawRush(ctx, px * T, py * T, ox * T, (ox + viewCols) * T, T, meter, pop);
    }
    rushUp.mult = meter ? meter.mult : 1;
    if (dinner) drawDinnerText(ctx, T, spot, eaten, dinner, still, (ox + viewCols) * T);

    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    const W = size.width;
    const H = size.height;
    if (wet && dayScenes) dayScenes.drawRain(ctx, W, H, now, still);
    if (!vignette) {
      vignette = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75);
      vignette.addColorStop(0, 'rgba(18,14,44,0)');
      vignette.addColorStop(1, 'rgba(18,14,44,0.45)');
    }
    ctx.fillStyle = vignette;
    if (!morning) ctx.fillRect(0, 0, W, H);

    // Draw warnings independently of the vehicle art and above the weather
    // and darkness layers, including hazards approaching the edge of a phone.
    for (const r of visible) {
      const { ents, dir, speed } = lanes[r];
      for (const e of ents || []) {
        if (!e.cue) continue;
        const lean = e.cue === 'lean';
        const left = entityX(e) - ox;
        const range = dir * speed * (CUE_TIME + HOP_TIME) * (lean ? 1 + KINDS.scooter.traffic.extra : 1);
        if (left + e.len < Math.min(0, -range) || left > viewCols + Math.max(0, -range)) continue;
        const x = left + e.len * (0.5 + dir * (lean ? 0.3 : -0.43));
        inTiles(ctx, T, clamp(x, 0.18, viewCols - 0.18), r + 0.5 - oy, () => drawTrafficCue(ctx, e.cue), dir < 0);
      }
    }

    // Draw dropped ID card above dark, rain, and fog layers so it stays visible.
    if (state.card) inTiles(ctx, T, state.card.col + 0.5 - ox, state.card.row + 0.5 - oy, () => drawSnack(ctx, 'card', still ? 0 : now));

    if (state.banner) {
      if (!accent) accent = getComputedStyle(canvas).getPropertyValue('--accent').trim() || '#6435c9';
      drawBanner(ctx, W, state.banner, accent, keepOut);
    }
    if (lanes.find((l) => l.type === 'field')?.match?.warning)
      drawBanner(ctx, W, { age: 1, says: { id: 'say.ball' } }, '#fbbd08', keepOut);
  }

  return {
    capture,
    setAccent(color) {
      accent = color;
    },
    resize(next) {
      campusLevel = background = null;
      vehicles.clear();
      vignette = null;
      size = next;
      cam.player = null;
    },
    draw,
    setKeepOut(rects) {
      keepOut = rects;
      hudBottom = 0;
      for (const r of rects) hudBottom = Math.max(hudBottom, r.y + r.h + 6);
    },
  };
}
