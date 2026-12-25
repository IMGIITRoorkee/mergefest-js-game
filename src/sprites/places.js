import { FONT, circle, box, ellipse, rect, write } from './shapes.js';
import { COLS } from '../game/config.js';
import { t } from '../i18n/t.js';

// Campus landmarks, the start forecourts and LBS ground. Everything here draws
// in pixels: (x, y) is the top-left corner, T is one tile, w is the width in
// tiles. Each landmark is one tile tall, seen from the front.

function fitText(ctx, text, maxWidth, size, weight) {
  let px = size;
  do {
    ctx.font = `${weight} ${px}px ${FONT}`;
    px -= 1;
  } while (ctx.measureText(text).width > maxWidth && px > 6);
}

// The message `says` in capitals, no wider than `maxWidth`.
export function capitals(ctx, says, maxWidth, size, weight, x, y, fill, align) {
  const text = t(says).toUpperCase();
  fitText(ctx, text, maxWidth, Math.round(size), weight);
  write(ctx, text, x, y, fill, align);
}

function sign(ctx, T, text, cx, cy, maxW, plate, ink) {
  fitText(ctx, text, maxW - T * 0.12, Math.round(T * 0.2), 800);
  const tw = ctx.measureText(text).width + T * 0.16;
  box(ctx, cx - tw / 2, cy - T * 0.12, tw, T * 0.24, T * 0.04, plate);
  write(ctx, text, cx, cy + 1, ink);
}

// James Thomason Building, the Main Building: a long cream front, floodlit
// gold at night, with column porticoes at the middle and both ends and a dome
// with a clock turret.
function thomason(ctx, T, x, y, w, dark) {
  const W = w * T;
  const cx = x + W / 2;
  ellipse(ctx, cx, y + T * 0.95, W * 0.52, T * 0.08, 'rgba(0,0,0,0.3)');
  rect(ctx, x, y + T * 0.36, W, T * 0.56, '#e6c463');
  rect(ctx, x, y + T * 0.3, W, T * 0.07, '#f1d47c');
  rect(ctx, x, y + T * 0.24, T * 0.8, T * 0.08, '#f1d47c');
  rect(ctx, x + W - T * 0.8, y + T * 0.24, T * 0.8, T * 0.08, '#f1d47c');

  circle(ctx, cx, y + T * 0.34, T * 0.24, '#f0cf6e');
  rect(ctx, cx - T * 0.26, y + T * 0.3, T * 0.52, T * 0.08, '#e6c463');
  rect(ctx, cx - T * 0.05, y + T * 0.02, T * 0.1, T * 0.12, '#f6dc8c');
  circle(ctx, cx, y + T * 0.07, T * 0.03, dark ? '#565a66' : '#fffbe8');

  const portico = (px, pw) => {
    rect(ctx, px, y + T * 0.44, pw, T * 0.42, '#fff1c4');
    const n = Math.max(3, Math.round(pw / (T * 0.17)));
    for (let i = 0; i <= n; i++) {
      rect(ctx, px + (i * (pw - T * 0.05)) / n, y + T * 0.4, T * 0.05, T * 0.48, '#fffaf0');
    }
  };
  portico(x + T * 0.08, T * 0.64);
  portico(x + W - T * 0.72, T * 0.64);
  portico(cx - T * 0.44, T * 0.88);

  for (let wx = x + T * 0.9; wx < x + W - T * 0.9; wx += T * 0.2) {
    if (Math.abs(wx + T * 0.03 - cx) < T * 0.5) continue;
    rect(ctx, wx, y + T * 0.6, T * 0.07, T * 0.12, '#7a5d24');
  }
  rect(ctx, x, y + T * 0.88, W, T * 0.06, '#b8963f');
  for (let px = x + T * 0.2; px < x + W; px += T * 0.33) circle(ctx, px, y + T * 0.88, T * 0.035, '#2f5a3a');
}

// Mahatma Gandhi Central Library: a pale sandstone front with a wall of dark
// glass between slim cream columns, a deep flat roof and red steps.
function mgcl(ctx, T, x, y, w, dark) {
  const W = w * T;
  ellipse(ctx, x + W / 2, y + T * 0.96, W * 0.5, T * 0.07, 'rgba(0,0,0,0.3)');
  rect(ctx, x + T * 0.04, y + T * 0.2, W - T * 0.08, T * 0.66, '#dcbfa8');
  ellipse(ctx, x + W / 2, y + T * 0.13, T * 0.3, T * 0.07, '#e8d2bf');
  box(ctx, x, y + T * 0.12, W, T * 0.1, T * 0.03, '#ecd9c6');

  rect(ctx, x + T * 0.3, y + T * 0.28, W - T * 0.6, T * 0.52, '#1f2b44');
  const cols = 6;
  const step = (W - T * 0.6) / cols;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < 3; j++) {
      const lit = !dark && (i * 3 + j * 5) % 4 !== 0;
      rect(ctx, x + T * 0.3 + i * step + T * 0.05, y + T * 0.31 + j * T * 0.16, step - T * 0.1, T * 0.12, lit ? '#ffd98a' : '#33405e');
    }
  }
  for (let i = 0; i <= cols; i++) {
    const cxp = x + T * 0.3 + i * step - T * 0.03;
    rect(ctx, cxp, y + T * 0.22, T * 0.06, T * 0.58, '#f4ead8');
    rect(ctx, cxp - T * 0.01, y + T * 0.74, T * 0.08, T * 0.08, '#a24a33');
  }
  rect(ctx, x, y + T * 0.84, W, T * 0.14, '#a5452f');
  rect(ctx, x, y + T * 0.89, W, 1, 'rgba(0,0,0,0.25)');
  rect(ctx, x, y + T * 0.94, W, 1, 'rgba(0,0,0,0.25)');
  sign(ctx, T, 'MGCL', x + W / 2, y + T * 0.2, W * 0.5, '#f4ead8', '#5a2418');
}

// The two lecture hall complex blocks, APJ Abdul Kalam and Gargi: sandstone
// blocks with red bands and rows of lit classroom windows.
function lectureBlock(ctx, T, x, y, w, dark, label, wall) {
  const W = w * T;
  ellipse(ctx, x + W / 2, y + T * 0.96, W * 0.5, T * 0.07, 'rgba(0,0,0,0.3)');
  rect(ctx, x + T * 0.04, y + T * 0.16, W - T * 0.08, T * 0.76, wall);
  rect(ctx, x + T * 0.04, y + T * 0.16, W - T * 0.08, T * 0.06, '#a24a33');
  rect(ctx, x + T * 0.04, y + T * 0.55, W - T * 0.08, T * 0.04, '#a24a33');
  rect(ctx, x + T * 0.04, y + T * 0.88, W - T * 0.08, T * 0.06, '#a24a33');
  for (let row = 0; row < 2; row++) {
    for (let wx = x + T * 0.18, i = 0; wx < x + W - T * 0.25; wx += T * 0.26, i++) {
      const lit = !dark && (i + row * 2) % 3 !== 1;
      rect(ctx, wx, y + T * (0.3 + row * 0.33), T * 0.16, T * 0.18, lit ? '#ffe3a1' : '#3a3550');
    }
  }
  rect(ctx, x + W / 2 - T * 0.16, y + T * 0.66, T * 0.32, T * 0.24, '#3b2a20');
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

// The bottom row: the paved forecourt in front of where the day starts.
export function drawStart(ctx, T, id, row) {
  const y = row * T;
  rect(ctx, 0, y, COLS * T, T, '#8f7d6a');
  paving(ctx, T, y, 0.5, '#7f6e5c');
  capitals(ctx, { id: `place.${id}` }, T * 3.2, T * 0.36, 900, T * 0.2, y + T * 0.56, 'rgba(255,255,255,0.22)', 'left');
}

// The joints between paving stones, one pixel wide; `across` is how far down.
export function paving(ctx, T, y, across, color) {
  for (let x = 0; x < COLS * T; x += T * 0.5) rect(ctx, x, y, 1, T, color);
  rect(ctx, 0, y + T * across, COLS * T, 1, color);
}

// LBS ground: the running track round the cricket field, under floodlights.
export function drawLbs(ctx, T, row) {
  const y = row * T;
  const W = COLS * T;
  rect(ctx, 0, y, W, T, '#2f5a3e');
  rect(ctx, 0, y + T * 0.14, W, T * 0.74, '#8c4a3c');
  for (const f of [0.14, 0.38, 0.62, 0.86]) rect(ctx, 0, y + T * f, W, Math.max(1, T * 0.02), 'rgba(255,255,255,0.55)');
}

// The cricket field inside the LBS track, with the pitch in the middle.
export function drawField(ctx, T, row) {
  const y = row * T;
  const W = COLS * T;
  rect(ctx, 0, y, W, T, '#2f5a3e');
  for (let c = 0; c < COLS; c += 2) rect(ctx, c * T, y, T, T, 'rgba(255,255,255,0.04)');
  const px = W / 2 - T * 0.9;
  box(ctx, px, y + T * 0.32, T * 1.8, T * 0.36, T * 0.04, '#a8966a');
  rect(ctx, px + T * 0.2, y + T * 0.32, Math.max(1, T * 0.025), T * 0.36, 'rgba(255,255,255,0.7)');
  rect(ctx, px + T * 1.6, y + T * 0.32, Math.max(1, T * 0.025), T * 0.36, 'rgba(255,255,255,0.7)');
  for (const [x, align] of [[T * 0.4, 'left'], [W - T * 0.4, 'right']]) {
    capitals(ctx, { id: 'place.lbs' }, T * 3.4, T * 0.36, 900, x, y + T * 0.52, 'rgba(255,255,255,0.2)', align);
  }
}
