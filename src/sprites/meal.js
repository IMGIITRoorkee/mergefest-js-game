import { FONT, circle, ellipse, box, heart, inTiles, line, shape, write, writeOutlined } from './shapes.js';
import { drawStudent } from './student.js';
import { drawDog } from './dog.js';
import { MENUS, BREAKFAST, CANTEEN } from '../data/menus.js';
import { t } from '../i18n/t.js';

// Dinner, played out on the board itself when the student reaches the mess:
// they walk to a table outside the mess door, a thali lands on it, and they
// eat until the next day starts. Everything here is in pixels with the
// camera already applied; `T` is the tile size.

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

// Dinner plates are built from a few parts, so a new dish in src/data/menus.js needs no
// new drawing code. Every part is drawn centred on (0, 0), in plate units (the thali is
// about 0.5 across), and shrinks as `left` goes from 1 (full) towards 0.2 (nearly eaten).

function dots(ctx, r, n, size, fill, turn = 0) {
  for (let i = 0; i < n; i++) {
    const a = turn + i * 2.4; // spread round without lining up
    const d = r * Math.sqrt((i + 0.5) / n);
    circle(ctx, Math.cos(a) * d, Math.sin(a) * d, size, fill);
  }
}

function blob(ctx, x, y, rx, ry, fill, bumps = 7, turn = 0) {
  const points = [];
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const k = 1 + 0.12 * Math.sin(a * bumps + turn);
    points.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  shape(ctx, points, fill);
}

// On top of a katori, in units of its radius.
const TOPPINGS = {
  beans: (ctx, c) => {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3;
      ellipse(ctx, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.28, 0.17, c);
    }
  },
  chana: (ctx, c) => dots(ctx, 0.75, 7, 0.17, c),
  cubes: (ctx, c) => {
    for (const [dx, dy] of [[-0.4, -0.25], [0.3, -0.35], [-0.1, 0.35], [0.4, 0.25]]) {
      box(ctx, dx - 0.17, dy - 0.17, 0.34, 0.34, 0.05, c);
    }
  },
  balls: (ctx, c) => {
    for (const [dx, dy] of [[-0.35, -0.2], [0.35, -0.2], [0, 0.35]]) {
      circle(ctx, dx, dy, 0.33, c);
      circle(ctx, dx - 0.1, dy - 0.1, 0.08, 'rgba(255,255,255,0.35)');
    }
  },
  eggs: (ctx) => {
    for (const dx of [-0.38, 0.38]) {
      ellipse(ctx, dx, 0, 0.34, 0.45, '#fbfaf5');
      circle(ctx, dx, 0, 0.2, '#f2b51e');
    }
  },
  pakora: (ctx, c) => {
    blob(ctx, -0.35, -0.1, 0.3, 0.26, c, 5);
    blob(ctx, 0.35, 0.2, 0.28, 0.24, c, 5, 1);
  },
  cream: (ctx, c = '#fbf6ea') => { // a swirl, or a jalebi
    const points = [];
    for (let i = 0; i <= 20; i++) {
      const a = i * 0.55;
      const d = 0.65 * (1 - i / 22);
      points.push([Math.cos(a) * d, Math.sin(a) * d]);
    }
    line(ctx, points, c, 0.14);
  },
  nuts: (ctx, c) => {
    dots(ctx, 0.7, 4, 0.1, c);
    for (let i = 0; i < 3; i++) ellipse(ctx, (i - 1) * 0.4, 0.3 * (i % 2 ? -1 : 1), 0.16, 0.07, '#e8c79a');
  },
  specks: (ctx, c) => dots(ctx, 0.8, 9, 0.07, c),
  butter: (ctx, c) => {
    box(ctx, -0.25, -0.25, 0.5, 0.5, 0.08, c);
    dots(ctx, 0.85, 6, 0.08, '#f6f0e4', 1);
  },
};

// A roti or paratha: a flat round with toasted spots. Parathas are golden with butter.
function flatbread(ctx, fill, spot, spots) {
  circle(ctx, 0, 0, 1, fill);
  dots(ctx, 0.8, spots, 0.11, spot);
}

// Draws something that gets smaller as it's eaten, in units of its full `size`.
function bitten(ctx, size, left, draw) {
  inTiles(ctx, size * (0.4 + 0.6 * left), 0, 0, draw);
}

// Where a part goes, if it isn't on the 'main' part of the plate.
const PLACE = { katori: 'side', kulhad: 'cup', glass: 'cup' };
const placeOf = ([name]) => PLACE[name] || 'main';

// Each part is draw(ctx, left, ...options).
export const PARTS = {
  katori: (ctx, left, food, topping, tc) => {
    circle(ctx, 0, 0, 0.075, '#9aa2ad');
    circle(ctx, 0, 0, 0.062, '#d3d8de');
    const r = 0.05 * (0.35 + 0.65 * left);
    circle(ctx, 0, 0, r, food);
    if (topping && left > 0.4) inTiles(ctx, r, 0, 0, () => TOPPINGS[topping](ctx, tc));
  },
  rice: (ctx, left) => {
    blob(ctx, 0, 0, 0.1 * left, 0.065 * left, '#fbf8f0', 9);
    dots(ctx, 0.07 * left, 6, 0.008, '#e9e2d0');
  },
  biryani: (ctx, left, rice = '#f6ead0') => {
    blob(ctx, 0, 0, 0.15 * left, 0.1 * left, rice, 9);
    dots(ctx, 0.12 * left, 14, 0.016 * left, '#e8962e', 0.5); // saffron rice
    dots(ctx, 0.1 * left, 6, 0.014 * left, '#5aa64a', 2); // peas
    dots(ctx, 0.09 * left, 5, 0.014 * left, '#e4572e', 3); // carrot
    ellipse(ctx, 0.04 * left, -0.03 * left, 0.025 * left, 0.012 * left, '#2f8f3a'); // mint
  },
  roti: (ctx, left) => bitten(ctx, 0.075, left, () => flatbread(ctx, '#e2b97c', '#b5783f', 4)),
  paratha: (ctx, left) => bitten(ctx, 0.085, left, () => {
    flatbread(ctx, '#e3a548', '#9c5a20', 6);
    box(ctx, -0.25, -0.25, 0.4, 0.4, 0.06, '#fff0a8'); // butter
  }),
  bhatura: (ctx, left) => bitten(ctx, 0.12, left, () => {
    ellipse(ctx, 0, 0, 1, 0.8, '#e9c27d');
    ellipse(ctx, -0.1, -0.1, 0.75, 0.55, '#f4d99a'); // puffed up
    ellipse(ctx, -0.3, -0.3, 0.25, 0.12, 'rgba(255,255,255,0.5)');
  }),
  pav: (ctx, left) => bitten(ctx, 0.065, left, () => {
    for (const dx of [-0.55, 0.55]) {
      box(ctx, dx * 1.9 - 1, -1, 2, 2, 0.7, '#c97a35');
      box(ctx, dx * 1.9 - 0.75, -0.75, 1.5, 1.5, 0.55, '#e39a4c');
      circle(ctx, dx * 1.9, 0, 0.3, '#ffe58a'); // butter
    }
  }),
  papad: (ctx, left) => {
    blob(ctx, 0, 0, 0.08 * left, 0.08 * left, '#f1dfa8', 11);
    dots(ctx, 0.06 * left, 7, 0.007, '#8a6a3a');
  },
  onion: (ctx, left) => bitten(ctx, 0.04, left, () => {
    for (const [dx, dy] of [[-0.8, 0], [0.6, -0.6]]) {
      circle(ctx, dx, dy, 1, '#c75b8f');
      circle(ctx, dx, dy, 0.75, '#f3d6e6');
      circle(ctx, dx, dy, 0.45, '#c75b8f');
      circle(ctx, dx, dy, 0.3, '#f3d6e6');
    }
    ctx.fillStyle = '#c8d83a'; // a wedge of lemon
    ctx.beginPath();
    ctx.moveTo(0.3, 1.2);
    ctx.arc(0.3, 1.2, 0.9, -0.2, Math.PI * 0.55);
    ctx.fill();
  }),
  pickle: (ctx, left) => {
    blob(ctx, 0, 0, 0.035 * left, 0.028 * left, '#c4421b', 4);
    dots(ctx, 0.02 * left, 3, 0.007, '#f0b23a');
  },
  bread: (ctx, left) => bitten(ctx, 0.065, left, () => {
    for (const [dx, dy] of [[-0.45, -0.2], [0.45, 0.2]]) {
      box(ctx, dx * 1.6 - 1, dy * 1.6 - 1, 2, 2, 0.35, '#b97a3c');
      box(ctx, dx * 1.6 - 0.8, dy * 1.6 - 0.8, 1.6, 1.6, 0.25, '#f3dfb2');
    }
  }),
  omelette: (ctx, left) => {
    blob(ctx, 0, 0, 0.1 * left, 0.075 * left, '#f6d054', 5);
    dots(ctx, 0.07 * left, 4, 0.01, '#3d9a3a');
    dots(ctx, 0.06 * left, 4, 0.01, '#d6453b', 2);
    dots(ctx, 0.06 * left, 3, 0.012, '#f3d6e6', 4);
  },
  sandwich: (ctx, left) => bitten(ctx, 0.085, left, () => {
    // A square sandwich cut corner to corner: two triangles, a little apart.
    const tri = (k, pts, fill) => shape(ctx, pts.map(([px, py]) => [px * k, py * k]), fill);
    for (const d of [-1, 1]) {
      ctx.save();
      ctx.translate(d * 0.3, d * 0.3);
      const corner = d < 0 ? [-1, -1] : [1, 1];
      const pts = [corner, [1, -1], [-1, 1]];
      tri(1, pts, '#b97a3c');
      tri(0.78, pts.map(([px, py]) => [px + corner[0] * 0.08, py + corner[1] * 0.08]), '#f3dfb2');
      ctx.strokeStyle = '#5aa64a'; // the filling shows along the cut
      ctx.lineWidth = 0.16;
      ctx.beginPath();
      ctx.moveTo(0.92, -0.92);
      ctx.lineTo(-0.92, 0.92);
      ctx.stroke();
      ctx.restore();
    }
  }),
  noodles: (ctx, left, extra) => {
    circle(ctx, 0, 0, 0.16 * (0.4 + 0.6 * left), '#f2c94c');
    ctx.strokeStyle = '#d9a52c';
    ctx.lineWidth = 0.018;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1;
      const r = 0.1 * left;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.45, a, a + 2.2);
      ctx.stroke();
    }
    if (extra === 'cheese') {
      // Grated cheese on top: pale yellow strands.
      for (let i = 0; i < 9; i++) {
        const a = i * 2.3;
        const d = 0.08 * left * Math.sqrt((i + 0.5) / 9);
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d;
        const tilt = i % 2 ? 0.008 : -0.008;
        line(ctx, [[x - 0.018, y - tilt], [x + 0.018, y + tilt]], '#fff3b0', 0.014);
      }
    }
    circle(ctx, -0.04, -0.04, 0.018 * left, '#5aa64a');
    circle(ctx, 0.05, 0.05, 0.018 * left, '#d6453b');
  },
  // Drinks stand next to the plate and are seen from the side, like the kulhad always was.
  kulhad: (ctx, left) => {
    shape(ctx, [[-0.08, -0.09], [0.08, -0.09], [0.05, 0.09], [-0.05, 0.09]], '#b5532e');
    ellipse(ctx, 0, -0.09, 0.08, 0.03, '#c98a52');
    ellipse(ctx, 0, -0.09, 0.065 * left, 0.022 * left, '#b07a4a'); // chai
  },
  glass: (ctx, left, drink) => {
    box(ctx, -0.065, -0.16, 0.13, 0.27, 0.025, 'rgba(220,235,245,0.55)');
    const h = 0.24 * left;
    box(ctx, -0.055, 0.1 - h, 0.11, h, 0.02, drink);
    box(ctx, -0.055, 0.1 - h, 0.11, 0.035, 0.015, '#f3e6d2'); // froth
    box(ctx, 0.015, -0.22, 0.016, 0.2, 0.008, '#e4572e'); // a straw
  },
};

// Where parts go on each kind of plate, by how many of that kind there are.
const BASES = {
  thali: {
    draw: (ctx) => {
      circle(ctx, 0, 0, 0.27, '#9aa2ad');
      circle(ctx, 0, 0, 0.24, '#dde1e6');
    },
    side: [[[0, -0.12]], [[-0.09, -0.12], [0.09, -0.12]], [[-0.13, -0.1], [0.02, -0.15], [0.15, -0.06]]],
    main: [[[0, 0.08]], [[-0.07, 0.09], [0.11, 0.1]], [[-0.11, 0.08], [0.04, 0.14], [0.15, 0.06]]],
  },
  plate: {
    draw: (ctx) => {
      circle(ctx, 0, 0, 0.22, '#c9d1d9');
      circle(ctx, 0, 0, 0.2, '#f7f8fa');
      circle(ctx, 0, 0, 0.15, '#eef1f4');
    },
    main: [[[0, 0]], [[-0.07, -0.02], [0.08, 0.05]], [[-0.08, -0.05], [0.08, -0.04], [0, 0.1]]],
  },
  bowl: {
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
  const list = meal.place === 'canteen' ? CANTEEN : [...MENUS, ...BREAKFAST];
  return list.find((dish) => dish.name === meal.menu) || list[0];
}

// The dish, centred on (0, 0). It empties as `eaten` goes from 0 to 1.
export function drawPlate(ctx, dish, eaten) {
  const left = 1 - 0.8 * eaten;
  const base = BASES[dish.on];
  const parts = dish.food.map((item) => (Array.isArray(item) ? item : [item]));
  const cups = parts.filter((part) => placeOf(part) === 'cup');
  const shift = cups.length ? -0.05 : 0; // make room for a drink on the right
  const put = (x, y, [name, ...options]) => inTiles(ctx, 1, x, y, () => PARTS[name](ctx, left, ...options));
  inTiles(ctx, 1, shift, 0, () => {
    base.draw(ctx);
    for (const place of ['side', 'main']) {
      const here = parts.filter((part) => placeOf(part) === place);
      here.forEach((part, i) => put(...base[place][here.length - 1][i], part));
    }
  });
  cups.forEach((part, i) => put(0.3 + i * 0.16, 0, part));
}

export function dinnerPosition(spot, from, el, still) {
  const walk = still ? 1 : ease(Math.min(1, el / WALK));
  const dx = spot.x - from.x;
  const dy = spot.seatY - from.y;
  return {
    x: from.x + dx * walk,
    y: from.y + dy * walk,
    face: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : 2,
    seated: walk >= 1,
  };
}

// The student, the table and the food. `el` is seconds since arriving,
// `total` how long dinner lasts, `still` true for reduced motion.
export function drawDinner(ctx, T, spot, el, total, student, still, meal) {
  const dish = dishFor(meal);
  const { x: sx, y: sy, face, seated } = student;
  const eating = seated ? Math.max(0, el - WALK) / (total - WALK) : 0;

  if (seated) {
    const bob = still ? 0 : Math.abs(Math.sin(el * 7)) * 0.03;
    inTiles(ctx, T, sx, sy, () => {
      ctx.scale(1.25, 1.25);
      drawStudent(ctx, 2, bob);
    });
  } else {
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
        const wag = Math.sin(el * 18) * 0.5;
        line(ctx, [[-0.34, -0.02], [-0.34 - Math.cos(1 + wag) * 0.18, -0.02 - Math.sin(1 + wag) * 0.18]], '#c8a27a', 0.06);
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
      heart(ctx, '#ff7a8c');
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
    const hand = [hx - 0.07, hy + 0.04];
    line(ctx, [[spot.x + 0.3, spot.seatY + 0.05], hand], '#3fb6a8', 0.09);
    circle(ctx, ...hand, 0.05, '#c68a5e');
    if (dish.hands) {
      if (lift > 0.1 && phase < 0.5) circle(ctx, hx - 0.04, hy + 0.01, 0.03, '#e3a548');
      return;
    }
    line(ctx, [hand, [hx, hy]], '#8f97a3', 0.03);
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
  const tail = Math.max(x, Math.min(x0, x + w - size * 1.4)); // points at the speaker
  shape(ctx, [[tail + size * 0.5, y - 1], [tail + size * 0.1, y + size * 0.55], [tail + size * 1.1, y - 1]], '#fff');
  write(ctx, text, x + size * 0.55, y - h / 2, 'rgba(0,0,0,0.87)', 'left');
}

// The words over the scene: the menu in a speech bubble, the points
// floating up, and a "yum!" now and then. Drawn after the night lighting so
// they stay crisp.
export function drawDinnerText(ctx, T, spot, el, meal, still, edge) {
  if (el < WALK) return;
  const size = Math.max(12, Math.min(22, T * 0.24));
  const k = el - WALK;
  ctx.save();

  const appear = still ? 1 : Math.min(1, k / 0.25);
  ctx.globalAlpha = appear;
  bubble(ctx, (spot.x + 0.22) * T, (spot.seatY - 0.22) * T - (1 - appear) * 6, cap(t({ ...meal, id: `eat.${meal.place}` })), size, edge);

  const rise = still ? 0.3 : Math.min(1, k / 2.4);
  ctx.globalAlpha = 1 - rise * 0.6;
  const outline = [size * 0.28, 'rgba(14,12,34,0.8)'];
  const points = (meal.bonus < 0 ? '' : '+') + meal.bonus; // the canteen's bill
  writeOutlined(ctx, points, (spot.x - 0.95) * T, (spot.tableY - rise * 0.45) * T, '#ffd36b', 'right', size * 1.1, ...outline);

  const phase = (k / BITE) % 1;
  if (!still && phase > 0.45 && phase < 0.9 && Math.floor(k / BITE) % 2 === 1) {
    ctx.globalAlpha = 1 - (phase - 0.45) / 0.45;
    writeOutlined(ctx, t({ id: 'yum' }), (spot.x + 0.92) * T, (spot.tableY + 0.1 - (phase - 0.45) * 0.4) * T, '#fff', 'left', size, ...outline);
  }
  ctx.restore();
}
