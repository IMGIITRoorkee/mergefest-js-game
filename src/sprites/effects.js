import { FONT, circle, ellipse, rect, box, heart, line, oval, ring, shape, write, writeOutlined } from './shapes.js';
import { drawStudent } from './student.js';
import { themeTextColor } from '../ui/theme.js';
import { t } from '../i18n/t.js';

const BANNER_GAP = 8; // px of clear space kept around the chips and the toast

function star(ctx, x, y, r, fill) {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    points.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
  }
  shape(ctx, points, fill);
}

// A snack on the grass, centred on (0, 0), one tile = 1. It bobs gently and
// twinkles so it reads as something to pick up. `t` is seconds, for the bob.
export function drawSnack(ctx, kind, t) {
  const bob = Math.sin(t * 3) * 0.04;
  ellipse(ctx, 0, 0.26, 0.24 - bob, 0.06, 'rgba(0,0,0,0.35)');
  ctx.save();
  ctx.translate(0, bob - 0.04);
  ctx.scale(1.35, 1.35);
  if (kind === 'samosa') {
    shape(ctx, [[0, -0.2], [0.2, 0.14], [-0.2, 0.14]], '#d9962f');
    shape(ctx, [[0, -0.13], [0.11, 0.08], [-0.11, 0.08]], '#f0b850');
    circle(ctx, -0.03, 0.02, 0.015, '#b5783f');
    circle(ctx, 0.04, -0.03, 0.015, '#b5783f');
  } else if (kind === 'chai') {
    // A kulhad of chai with steam.
    shape(ctx, [[-0.14, -0.1], [0.14, -0.1], [0.1, 0.16], [-0.1, 0.16]], '#b5532e');
    ellipse(ctx, 0, -0.1, 0.14, 0.045, '#8f3d20');
    ellipse(ctx, 0, -0.1, 0.11, 0.032, '#c98a52');
    ctx.strokeStyle = 'rgba(240,240,255,0.6)';
    ctx.lineWidth = 0.025;
    ctx.lineCap = 'round';
    for (const dx of [-0.04, 0.05]) {
      const s = (t * 0.8 + dx * 5) % 1;
      ctx.globalAlpha = 1 - s;
      ctx.beginPath();
      ctx.moveTo(dx, -0.16 - s * 0.12);
      ctx.quadraticCurveTo(dx + 0.04, -0.21 - s * 0.12, dx, -0.26 - s * 0.12);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (kind === 'coffee') {
    // A cold cup with a blue sleeve and ice.
    ellipse(ctx, 0, 0.02, 0.15, 0.16, '#8bd9ee');
    ellipse(ctx, 0, -0.12, 0.15, 0.045, '#d9f8ff');
  } else if (kind === 'card') {
    box(ctx, -0.18, -0.12, 0.36, 0.24, 0.03, '#fff');
    rect(ctx, -0.18, -0.12, 0.36, 0.06, '#5b7fae');
    rect(ctx, -0.13, -0.03, 0.09, 0.1, '#c9c2b4');
  } else {
    // A spare life: a heart.
    const beat = 1 + Math.max(0, Math.sin(t * 6)) * 0.08;
    ctx.scale(beat, beat);
    heart(ctx, '#ff5a6e');
    circle(ctx, -0.07, -0.08, 0.035, 'rgba(255,255,255,0.6)');
  }
  ctx.restore();
  const tw = (Math.sin(t * 2.3) + 1) / 2;
  star(ctx, 0.26, -0.26, 0.07 * tw, 'rgba(255,240,180,0.9)');
}

// The student knocked flat after a hit, with stars going round their head.
// `age` is seconds since the hit.
export function drawKnocked(ctx, face, age, still) {
  const squash = still ? 1 : Math.min(1, age / 0.08);
  ctx.save();
  if (!still) ctx.rotate(Math.sin(age * 30) * 0.15 * Math.max(0, 1 - age * 4));
  ctx.scale(1 + 0.35 * squash, 1 - 0.55 * squash);
  drawStudent(ctx, face, 0);
  ctx.restore();
  for (let i = 0; i < 3; i++) {
    const a = (still ? 0 : age * 7) + (i * Math.PI * 2) / 3;
    star(ctx, Math.cos(a) * 0.3, -0.3 + Math.sin(a) * 0.09, 0.08, i % 2 ? '#ffd36b' : '#fff3c4');
  }
}

// Short effects from state.fx, in pixels with the camera applied.
export function drawFx(ctx, T, f) {
  const k = f.age / f.life;
  const x = f.x * T;
  const y = f.y * T;
  ctx.save();
  if (f.type === 'traffic') {
    ctx.translate(x, y - T * 0.32);
    ctx.scale(f.dir * T, T);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const dx of [-0.13, 0.1]) {
      ctx.moveTo(dx - 0.06, -0.13);
      ctx.lineTo(dx + 0.06, 0);
      ctx.lineTo(dx - 0.06, 0.13);
    }
    ctx.lineWidth = 0.17;
    ctx.strokeStyle = '#19172e';
    ctx.stroke();
    ctx.lineWidth = 0.085;
    ctx.strokeStyle = '#ffdf54';
    ctx.stroke();
  } else if (f.type === 'dust') {
    ctx.globalAlpha = 0.45 * (1 - k);
    for (const dx of [-0.22, 0, 0.22]) {
      circle(ctx, x + dx * T * (1 + k), y - k * 0.08 * T, T * (0.05 + 0.07 * k), '#c9c2b4');
    }
  } else if (f.type === 'splash') {
    ctx.globalAlpha = 1 - k;
    for (const r of [0.2, 0.34]) {
      const size = T * (r + 0.25 * k);
      oval(ctx, x, y, size, size * 0.5, '#cfe4ff', Math.max(1.5, T * 0.04));
    }
  } else if (f.type === 'bonk') {
    // A burst where the student was hit.
    ctx.globalAlpha = 1 - k;
    circle(ctx, x, y, T * (0.2 + 0.25 * k), 'rgba(255,90,90,0.35)');
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.2;
      const r0 = T * (0.3 + 0.3 * k);
      const r1 = r0 + T * 0.18 * (1 - k);
      line(ctx, [r0, r1].map((r) => [x + Math.cos(a) * r, y + Math.sin(a) * r]), '#fff', Math.max(2, T * 0.05));
    }
  } else if (f.type === 'sparkle') {
    const color = f.kind === 'life' ? '#ff8a9a' : f.kind === 'chai' ? '#ffcf8a' : '#ffe08a';
    ctx.globalAlpha = 1 - k;
    ring(ctx, x, y, T * (0.15 + 0.45 * k), color, Math.max(2, T * 0.04));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + 0.3;
      star(ctx, x + Math.cos(a) * T * 0.55 * k, y + Math.sin(a) * T * 0.55 * k, T * 0.07 * (1 - k), color);
    }
  } else if (f.type === 'text') {
    const size = Math.max(12, Math.min(f.big ? 24 : 17, T * (f.big ? 0.26 : 0.19)));
    const pop = Math.min(1, f.age / 0.12);
    ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    writeOutlined(ctx, t(f.says), x, y - k * 0.6 * T, f.big ? '#ffd36b' : '#fff', 'center', size * (0.7 + 0.3 * pop), size * 0.3);
  }
  ctx.restore();
}

// "Day 2: Ganga mess", sliding in at the top of the board as a day starts.
// Long text shrinks to fit a phone. `keepOut` lists boxes in board px (the
// chips, and the toast while it shows); the banner moves down until it clears
// all of them.
export function drawBanner(ctx, W, banner, accent, keepOut = []) {
  const { age } = banner;
  const text = t(banner.says);
  const inK = Math.min(1, age / 0.3);
  const outK = Math.max(0, (age - 1.9) / 0.5);
  let size = Math.max(16, Math.min(26, W * 0.03));
  ctx.save();
  ctx.font = `900 ${size}px ${FONT}`;
  let w = ctx.measureText(text).width + size * 1.6;
  const fit = Math.min(1, (W - 16) / w);
  size *= fit;
  w *= fit;
  ctx.font = `900 ${size}px ${FONT}`;
  const h = size * 2;
  const x = (W - w) / 2;
  let top = banner.long && x + w > W - 160 ? 172 : 54;
  const inTheWay = (r) =>
    x < r.x + r.w + BANNER_GAP && x + w > r.x - BANNER_GAP &&
    top < r.y + r.h + BANNER_GAP && top + h > r.y - BANNER_GAP;
  for (let r; (r = keepOut.find(inTheWay)); ) top = r.y + r.h + BANNER_GAP;
  const y = top - (1 - inK) ** 3 * 40 - outK * 30;
  ctx.globalAlpha = inK * (1 - outK);
  box(ctx, x, y, w, h, h / 2, accent);
  write(ctx, text, W / 2, y + h / 2 + 1, themeTextColor(accent));
  ctx.restore();
}

// The rush, right beside the student so it is read without looking away, and
// level with them so it never covers the lane ahead or the "+20"s floating up
// behind: the multiplier, four pips for the steps towards the next one, and a
// bar for the time left before it runs out. (x, y) is the student's centre and
// [x0, x1] what the camera shows, in pixels; it goes on the left near the right
// edge. `pop` (0 to 1) grows it for a moment when the multiplier goes up; it is
// 0 with reduced motion, and everything else stays the same.
const RUSH_INK = ['#fff', '#fff', '#ffd36b', '#ff9b5e'];
export function drawRush(ctx, x, y, x0, x1, T, meter, pop) {
  const { mult, steps, max, left, coffee = 0 } = meter;
  const size = Math.max(12, Math.min(16, T * 0.34));
  const label = `${max ? t({ id: 'rushMax', mult }) : `x${mult}`}${coffee > 0 ? ` ☕${Math.ceil(coffee)}s` : ''}`;
  ctx.save();
  ctx.font = `900 ${size}px ${FONT}`;
  const pip = size * 0.36;
  const gap = size * 0.22;
  const textW = ctx.measureText(label).width;
  const pipsW = max ? 0 : 4 * pip + 3 * gap + size * 0.45;
  const pad = size * 0.5;
  const w = textW + pipsW + pad * 2;
  const h = size * 1.55;
  const away = T * 0.45 + 4;
  const right = x + away + w <= x1 - 4 || x - away - w < x0 + 4;
  ctx.translate(right ? x + away : x - away - w, y - h / 2);
  if (pop > 0) {
    ctx.translate(w / 2, h / 2);
    ctx.scale(1 + 0.25 * pop, 1 + 0.25 * pop);
    ctx.translate(-w / 2, -h / 2);
  }
  box(ctx, 0, 0, w, h, h / 2, 'rgba(14,12,34,0.82)');
  write(ctx, label, pad, h / 2 - size * 0.04, RUSH_INK[mult], 'left');
  for (let i = 0; i < (max ? 0 : 4); i++) {
    const cx = pad + textW + size * 0.45 + i * (pip + gap) + pip / 2;
    circle(ctx, cx, h / 2, pip / 2, i < steps ? RUSH_INK[Math.min(3, mult + 1)] : 'rgba(255,255,255,0.25)');
  }
  // Time left: a bar along the bottom edge that empties over RUSH_GAP.
  const barW = (w - h) * left;
  if (barW > 0) box(ctx, h / 2, h - 3, barW, 3, 1.5, left < 0.35 ? '#ff6b6b' : RUSH_INK[Math.max(2, mult)]);
  ctx.restore();
}
