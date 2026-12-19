import { circle, ellipse, box } from './shapes.js';
import { drawStudent } from './student.js';
import { drawDog } from './dog.js';
import { MENUS, CANTEEN } from '../data/menus.js';

// Dinner, played out on the board itself when the student reaches the mess:
// they walk to a table outside the mess door, a thali lands on it, and they
// eat until the next day starts. Everything here is in pixels with the
// camera already applied; `T` is the tile size.

const FONT = 'Lato, "Helvetica Neue", Arial, sans-serif';
const WALK = 0.6; // seconds to walk to the table
const BITE = 0.8; // seconds per spoonful
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const ease = (k) => 1 - (1 - k) ** 2;

// Where the seat and table are, in tiles: just below the mess door.
// In the mess that is the mess door; after closing, the canteen counter.
export function dinnerSpot(cols, place = 'mess') {
  const mid = Math.floor(cols / 2);
  return { x: place === 'canteen' ? mid + 3.5 : mid + 0.5, seatY: 1.08, tableY: 1.56 };
}

function inTiles(ctx, T, x, y, draw) {
  ctx.save();
  ctx.translate(x * T, y * T);
  ctx.scale(T, T);
  draw();
  ctx.restore();
}

// Dinner plates are built from a few parts, so a new dish in src/data/menus.js needs no
// new drawing code. Every part is drawn centred on (x, y), in plate units (the thali is
// about 0.5 across), and shrinks as `left` goes from 1 (full) towards 0.2 (nearly eaten).

function dots(ctx, x, y, r, n, size, fill, turn = 0) {
  for (let i = 0; i < n; i++) {
    const a = turn + i * 2.4; // spread round without lining up
    const d = r * Math.sqrt((i + 0.5) / n);
    circle(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, size, fill);
  }
}

function blob(ctx, x, y, rx, ry, fill, bumps = 7, turn = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const k = 1 + 0.12 * Math.sin(a * bumps + turn);
    ctx.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k);
  }
  ctx.fill();
}

const TOPPINGS = {
  beans: (ctx, x, y, r, c) => {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3;
      ellipse(ctx, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.28, r * 0.17, c);
    }
  },
  chana: (ctx, x, y, r, c) => dots(ctx, x, y, r * 0.75, 7, r * 0.17, c),
  cubes: (ctx, x, y, r, c) => {
    for (const [dx, dy] of [[-0.4, -0.25], [0.3, -0.35], [-0.1, 0.35], [0.4, 0.25]]) {
      box(ctx, x + dx * r - r * 0.17, y + dy * r - r * 0.17, r * 0.34, r * 0.34, r * 0.05, c);
    }
  },
  balls: (ctx, x, y, r, c) => {
    for (const [dx, dy] of [[-0.35, -0.2], [0.35, -0.2], [0, 0.35]]) {
      circle(ctx, x + dx * r, y + dy * r, r * 0.33, c);
      circle(ctx, x + dx * r - r * 0.1, y + dy * r - r * 0.1, r * 0.08, 'rgba(255,255,255,0.35)');
    }
  },
  eggs: (ctx, x, y, r) => {
    for (const dx of [-0.38, 0.38]) {
      ellipse(ctx, x + dx * r, y, r * 0.34, r * 0.45, '#fbfaf5');
      circle(ctx, x + dx * r, y, r * 0.2, '#f2b51e');
    }
  },
  pakora: (ctx, x, y, r, c) => {
    blob(ctx, x - r * 0.35, y - r * 0.1, r * 0.3, r * 0.26, c, 5);
    blob(ctx, x + r * 0.35, y + r * 0.2, r * 0.28, r * 0.24, c, 5, 1);
  },
  cream: (ctx, x, y, r) => {
    ctx.strokeStyle = '#fbf6ea';
    ctx.lineWidth = r * 0.14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const a = i * 0.55;
      const d = r * 0.65 * (1 - i / 22);
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.stroke();
  },
  nuts: (ctx, x, y, r, c) => {
    dots(ctx, x, y, r * 0.7, 4, r * 0.1, c);
    for (let i = 0; i < 3; i++) ellipse(ctx, x + (i - 1) * r * 0.4, y + r * 0.3 * (i % 2 ? -1 : 1), r * 0.16, r * 0.07, '#e8c79a');
  },
  specks: (ctx, x, y, r, c) => dots(ctx, x, y, r * 0.8, 9, r * 0.07, c),
  butter: (ctx, x, y, r, c) => {
    box(ctx, x - r * 0.25, y - r * 0.25, r * 0.5, r * 0.5, r * 0.08, c);
    dots(ctx, x, y, r * 0.85, 6, r * 0.08, '#f6f0e4', 1);
  },
};

// A roti or paratha: a flat round with toasted spots. Parathas are golden with butter.
function flatbread(ctx, x, y, r, fill, spot, spots) {
  circle(ctx, x, y, r, fill);
  dots(ctx, x, y, r * 0.8, spots, r * 0.11, spot);
}

const SIDE = 'side';
const CUP = 'cup';

// Each part: [where it goes, size, draw(ctx, x, y, left, ...options)].
export const PARTS = {
  katori: [SIDE, 0.075, (ctx, x, y, left, food, topping, tc) => {
    circle(ctx, x, y, 0.075, '#9aa2ad');
    circle(ctx, x, y, 0.062, '#d3d8de');
    const r = 0.05 * (0.35 + 0.65 * left);
    circle(ctx, x, y, r, food);
    if (topping && left > 0.4) TOPPINGS[topping](ctx, x, y, r, tc);
  }],
  rice: ['main', 0.1, (ctx, x, y, left) => {
    blob(ctx, x, y, 0.1 * left, 0.065 * left, '#fbf8f0', 9);
    dots(ctx, x, y, 0.07 * left, 6, 0.008, '#e9e2d0');
  }],
  biryani: ['main', 0.15, (ctx, x, y, left) => {
    blob(ctx, x, y, 0.15 * left, 0.1 * left, '#f6ead0', 9);
    dots(ctx, x, y, 0.12 * left, 14, 0.016 * left, '#e8962e', 0.5); // saffron rice
    dots(ctx, x, y, 0.1 * left, 6, 0.014 * left, '#5aa64a', 2); // peas
    dots(ctx, x, y, 0.09 * left, 5, 0.014 * left, '#e4572e', 3); // carrot
    ellipse(ctx, x + 0.04 * left, y - 0.03 * left, 0.025 * left, 0.012 * left, '#2f8f3a'); // mint
  }],
  roti: ['main', 0.075, (ctx, x, y, left) => flatbread(ctx, x, y, 0.075 * (0.4 + 0.6 * left), '#e2b97c', '#b5783f', 4)],
  paratha: ['main', 0.085, (ctx, x, y, left) => {
    const r = 0.085 * (0.4 + 0.6 * left);
    flatbread(ctx, x, y, r, '#e3a548', '#9c5a20', 6);
    box(ctx, x - r * 0.25, y - r * 0.25, r * 0.4, r * 0.4, r * 0.06, '#fff0a8'); // butter
  }],
  bhatura: ['main', 0.12, (ctx, x, y, left) => {
    const r = 0.12 * (0.4 + 0.6 * left);
    ellipse(ctx, x, y, r, r * 0.8, '#e9c27d');
    ellipse(ctx, x - r * 0.1, y - r * 0.1, r * 0.75, r * 0.55, '#f4d99a'); // puffed up
    ellipse(ctx, x - r * 0.3, y - r * 0.3, r * 0.25, r * 0.12, 'rgba(255,255,255,0.5)');
  }],
  pav: ['main', 0.12, (ctx, x, y, left) => {
    const s = 0.065 * (0.4 + 0.6 * left);
    for (const dx of [-0.55, 0.55]) {
      box(ctx, x + dx * s * 1.9 - s, y - s, s * 2, s * 2, s * 0.7, '#c97a35');
      box(ctx, x + dx * s * 1.9 - s * 0.75, y - s * 0.75, s * 1.5, s * 1.5, s * 0.55, '#e39a4c');
      circle(ctx, x + dx * s * 1.9, y, s * 0.3, '#ffe58a'); // butter
    }
  }],
  papad: ['main', 0.08, (ctx, x, y, left) => {
    blob(ctx, x, y, 0.08 * left, 0.08 * left, '#f1dfa8', 11);
    dots(ctx, x, y, 0.06 * left, 7, 0.007, '#8a6a3a');
  }],
  onion: ['main', 0.06, (ctx, x, y, left) => {
    const r = 0.04 * (0.4 + 0.6 * left);
    for (const [dx, dy] of [[-0.8, 0], [0.6, -0.6]]) {
      circle(ctx, x + dx * r, y + dy * r, r, '#c75b8f');
      circle(ctx, x + dx * r, y + dy * r, r * 0.75, '#f3d6e6');
      circle(ctx, x + dx * r, y + dy * r, r * 0.45, '#c75b8f');
      circle(ctx, x + dx * r, y + dy * r, r * 0.3, '#f3d6e6');
    }
    ctx.fillStyle = '#c8d83a'; // a wedge of lemon
    ctx.beginPath();
    ctx.moveTo(x + r * 0.3, y + r * 1.2);
    ctx.arc(x + r * 0.3, y + r * 1.2, r * 0.9, -0.2, Math.PI * 0.55);
    ctx.fill();
  }],
  pickle: ['main', 0.04, (ctx, x, y, left) => {
    blob(ctx, x, y, 0.035 * left, 0.028 * left, '#c4421b', 4);
    dots(ctx, x, y, 0.02 * left, 3, 0.007, '#f0b23a');
  }],
  bread: ['main', 0.1, (ctx, x, y, left) => {
    const s = 0.065 * (0.4 + 0.6 * left);
    for (const [dx, dy] of [[-0.45, -0.2], [0.45, 0.2]]) {
      box(ctx, x + dx * s * 1.6 - s, y + dy * s * 1.6 - s, s * 2, s * 2, s * 0.35, '#b97a3c');
      box(ctx, x + dx * s * 1.6 - s * 0.8, y + dy * s * 1.6 - s * 0.8, s * 1.6, s * 1.6, s * 0.25, '#f3dfb2');
    }
  }],
  omelette: ['main', 0.1, (ctx, x, y, left) => {
    blob(ctx, x, y, 0.1 * left, 0.075 * left, '#f6d054', 5);
    dots(ctx, x, y, 0.07 * left, 4, 0.01, '#3d9a3a');
    dots(ctx, x, y, 0.06 * left, 4, 0.01, '#d6453b', 2);
    dots(ctx, x, y, 0.06 * left, 3, 0.012, '#f3d6e6', 4);
  }],
  sandwich: ['main', 0.12, (ctx, x, y, left) => {
    // A square sandwich cut corner to corner: two triangles, a little apart.
    const s = 0.085 * (0.4 + 0.6 * left);
    const tri = (k, pts, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (const [px, py] of pts) ctx.lineTo(x + px * s * k, y + py * s * k);
      ctx.fill();
    };
    for (const d of [-1, 1]) {
      ctx.save();
      ctx.translate(d * s * 0.3, d * s * 0.3);
      const corner = d < 0 ? [-1, -1] : [1, 1];
      const pts = [corner, [1, -1], [-1, 1]];
      tri(1, pts, '#b97a3c');
      tri(0.78, pts.map(([px, py]) => [px + corner[0] * 0.08, py + corner[1] * 0.08]), '#f3dfb2');
      ctx.strokeStyle = '#5aa64a'; // the filling shows along the cut
      ctx.lineWidth = s * 0.16;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.92, y - s * 0.92);
      ctx.lineTo(x - s * 0.92, y + s * 0.92);
      ctx.stroke();
      ctx.restore();
    }
  }],
  noodles: ['main', 0.16, (ctx, x, y, left, extra) => {
    circle(ctx, x, y, 0.16 * (0.4 + 0.6 * left), '#f2c94c');
    ctx.strokeStyle = '#d9a52c';
    ctx.lineWidth = 0.018;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1;
      const r = 0.1 * left;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.45, a, a + 2.2);
      ctx.stroke();
    }
    if (extra === 'cheese') {
      // Grated cheese on top: pale yellow strands.
      ctx.strokeStyle = '#fff3b0';
      ctx.lineWidth = 0.014;
      for (let i = 0; i < 9; i++) {
        const a = i * 2.3;
        const d = 0.08 * left * Math.sqrt((i + 0.5) / 9);
        const px = x + Math.cos(a) * d;
        const py = y + Math.sin(a) * d;
        ctx.beginPath();
        ctx.moveTo(px - 0.018, py - 0.008 * (i % 2 ? 1 : -1));
        ctx.lineTo(px + 0.018, py + 0.008 * (i % 2 ? 1 : -1));
        ctx.stroke();
      }
    }
    circle(ctx, x - 0.04, y - 0.04, 0.018 * left, '#5aa64a');
    circle(ctx, x + 0.05, y + 0.05, 0.018 * left, '#d6453b');
  }],
  // Drinks stand next to the plate and are seen from the side, like the kulhad always was.
  kulhad: [CUP, 0.08, (ctx, x, y, left) => {
    ctx.fillStyle = '#b5532e';
    ctx.beginPath();
    ctx.moveTo(x - 0.08, y - 0.09);
    ctx.lineTo(x + 0.08, y - 0.09);
    ctx.lineTo(x + 0.05, y + 0.09);
    ctx.lineTo(x - 0.05, y + 0.09);
    ctx.closePath();
    ctx.fill();
    ellipse(ctx, x, y - 0.09, 0.08, 0.03, '#c98a52');
    ellipse(ctx, x, y - 0.09, 0.065 * left, 0.022 * left, '#b07a4a'); // chai
  }],
  glass: [CUP, 0.07, (ctx, x, y, left, drink) => {
    box(ctx, x - 0.065, y - 0.16, 0.13, 0.27, 0.025, 'rgba(220,235,245,0.55)');
    const h = 0.24 * left;
    box(ctx, x - 0.055, y + 0.1 - h, 0.11, h, 0.02, drink);
    box(ctx, x - 0.055, y + 0.1 - h, 0.11, 0.035, 0.015, '#f3e6d2'); // froth
    box(ctx, x + 0.015, y - 0.22, 0.016, 0.2, 0.008, '#e4572e'); // a straw
  }],
};

// Where parts go on each kind of plate, by how many of that kind there are.
const BASES = {
  thali: {
    r: 0.27,
    draw: (ctx) => {
      circle(ctx, 0, 0, 0.27, '#9aa2ad');
      circle(ctx, 0, 0, 0.24, '#dde1e6');
    },
    side: [[[0, -0.12]], [[-0.09, -0.12], [0.09, -0.12]], [[-0.13, -0.1], [0.02, -0.15], [0.15, -0.06]]],
    main: [[[0, 0.08]], [[-0.07, 0.09], [0.11, 0.1]], [[-0.11, 0.08], [0.04, 0.14], [0.15, 0.06]]],
  },
  plate: {
    r: 0.22,
    draw: (ctx) => {
      circle(ctx, 0, 0, 0.22, '#c9d1d9');
      circle(ctx, 0, 0, 0.2, '#f7f8fa');
      circle(ctx, 0, 0, 0.15, '#eef1f4');
    },
    main: [[[0, 0]], [[-0.07, -0.02], [0.08, 0.05]], [[-0.08, -0.05], [0.08, -0.04], [0, 0.1]]],
  },
  bowl: {
    r: 0.22,
    draw: (ctx) => {
      circle(ctx, 0, 0, 0.22, '#9aa2ad');
      circle(ctx, 0, 0, 0.19, '#dde1e6');
    },
    main: [[[0, 0]]],
  },
};
export const PLATES = Object.keys(BASES);

// Which plate goes with a dish, looked up by its name.
export function dishFor(meal) {
  const list = meal.place === 'canteen' ? CANTEEN : MENUS;
  return list.find((dish) => dish.name === meal.menu) || list[0];
}

// The dish, centred on (0, 0). It empties as `eaten` goes from 0 to 1.
export function drawPlate(ctx, dish, eaten) {
  const left = 1 - 0.8 * eaten;
  const base = BASES[dish.on];
  const parts = dish.food.map((item) => (Array.isArray(item) ? item : [item]));
  const cups = parts.filter(([name]) => PARTS[name][0] === CUP);
  const shift = cups.length ? -0.05 : 0; // make room for a drink on the right
  ctx.save();
  ctx.translate(shift, 0);
  base.draw(ctx);
  const seen = {};
  for (const [name, ...options] of parts) {
    const [kind, , draw] = PARTS[name];
    if (kind === CUP) continue;
    const slots = base[kind];
    const all = parts.filter(([n]) => PARTS[n][0] === kind).length;
    const [x, y] = slots[all - 1][(seen[kind] = (seen[kind] || 0) + 1) - 1];
    draw(ctx, x, y, left, ...options);
  }
  ctx.restore();
  cups.forEach(([name, ...options], i) => PARTS[name][2](ctx, 0.3 + i * 0.16, 0, left, ...options));
}

// The student, the table and the food. `el` is seconds since arriving,
// `total` how long dinner lasts, `from` where the student stood ({x, y} in
// tiles), `still` true when the visitor prefers reduced motion, `meal` the
// game's meal ({ place, menu }).
export function drawDinner(ctx, T, cols, el, total, from, still, meal) {
  const { place } = meal;
  const dish = dishFor(meal);
  const spot = dinnerSpot(cols, place);
  const walk = still ? 1 : ease(Math.min(1, el / WALK));
  const sx = from.x + (spot.x - from.x) * walk;
  const sy = from.y + (spot.seatY - from.y) * walk;
  const seated = walk >= 1;
  const eating = seated ? Math.max(0, el - WALK) / (total - WALK) : 0;

  if (seated) {
    const bob = still ? 0 : Math.abs(Math.sin(el * 7)) * 0.03;
    inTiles(ctx, T, sx, sy, () => {
      ctx.scale(1.25, 1.25);
      drawStudent(ctx, 2, bob);
    });
  } else {
    const sideways = Math.abs(spot.x - from.x) > Math.abs(spot.seatY - from.y);
    const face = sideways ? (spot.x > from.x ? 1 : 3) : 2;
    inTiles(ctx, T, sx, sy, () => drawStudent(ctx, face, Math.abs(Math.sin(el * 14)) * 0.08));
  }

  // The table pops in, with the thali on it once the student sits down.
  const pop = still ? 1 : Math.min(1, el / 0.3);
  const grow = 0.6 + 0.4 * pop + 0.12 * Math.sin(pop * Math.PI);
  inTiles(ctx, T, spot.x, spot.tableY, () => {
    ctx.scale(grow, grow);
    ellipse(ctx, 0, 0.38, 0.82, 0.08, 'rgba(0,0,0,0.35)');
    box(ctx, -0.85, -0.34, 1.7, 0.7, 0.07, '#7a4a2a');
    box(ctx, -0.8, -0.3, 1.6, 0.62, 0.06, '#a86f43');
    for (const y of [-0.14, 0.02, 0.18]) box(ctx, -0.8, y, 1.6, 0.015, 0, 'rgba(90,50,25,0.35)');
    circle(ctx, 0.6, -0.1, 0.08, '#9aa2ad'); // a steel glass of water
    circle(ctx, 0.6, -0.1, 0.062, '#cfe6f2');
    if (seated) {
      ctx.translate(0, 0.02);
      ctx.scale(1.25, 1.25);
      drawPlate(ctx, dish, Math.min(1, eating * 1.1));
    }
  });
  // A campus dog smells dinner, trots over and sits by the table, wagging.
  if (el > 0.8) {
    const come = still ? 1 : ease(Math.min(1, (el - 0.8) / 1.1));
    const dx = spot.x + 1.3 + (1 - come) * 4;
    const dog = { phase: come < 1 ? el * 1.6 : 0, look: 0, len: 1 };
    inTiles(ctx, T, dx, spot.tableY + 0.05, () => {
      ctx.scale(-0.85, 0.85);
      drawDog(ctx, dog, {});
      if (come >= 1 && !still) {
        ctx.strokeStyle = '#c8a27a';
        ctx.lineWidth = 0.06;
        ctx.lineCap = 'round';
        const wag = Math.sin(el * 18) * 0.5;
        ctx.beginPath();
        ctx.moveTo(-0.34, -0.02);
        ctx.lineTo(-0.34 - Math.cos(1 + wag) * 0.18, -0.02 - Math.sin(1 + wag) * 0.18);
        ctx.stroke();
      }
    });
  }

  if (!seated) return;

  // Hearts drift up: dinner is good.
  if (!still) {
    for (let i = 0; i < 2; i++) {
      const k = ((el - WALK) * 0.6 + i * 0.5) % 1;
      const hx = (spot.x - 0.35 + i * 0.7 + Math.sin(k * 6 + i) * 0.06) * T;
      const hy = (spot.seatY - 0.2 - k * 0.6) * T;
      ctx.save();
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9;
      ctx.translate(hx, hy);
      ctx.scale(T * 0.5, T * 0.5);
      ctx.fillStyle = '#ff7a8c';
      ctx.beginPath();
      ctx.moveTo(0, 0.16);
      ctx.bezierCurveTo(-0.26, -0.02, -0.14, -0.26, 0, -0.1);
      ctx.bezierCurveTo(0.14, -0.26, 0.26, -0.02, 0, 0.16);
      ctx.fill();
      ctx.restore();
    }
  }

  // Steam off the food.
  ctx.save();
  ctx.strokeStyle = 'rgba(235,240,255,0.55)';
  ctx.lineWidth = Math.max(1.5, T * 0.025);
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const rise = still ? 0.15 : ((el * 0.5 + i * 0.33) % 1) * 0.35;
    const bx = (spot.x - 0.12 + i * 0.12) * T;
    const by = (spot.tableY - 0.05 - rise) * T;
    ctx.globalAlpha = 1 - rise / 0.35;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + 0.05 * T, by - 0.05 * T, bx, by - 0.1 * T);
    ctx.quadraticCurveTo(bx - 0.05 * T, by - 0.15 * T, bx, by - 0.2 * T);
    ctx.stroke();
  }
  ctx.restore();

  // The right arm carries spoonfuls from the thali up to the mouth, or a bite held in the
  // fingers for food that's eaten by hand.
  const phase = still ? 0.3 : ((el - WALK) / BITE) % 1;
  const lift = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
  const hx = spot.x + 0.04 - 0.04 * lift;
  const hy = spot.tableY + 0.02 - (spot.tableY - spot.seatY - 0.05) * lift;
  inTiles(ctx, T, 0, 0, () => {
    ctx.strokeStyle = '#3fb6a8';
    ctx.lineWidth = 0.09;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(spot.x + 0.3, spot.seatY + 0.05);
    ctx.lineTo(hx - 0.07, hy + 0.04);
    ctx.stroke();
    circle(ctx, hx - 0.07, hy + 0.04, 0.05, '#c68a5e');
    if (dish.hands) {
      if (lift > 0.1 && phase < 0.5) circle(ctx, hx - 0.04, hy + 0.01, 0.03, '#e3a548');
      return;
    }
    ctx.strokeStyle = '#8f97a3';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(hx - 0.07, hy + 0.04);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ellipse(ctx, hx, hy, 0.045, 0.03, '#c9ced6');
    if (lift > 0.1 && phase < 0.5) circle(ctx, hx, hy, 0.022, '#fbf8f0');
  });
}

function bubble(ctx, x0, y, text, size, edge) {
  ctx.font = `800 ${size}px ${FONT}`;
  const w = ctx.measureText(text).width + size * 1.1;
  const x = Math.min(x0, edge - w - 6); // keep it on the board
  const h = size * 1.7;
  box(ctx, x, y - h, w, h, h / 2, '#fff');
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  const tail = Math.max(x, Math.min(x0, x + w - size * 1.4)); // points at the speaker
  ctx.moveTo(tail + size * 0.5, y - 1);
  ctx.lineTo(tail + size * 0.1, y + size * 0.55);
  ctx.lineTo(tail + size * 1.1, y - 1);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.87)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + size * 0.55, y - h / 2);
}

// The words over the scene: the menu in a speech bubble, the points
// floating up, and a "yum!" now and then. Drawn after the night lighting so
// they stay crisp.
export function drawDinnerText(ctx, T, cols, el, meal, still) {
  if (el < WALK) return;
  const spot = dinnerSpot(cols, meal.place);
  const size = Math.max(12, Math.min(22, T * 0.24));
  const k = el - WALK;
  ctx.save();

  const appear = still ? 1 : Math.min(1, k / 0.25);
  ctx.globalAlpha = appear;
  bubble(ctx, (spot.x + 0.22) * T, (spot.seatY - 0.22) * T - (1 - appear) * 6, meal.place === 'canteen' ? `${cap(meal.menu)} it is.` : `${cap(meal.menu)}!`, size, cols * T);

  ctx.lineWidth = size * 0.28;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(14,12,34,0.8)';
  ctx.textBaseline = 'middle';

  const rise = still ? 0.3 : Math.min(1, k / 2.4);
  ctx.globalAlpha = 1 - rise * 0.6;
  ctx.font = `900 ${size * 1.1}px ${FONT}`;
  ctx.textAlign = 'right';
  const px = (spot.x - 0.95) * T;
  const py = (spot.tableY - rise * 0.45) * T;
  const points = (meal.bonus < 0 ? '' : '+') + meal.bonus; // the canteen's bill
  ctx.strokeText(points, px, py);
  ctx.fillStyle = '#ffd36b';
  ctx.fillText(points, px, py);

  const phase = (k / BITE) % 1;
  if (!still && phase > 0.45 && phase < 0.9 && Math.floor(k / BITE) % 2 === 1) {
    ctx.globalAlpha = 1 - (phase - 0.45) / 0.45;
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.textAlign = 'left';
    const yx = (spot.x + 0.92) * T;
    const yy = (spot.tableY + 0.1 - (phase - 0.45) * 0.4) * T;
    ctx.strokeText('yum!', yx, yy);
    ctx.fillStyle = '#fff';
    ctx.fillText('yum!', yx, yy);
  }
  ctx.restore();
}
