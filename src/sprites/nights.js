import { box, circle, ellipse, line } from './shapes.js';
import { COLS } from '../game/config.js';

// Drawings for the night events in src/data/nights.js.

// A puddle, centred on (0, 0), one tile = 1. `t` is seconds, for the ripple.
export function drawPuddle(ctx, t) {
  ellipse(ctx, 0.02, 0.04, 0.44, 0.27, '#161a33');
  ellipse(ctx, 0, 0, 0.42, 0.25, '#5b7fae');
  ellipse(ctx, 0.04, 0.03, 0.34, 0.18, '#456894');
  ellipse(ctx, -0.15, -0.09, 0.14, 0.045, 'rgba(225,240,255,0.65)');
  const k = t % 1;
  ctx.strokeStyle = `rgba(225,240,255,${0.5 * (1 - k)})`;
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.ellipse(0.1, 0.05, 0.05 + 0.16 * k, 0.03 + 0.08 * k, 0, 0, Math.PI * 2);
  ctx.stroke();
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
export function drawCrowd(ctx, e) {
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
    line(ctx, [[0.08, -0.12], i % 2 ? [0.17, -0.34] : [0.17, 0]], skin, 0.05);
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

// What you can still see in a power cut, as [x, y, half width, half height] in
// tiles: everything that can hit you, snacks, headlights and the floodlights
// at LBS. The renderer adds the student.
export function litSpots(lanes, rows) {
  const spots = [];
  for (const r of rows) {
    const lane = lanes[r];
    const y = r + 0.5;
    for (const e of lane.ents || []) {
      spots.push([e.x + e.len / 2, y, e.len / 2 + 0.5, 0.7]);
      if (hasHeadlight(lane)) spots.push([(lane.dir > 0 ? e.x + e.len : e.x) + lane.dir * 0.7, y, 1, 0.6]);
    }
    for (const s of lane.snacks || []) spots.push([s.col + 0.5, y, 0.7, 0.7]);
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
