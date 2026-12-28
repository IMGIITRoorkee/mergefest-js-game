import { box, circle, ellipse, glow, line, oval } from './shapes.js';
import { COLS, HOP_TIME, STORM, dayDifficulty } from '../game/config.js';
import { KINDS } from '../game/kinds.js';
import { SPEED_RANGE, isBlocked } from '../game/level.js';

// Drawings for the night events in src/data/nights.js.

// A puddle, centred on (0, 0), one tile = 1. `t` is seconds, for the ripple.
export function drawPuddle(ctx, t) {
  ellipse(ctx, 0.02, 0.04, 0.44, 0.27, '#161a33');
  ellipse(ctx, 0, 0, 0.42, 0.25, '#5b7fae');
  ellipse(ctx, 0.04, 0.03, 0.34, 0.18, '#456894');
  ellipse(ctx, -0.15, -0.09, 0.14, 0.045, 'rgba(225,240,255,0.65)');
  const k = t % 1;
  oval(ctx, 0.1, 0.05, 0.05 + 0.16 * k, 0.03 + 0.08 * k, `rgba(225,240,255,${0.5 * (1 - k)})`, 0.02);
}

// Rain over the whole view, in pixels. The drops are spread by their number,
// so nothing has to be kept between frames. With `still` they hang in the air
// as drops instead of falling as streaks.
export function drawRain(ctx, W, H, t, still) {
  const count = Math.min(140, Math.round((W * H) / 4500));
  ctx.strokeStyle = 'rgba(190,212,255,0.38)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const x = ((i * 0.618034) % 1) * (W + 60);
    const y = ((i * 0.754878 + (still ? 0 : t * (1.3 + (i % 5) * 0.12))) % 1) * (H + 30) - 15;
    if (still) circle(ctx, x, y, 1.6, 'rgba(190,212,255,0.4)');
    else {
      ctx.moveTo(x - y * 0.08, y);
      ctx.lineTo(x - y * 0.08 - 1.4, y + 17);
    }
  }
  if (!still) ctx.stroke();
}

const SHIRTS = ['#e03997', '#fbbd08', '#21ba45', '#f2711c', '#a5b4fc'];

// A group of students at the fest, side view, facing right, 1.6 tiles wide and
// centred on (0, 0). Two at the back, three in front, bobbing to the music.
export function drawCrowd(ctx, e, lane) {
  [[-0.36, -0.08], [0.3, -0.1], [-0.6, 0.05], [-0.02, 0.07], [0.58, 0.04]].forEach(([x, y], i) => {
    const beat = Math.sin(e.phase * 7 + i * 1.9);
    const shirt = SHIRTS[(i + e.look) % SHIRTS.length];
    const skin = i % 2 ? '#a8724c' : '#c68a5e';
    ctx.save();
    ctx.translate(x, y);
    ellipse(ctx, 0, 0.32, 0.15, 0.04, 'rgba(0,0,0,0.35)');
    line(ctx, [[-0.04, 0.1], [-0.05 - beat * 0.04, 0.3]], '#2a2f45', 0.07);
    line(ctx, [[0.04, 0.1], [0.05 + beat * 0.04, 0.3]], '#2a2f45', 0.07);
    ctx.translate(0, -Math.abs(beat) * 0.03);
    // Every other one has an arm in the air.
    line(ctx, [[0.08, -0.12], i % 2 && lane?.type !== 'path' ? [0.17, -0.34] : [0.17, 0]], skin, 0.05);
    if (lane?.type === 'path') box(ctx, -0.17, -0.11, 0.08, 0.2, 0.03, '#3b405a');
    box(ctx, -0.11, -0.18, 0.22, 0.31, 0.07, shirt);
    circle(ctx, 0, -0.28, 0.095, '#2a1d17');
    circle(ctx, 0.02, -0.26, 0.078, skin);
    ctx.restore();
  });
}

// Music notes rising from LBS ground, in tiles from the top left of the field.
// With `still` they hang where they are.
export function drawNotes(ctx, t, still) {
  for (let i = 0; i < 7; i++) {
    const k = (i * 0.618034 + (still ? 0 : t * 0.22)) % 1;
    const x = 1 + i * 2.15 + (still ? 0 : Math.sin(t * 1.5 + i) * 0.15);
    const color = SHIRTS[i % SHIRTS.length];
    ctx.save();
    ctx.globalAlpha = Math.sin(Math.PI * (0.1 + 0.8 * k)) * 0.9;
    ctx.translate(x, 0.6 - k * 2.4);
    ellipse(ctx, 0, 0, 0.1, 0.075, color);
    line(ctx, [[0.085, -0.02], [0.085, -0.36], [0.22, -0.26]], color, 0.04);
    ctx.restore();
  }
}

// Where a lane's street lamps stand, as x in tiles. A grass lane next to a
// road or track has one at each edge of the board, unless a tree or a
// landmark stands on that edge tile. Only these lamps are drawn and glow.
export function lampsAt(lane) {
  if (!lane || !lane.lamps) return [];
  const lamps = [];
  if (!isBlocked(lane, 0)) lamps.push(0.2);
  if (!isBlocked(lane, COLS - 1)) lamps.push(COLS - 0.2);
  return lamps;
}

// What you can still see in a power cut, as [x, y, half width, half height] in
// tiles: everything that can hit you, snacks, headlights and the floodlights
// at LBS. The renderer adds the student. A storm has puddles too, and its
// street lamps still work (`lamps`).
export function litSpots(lanes, rows, lamps, entityX = (e) => e.x) {
  const spots = [];
  for (const r of rows) {
    const lane = lanes[r];
    const y = r + 0.5;
    for (const e of lane.ents || []) {
      const x = entityX(e);
      spots.push([x + e.len / 2, y, e.len / 2 + 0.5, 0.7]);
      if (hasHeadlight(lane)) spots.push([x + (lane.dir > 0 ? e.len : 0) + lane.dir * 0.7, y, 1, 0.6]);
    }
    for (const s of lane.snacks || []) spots.push([s.col + 0.5, y, 0.7, 0.7]);
    for (const c of lane.puddles || []) spots.push([c + 0.5, y, 0.7, 0.5]);
    if (lamps) for (const x of lampsAt(lane)) spots.push([x, y, 1.5, 1]);
    if (lane.type === 'ground' || lane.type === 'field') for (const x of [0.3, COLS - 0.3]) spots.push([x, y, 2.6, 1]);
  }
  return spots;
}

export function hasHeadlight(lane) {
  return lane.kind === 'rickshaw' || lane.kind === 'scooter' || lane.kind === 'delivery';
}

// The dark of a power cut, with soft clear areas at `spots`. It's made on its
// own canvas, as clearing on the board would clear the board too, and at half
// size, as it's blurry anyway. (ox, oy) is the camera, in tiles.
export function createDark() {
  const layer = document.createElement('canvas');
  const c = layer.getContext('2d');
  return (ctx, W, H, T, ox, oy, spots) => {
    const w = Math.ceil(W / 2);
    const h = Math.ceil(H / 2);
    if (layer.width !== w || layer.height !== h) Object.assign(layer, { width: w, height: h });
    const k = T / 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(7,6,20,0.84)'; // not black: trees and buildings must show a little
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-out';
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.8)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    for (const [x, y, rx, ry] of spots) {
      c.setTransform(rx * k, 0, 0, ry * k, (x - ox) * k, (y - oy) * k);
      c.fillRect(-1, -1, 2, 2);
    }
    ctx.drawImage(layer, 0, 0, W, H);
  };
}

// How much lightning lights up the board, `age` seconds after it struck: 1 is
// as light as on a clear night. It's one flash, held for a moment and then
// fading. With `still` there's no flash: the board slowly gets a little lighter
// and darker again.
export function stormLight(age, still) {
  if (still) return age < STORM.fade ? 0.3 * Math.sin((Math.PI * age) / STORM.fade) ** 2 : 0;
  return Math.max(0, Math.min(1, (0.9 - age) / 0.6));
}

// How far the student sees in fog. Anything that could hit them in the next
// second has to be in sight, on any day. Things only move sideways, so that's
// the way the student has to see far: what the fastest thing covers in a
// second and a hop, plus its length so all of it shows, plus half the
// student's own tile. With the delivery rider that's about 13.5 tiles, so on
// most screens the student's own row is clear from side to side.
const TOP_SPEED = dayDifficulty(Infinity).speed * SPEED_RANGE[1];
export const SIGHT = 0.5 + Math.max(...Object.values(KINDS).map((k) => k.lanes[0] ? k.speed * TOP_SPEED * (1 + HOP_TIME) + k.len : 0));

// The clear part is an oval round the student, `x` by `y` tiles from its
// middle. It's wider than SIGHT, so that it's still SIGHT wide at the far
// edge of the next row, 1.5 tiles up or down.
const CLEAR_Y = 2;
const CLEAR = { x: SIGHT / Math.sqrt(1 - (1.5 / CLEAR_Y) ** 2), y: CLEAR_Y };

// How thick the fog is, by distance, where 1 is the edge of the clear oval. A
// student running flat out gets about 9 rows up in a second, which is 4.8 here,
// so up to there things still show through. Beyond that the fog closes.
const FOG = [[0, 0], [0.5, 0], [1, 0.1], [1.8, 0.48], [4.8, 0.6], [6, 0.92]];
const FOG_END = FOG[FOG.length - 1][0];

// How much the fog covers something (dx, dy) tiles from the student: 0 is clear, 1 is hidden.
export function fogAt(dx, dy) {
  const d = Math.hypot(dx / CLEAR.x, dy / CLEAR.y);
  const i = FOG.findIndex(([at]) => at > d);
  if (i < 0) return FOG[FOG.length - 1][1];
  const [[d0, a0], [d1, a1]] = [FOG[i - 1], FOG[i]];
  return a0 + ((a1 - a0) * (d - d0)) / (d1 - d0);
}

const PUFFS = 128; // px, the side of the cloud texture

// Light and dark clouds that repeat without a seam.
function drawPuffs() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = PUFFS;
  const c = tile.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const r = 18 + (i % 4) * 7;
    const x = ((i * 0.618034) % 1) * PUFFS;
    const y = ((i * 0.754878) % 1) * PUFFS;
    const color = i % 2 ? 'rgba(236,239,246,0.5)' : 'rgba(128,135,156,0.45)';
    for (const ox of [-PUFFS, 0, PUFFS]) for (const oy of [-PUFFS, 0, PUFFS]) glow(c, x + ox, y + oy, r, color);
  }
  return tile;
}

// Fog round the student at (x, y), in tiles, with the camera at (ox, oy). It's
// made at a quarter of the size, since it has no sharp edges. The clouds are
// painted only onto fog that's there already ('source-atop'): they drift with
// `t`, in seconds, but never make it thicker than fogAt says.
export function createFog() {
  const layer = document.createElement('canvas');
  const c = layer.getContext('2d');
  const clouds = c.createPattern(drawPuffs(), 'repeat');
  const haze = c.createRadialGradient(0, 0, 0, 0, 0, FOG_END);
  for (const [at, a] of FOG) haze.addColorStop(at / FOG_END, `rgba(180,186,200,${a})`);
  return (ctx, W, H, T, ox, oy, x, y, t) => {
    const w = Math.ceil(W / 4);
    const h = Math.ceil(H / 4);
    if (layer.width !== w || layer.height !== h) Object.assign(layer, { width: w, height: h });
    const k = T / 4;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, w, h);
    c.setTransform(CLEAR.x * k, 0, 0, CLEAR.y * k, (x - ox) * k, (y - oy) * k);
    c.fillStyle = haze;
    c.fillRect(-COLS, -COLS, 2 * COLS, 2 * COLS);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = clouds;
    // Two sets of clouds, [tiles wide, tiles a second], slide over each other.
    for (const [wide, speed] of [[11, 0.5], [7, -0.3]]) {
      const size = wide * k;
      const from = (tiles) => -((((tiles * k) % size) + size) % size);
      const s = size / PUFFS;
      c.setTransform(s, 0, 0, s, from(ox - t * speed), from(oy - t * speed * 0.3));
      c.fillRect(0, 0, w / s + PUFFS, h / s + PUFFS);
    }
    ctx.drawImage(layer, 0, 0, w * 4, h * 4);
  };
}
