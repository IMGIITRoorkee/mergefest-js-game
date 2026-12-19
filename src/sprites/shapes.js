import { lang } from '../i18n/t.js';

// Small drawing helpers. Sprites draw in tile units: one tile is 1 x 1.

// Lato has no Devanagari letters. The browser takes those from the system's own
// font: Nirmala UI, Noto Sans Devanagari, Kohinoor Devanagari.
export const FONT = 'Lato, "Helvetica Neue", Arial, sans-serif';

export function circle(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The outline of a circle.
export function ring(ctx, x, y, r, stroke, width) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

// The outline of an ellipse.
export function oval(ctx, x, y, rx, ry, stroke, width) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
}

export function rect(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

export function box(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
  ctx.fill();
}

// A filled shape with straight sides.
export function shape(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.fill();
}

export function line(ctx, points, stroke, width) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  // Starting with lineTo instead would add a dot, and blur the first corner.
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

export function heart(ctx, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, 0.16);
  ctx.bezierCurveTo(-0.26, -0.02, -0.14, -0.26, 0, -0.1);
  ctx.bezierCurveTo(0.14, -0.26, 0.26, -0.02, 0, 0.16);
  ctx.fill();
}

// Where fillText and strokeText should put `text`, so that it looks centred on y
// and is aligned on x. The browser does that well for English. In Hindi:
// - Safari 26 draws centred text half its width too far right, so it's always
//   drawn from its left edge.
// - The marks above the letters make it look too high, so it goes halfway to the
//   middle of everything drawn, marks and all.
function place(ctx, text, x, y, align) {
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (lang === 'en') return [x, y];
  ctx.textAlign = 'left';
  const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = ctx.measureText(text);
  return [x - width * { left: 0, center: 0.5, right: 1 }[align], y + (up - down) / 4];
}

// Words on one line, with their middle at y, in the font set on `ctx`.
export function write(ctx, text, x, y, fill, align = 'center') {
  ctx.fillStyle = fill;
  ctx.fillText(text, ...place(ctx, text, x, y, align));
}

// The same with a dark edge, for words that float over the board.
export function writeOutlined(ctx, text, x, y, fill, align, size, edge, ink = 'rgba(14,12,34,0.85)') {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = edge;
  ctx.strokeStyle = ink;
  ctx.strokeText(text, ...place(ctx, text, x, y, align));
  write(ctx, text, x, y, fill, align);
}

export function wheel(ctx, x, y, r) {
  ring(ctx, x, y, r, '#15171b', 0.05);
  circle(ctx, x, y, 0.025, '#8b9098');
}

// A soft pool of light, for lamps and headlights. Use with 'lighter' blending.
export function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  rect(ctx, x - r, y - r, r * 2, r * 2, g);
}

// Runs `draw` in tile units, with (0, 0) at (x, y) tiles. `flip` mirrors it.
export function inTiles(ctx, T, x, y, draw, flip) {
  ctx.save();
  ctx.translate(x * T, y * T);
  ctx.scale(flip ? -T : T, T);
  draw();
  ctx.restore();
}
