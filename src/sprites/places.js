import { circle, box, ellipse, FONT } from './shapes.js';
import { COLS } from '../game/config.js';
import { t } from '../i18n/t.js';

// Campus landmarks, the start forecourts and LBS ground. Everything here draws
// in pixels: (x, y) is the top-left corner, T is one tile, w is the width in
// tiles. Each landmark is one tile tall, seen from the front.

export function fitText(ctx, text, maxWidth, size, weight) {
  let px = size;
  do {
    ctx.font = `${weight} ${px}px ${FONT}`;
    px -= 1;
  } while (ctx.measureText(text).width > maxWidth && px > 8);
}

function sign(ctx, T, text, cx, cy, maxW, plate, ink) {
  fitText(ctx, text, maxW - T * 0.12, Math.round(T * 0.2), 800);
  const tw = ctx.measureText(text).width + T * 0.16;
  box(ctx, cx - tw / 2, cy - T * 0.12, tw, T * 0.24, T * 0.04, plate);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
}

// James Thomason Building, the Main Building: a long cream front, floodlit
// gold at night, with column porticoes at the middle and both ends and a dome
// with a clock turret.
function thomason(ctx, T, x, y, w, dark) {
  const W = w * T;
  const cx = x + W / 2;
  ellipse(ctx, cx, y + T * 0.95, W * 0.52, T * 0.08, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = '#e6c463';
  ctx.fillRect(x, y + T * 0.36, W, T * 0.56);
  ctx.fillStyle = '#f1d47c';
  ctx.fillRect(x, y + T * 0.3, W, T * 0.07);
  ctx.fillRect(x, y + T * 0.24, T * 0.8, T * 0.08);
  ctx.fillRect(x + W - T * 0.8, y + T * 0.24, T * 0.8, T * 0.08);

  circle(ctx, cx, y + T * 0.34, T * 0.24, '#f0cf6e');
  ctx.fillStyle = '#e6c463';
  ctx.fillRect(cx - T * 0.26, y + T * 0.3, T * 0.52, T * 0.08);
  ctx.fillStyle = '#f6dc8c';
  ctx.fillRect(cx - T * 0.05, y + T * 0.02, T * 0.1, T * 0.12);
  circle(ctx, cx, y + T * 0.07, T * 0.03, dark ? '#565a66' : '#fffbe8');

  const portico = (px, pw) => {
    ctx.fillStyle = '#fff1c4';
    ctx.fillRect(px, y + T * 0.44, pw, T * 0.42);
    const n = Math.max(3, Math.round(pw / (T * 0.17)));
    for (let i = 0; i <= n; i++) {
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(px + (i * (pw - T * 0.05)) / n, y + T * 0.4, T * 0.05, T * 0.48);
    }
  };
  portico(x + T * 0.08, T * 0.64);
  portico(x + W - T * 0.72, T * 0.64);
  portico(cx - T * 0.44, T * 0.88);

  ctx.fillStyle = '#7a5d24';
  for (let wx = x + T * 0.9; wx < x + W - T * 0.9; wx += T * 0.2) {
    if (Math.abs(wx + T * 0.03 - cx) < T * 0.5) continue;
    ctx.fillRect(wx, y + T * 0.6, T * 0.07, T * 0.12);
  }
  ctx.fillStyle = '#b8963f';
  ctx.fillRect(x, y + T * 0.88, W, T * 0.06);
  for (let px = x + T * 0.2; px < x + W; px += T * 0.33) circle(ctx, px, y + T * 0.88, T * 0.035, '#2f5a3a');
}

// Mahatma Gandhi Central Library: a pale sandstone front with a wall of dark
// glass between slim cream columns, a deep flat roof and red steps.
function mgcl(ctx, T, x, y, w, dark) {
  const W = w * T;
  ellipse(ctx, x + W / 2, y + T * 0.96, W * 0.5, T * 0.07, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = '#dcbfa8';
  ctx.fillRect(x + T * 0.04, y + T * 0.2, W - T * 0.08, T * 0.66);
  ellipse(ctx, x + W / 2, y + T * 0.13, T * 0.3, T * 0.07, '#e8d2bf');
  box(ctx, x, y + T * 0.12, W, T * 0.1, T * 0.03, '#ecd9c6');

  ctx.fillStyle = '#1f2b44';
  ctx.fillRect(x + T * 0.3, y + T * 0.28, W - T * 0.6, T * 0.52);
  const cols = 6;
  const step = (W - T * 0.6) / cols;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < 3; j++) {
      const lit = !dark && (i * 3 + j * 5) % 4 !== 0;
      ctx.fillStyle = lit ? '#ffd98a' : '#33405e';
      ctx.fillRect(x + T * 0.3 + i * step + T * 0.05, y + T * 0.31 + j * T * 0.16, step - T * 0.1, T * 0.12);
    }
  }
  for (let i = 0; i <= cols; i++) {
    const cxp = x + T * 0.3 + i * step - T * 0.03;
    ctx.fillStyle = '#f4ead8';
    ctx.fillRect(cxp, y + T * 0.22, T * 0.06, T * 0.58);
    ctx.fillStyle = '#a24a33';
    ctx.fillRect(cxp - T * 0.01, y + T * 0.74, T * 0.08, T * 0.08);
  }
  ctx.fillStyle = '#a5452f';
  ctx.fillRect(x, y + T * 0.84, W, T * 0.14);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x, y + T * 0.89, W, 1);
  ctx.fillRect(x, y + T * 0.94, W, 1);
  sign(ctx, T, 'MGCL', x + W / 2, y + T * 0.2, W * 0.5, '#f4ead8', '#5a2418');
}

// The two lecture hall complex blocks, APJ Abdul Kalam and Gargi: sandstone
// blocks with red bands and rows of lit classroom windows.
function lectureBlock(ctx, T, x, y, w, dark, label, wall) {
  const W = w * T;
  ellipse(ctx, x + W / 2, y + T * 0.96, W * 0.5, T * 0.07, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = wall;
  ctx.fillRect(x + T * 0.04, y + T * 0.16, W - T * 0.08, T * 0.76);
  ctx.fillStyle = '#a24a33';
  ctx.fillRect(x + T * 0.04, y + T * 0.16, W - T * 0.08, T * 0.06);
  ctx.fillRect(x + T * 0.04, y + T * 0.55, W - T * 0.08, T * 0.04);
  ctx.fillRect(x + T * 0.04, y + T * 0.88, W - T * 0.08, T * 0.06);
  for (let row = 0; row < 2; row++) {
    for (let wx = x + T * 0.18, i = 0; wx < x + W - T * 0.25; wx += T * 0.26, i++) {
      const lit = !dark && (i + row * 2) % 3 !== 1;
      ctx.fillStyle = lit ? '#ffe3a1' : '#3a3550';
      ctx.fillRect(wx, y + T * (0.3 + row * 0.33), T * 0.16, T * 0.18);
    }
  }
  ctx.fillStyle = '#3b2a20';
  ctx.fillRect(x + W / 2 - T * 0.16, y + T * 0.66, T * 0.32, T * 0.24);
  sign(ctx, T, label, x + W / 2, y + T * 0.14, W * 0.8, '#f4ead8', '#5a2418');
}

const LANDMARKS = {
  thomason,
  mgcl,
  apj: (ctx, T, x, y, w, dark) => lectureBlock(ctx, T, x, y, w, dark, 'APJ BLOCK', '#cdab88'),
  gargi: (ctx, T, x, y, w, dark) => lectureBlock(ctx, T, x, y, w, dark, 'GARGI BLOCK', '#c39f86'),
};

// `dark` is true in a power cut: no lit windows.
export function drawLandmark(ctx, T, id, col, row, w, dark) {
  const draw = LANDMARKS[id];
  if (draw) draw(ctx, T, col * T, row * T, w, dark);
}

// The bottom row: the forecourt in front of where the day starts.
const FORECOURT = {
  lhc: ['#8f7d6a', '#7f6e5c'],
  apj: ['#8f7d6a', '#7f6e5c'],
  gargi: ['#8f7d6a', '#7f6e5c'],
  mgcl: ['#8a4a37', '#74402f'],
  thomason: ['#2c4a35', '#264030'],
};

export function drawStart(ctx, T, id, row) {
  const y = row * T;
  const W = COLS * T;
  const [ground, joint] = FORECOURT[id] || FORECOURT.lhc;
  ctx.fillStyle = ground;
  ctx.fillRect(0, y, W, T);
  ctx.fillStyle = joint;
  if (id === 'thomason') {
    ctx.fillStyle = '#6f7396';
    ctx.fillRect(0, y, W, T * 0.18);
  } else if (id === 'mgcl') {
    for (let k = 1; k < 4; k++) ctx.fillRect(0, y + (k * T) / 4, W, 2);
  } else {
    for (let x = 0; x < W; x += T * 0.5) ctx.fillRect(x, y, 1, T);
    ctx.fillRect(0, y + T * 0.5, W, 1);
  }
  const label = t({ id: `place.${id}` }).toUpperCase();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  fitText(ctx, label, T * 3.2, Math.round(T * 0.36), 900);
  ctx.fillText(label, T * 0.2, y + T * 0.56);
}

// LBS ground: the running track round the cricket field, under floodlights.
export function drawLbs(ctx, T, row) {
  const y = row * T;
  const W = COLS * T;
  ctx.fillStyle = '#2f5a3e';
  ctx.fillRect(0, y, W, T);
  ctx.fillStyle = '#8c4a3c';
  ctx.fillRect(0, y + T * 0.14, W, T * 0.74);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const f of [0.14, 0.38, 0.62, 0.86]) ctx.fillRect(0, y + T * f, W, Math.max(1, T * 0.02));
}

// The cricket field inside the LBS track, with the pitch in the middle.
export function drawField(ctx, T, row) {
  const y = row * T;
  const W = COLS * T;
  ctx.fillStyle = '#2f5a3e';
  ctx.fillRect(0, y, W, T);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let c = 0; c < COLS; c += 2) ctx.fillRect(c * T, y, T, T);
  const px = W / 2 - T * 0.9;
  box(ctx, px, y + T * 0.32, T * 1.8, T * 0.36, T * 0.04, '#a8966a');
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(px + T * 0.2, y + T * 0.32, Math.max(1, T * 0.025), T * 0.36);
  ctx.fillRect(px + T * 1.6, y + T * 0.32, Math.max(1, T * 0.025), T * 0.36);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.textBaseline = 'middle';
  const label = t({ id: 'place.lbs' }).toUpperCase();
  fitText(ctx, label, T * 3.4, Math.round(T * 0.36), 900);
  ctx.textAlign = 'left';
  ctx.fillText(label, T * 0.4, y + T * 0.52);
  ctx.textAlign = 'right';
  ctx.fillText(label, W - T * 0.4, y + T * 0.52);
}
