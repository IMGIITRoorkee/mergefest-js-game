import { circle, ellipse, box } from './shapes.js';
import { COLS } from '../game/config.js';
import { t } from '../i18n/t.js';
import { fitText, drawStart, drawLbs, drawField } from './places.js';

// Lanes, trees, lamps and the mess. Ground functions draw in pixels
// (T is one tile in pixels) so the signs' lettering stays crisp.

const GROUND = {
  grass: '#233d3c',
  lawn: '#2a4a36',
  road: '#2d3050',
  track: '#5e4c3b',
  path: '#3a3d5e',
};

export function drawGround(ctx, T, lanes, r, level) {
  const lane = lanes[r];
  const y = r * T;
  const W = COLS * T;

  if (lane.type === 'mess') return drawMess(ctx, T, level);
  if (lane.type === 'start') return drawStart(ctx, T, level.start, r);
  if (lane.type === 'ground') return drawLbs(ctx, T, r);
  if (lane.type === 'field') return drawField(ctx, T, r);

  ctx.fillStyle = GROUND[lane.type];
  ctx.fillRect(0, y, W, T);

  if (lane.type === 'lawn') {
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let c = 0; c < COLS; c += 2) ctx.fillRect(c * T, y, T, T);
  } else if (lane.type === 'grass') {
    ctx.strokeStyle = '#2f5249';
    ctx.lineWidth = Math.max(1, T * 0.03);
    ctx.beginPath();
    for (const t of lane.tufts) {
      const x = t.x * T;
      const ty = y + t.y * T;
      ctx.moveTo(x - T * 0.05, ty);
      ctx.lineTo(x, ty - T * 0.08);
      ctx.lineTo(x + T * 0.05, ty);
    }
    ctx.stroke();
  } else if (lane.type === 'road') {
    const above = lanes[r - 1] && lanes[r - 1].type;
    const below = lanes[r + 1] && lanes[r + 1].type;
    ctx.fillStyle = '#6f7396';
    if (above !== 'road') ctx.fillRect(0, y, W, T * 0.07);
    if (below !== 'road') ctx.fillRect(0, y + T * 0.93, W, T * 0.07);
    if (above === 'road') {
      ctx.fillStyle = 'rgba(163,182,251,0.5)';
      for (let x = T * 0.2; x < W; x += T * 0.8) ctx.fillRect(x, y - T * 0.02, T * 0.4, T * 0.04);
    }
  } else if (lane.type === 'track') {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y + T * 0.28, W, T * 0.06);
    ctx.fillRect(0, y + T * 0.66, W, T * 0.06);
    ctx.fillStyle = '#73604c';
    for (const t of lane.tufts) {
      ctx.beginPath();
      ctx.arc(t.x * T, y + t.y * T, T * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (lane.type === 'path') {
    ctx.fillStyle = '#33365a';
    for (let x = 0; x < W; x += T * 0.5) ctx.fillRect(x, y, 1, T);
    ctx.fillRect(0, y + T * 0.55, W, 1);
    ctx.fillStyle = '#8e4a35';
    ctx.fillRect(0, y, W, T * 0.1);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 0; x < W; x += T * 0.33) ctx.fillRect(x, y, 1, T * 0.1);
  }
}

// The bhawan at the top of the map: the mess in the middle and its canteen
// to the right. Once the mess shuts (level.closed) its door goes dark and a
// CLOSED board goes up; the canteen stays lit.
function drawMess(ctx, T, level) {
  const { bhawan, closed } = level;
  const dark = level.night === 'powercut';
  const W = COLS * T;
  ctx.fillStyle = '#93402e';
  ctx.fillRect(0, 0, W, T);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  for (let k = 1; k < 6; k++) ctx.fillRect(0, (k * T) / 6, W, 1);
  ctx.fillStyle = '#6b2c20';
  ctx.fillRect(0, 0, W, T * 0.1);

  const mid = Math.floor(COLS / 2); // the mess door and sign take the middle three tiles
  const shop = mid + 2; // the canteen takes the three tiles after that
  const windows = [];
  for (let c = 0; c < COLS; c++) if (Math.abs(c - mid) > 1 && (c < shop || c > shop + 2)) windows.push(c);
  windows.forEach((c, i) => {
    const lit = !dark && (i + bhawan.length) % 3 !== 0 && !(closed && c < mid && i % 2 === 0);
    box(ctx, c * T + T * 0.22, T * 0.26, T * 0.56, T * 0.42, T * 0.06, '#4a1f16');
    box(ctx, c * T + T * 0.27, T * 0.31, T * 0.46, T * 0.32, T * 0.04, lit ? '#ffd98a' : '#2a2430');
    ctx.fillStyle = '#4a1f16';
    ctx.fillRect(c * T + T * 0.49, T * 0.31, T * 0.02, T * 0.32);
  });

  box(ctx, T * (mid - 0.95), T * 0.12, T * 2.9, T * 0.36, T * 0.06, '#f4efe4');
  const sign = t({ id: 'sign.mess', bhawan }).toUpperCase();
  ctx.fillStyle = '#5a2418';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitText(ctx, sign, T * 2.7, Math.round(T * 0.26), 800);
  ctx.fillText(sign, T * (mid + 0.5), T * 0.31);

  box(ctx, T * (mid - 0.15), T * 0.54, T * 1.3, T * 0.46, T * 0.1, '#4a1f16');
  box(ctx, T * (mid - 0.07), T * 0.6, T * 1.14, T * 0.4, T * 0.08, closed || dark ? '#2a2026' : '#ffcf7a');
  if (closed) {
    ctx.save();
    ctx.translate(T * (mid + 0.5), T * 0.78);
    ctx.rotate(-0.06);
    box(ctx, -T * 0.42, -T * 0.11, T * 0.84, T * 0.22, T * 0.04, '#d64545');
    ctx.fillStyle = '#fff';
    const shut = t({ id: 'sign.closed' }).toUpperCase();
    fitText(ctx, shut, T * 0.74, Math.round(T * 0.16), 900);
    ctx.fillText(shut, 0, T * 0.01);
    ctx.restore();
  }

  // The canteen: a lit counter under a striped awning.
  const x0 = shop * T + T * 0.1;
  const w = T * 2.8;
  box(ctx, x0, T * 0.34, w, T * 0.6, T * 0.06, '#3a1a12');
  box(ctx, x0 + T * 0.08, T * 0.42, w - T * 0.16, T * 0.42, T * 0.04, dark ? '#2a2430' : '#ffd27a');
  for (let i = 0; i < 4; i++) box(ctx, x0 + T * (0.25 + i * 0.62), T * 0.5, T * 0.3, T * 0.22, T * 0.04, ['#e8b23a', '#c98a52', '#f4ecd8', '#8f3a22'][i]);
  box(ctx, x0, T * 0.8, w, T * 0.12, T * 0.03, '#6b4630');
  const stripes = 7;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#f4efe4' : '#2fa36b';
    ctx.beginPath();
    const sx = x0 + (w * i) / stripes;
    ctx.moveTo(sx, T * 0.14);
    ctx.lineTo(sx + w / stripes, T * 0.14);
    ctx.lineTo(sx + w / stripes, T * 0.34);
    ctx.arc(sx + w / stripes / 2, T * 0.34, w / stripes / 2, 0, Math.PI);
    ctx.fill();
  }
  box(ctx, x0 + w / 2 - T * 0.7, T * 0.02, T * 1.4, T * 0.2, T * 0.05, '#fff');
  ctx.fillStyle = '#1f6b47';
  const canteen = t({ id: 'sign.canteen' }).toUpperCase();
  fitText(ctx, canteen, T * 1.3, Math.round(T * 0.15), 900);
  ctx.fillText(canteen, x0 + w / 2, T * 0.125);

  ctx.fillStyle = '#b9a58a';
  ctx.fillRect(0, T * 0.92, W, T * 0.08);
}

// Trees and lamps draw in tile units, with (0, 0) at the tile's top-left.
export function drawTree(ctx) {
  ellipse(ctx, 0.58, 0.66, 0.36, 0.16, 'rgba(0,0,0,0.35)');
  circle(ctx, 0.5, 0.46, 0.38, '#1c5530');
  circle(ctx, 0.42, 0.38, 0.26, '#2a7343');
  circle(ctx, 0.35, 0.3, 0.1, '#3f9a59');
}

export function drawLamp(ctx, lit) {
  circle(ctx, 0, 0, 0.09, '#1d2420');
  circle(ctx, 0, 0, 0.055, lit ? '#ffe7a3' : '#565a66');
}
