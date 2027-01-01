import { COLS } from '../../src/game/config.js';
import { createGame } from '../../src/game/game.js';
import { createRng } from '../../src/engine/rng.js';
import { createRenderer, loadScenes } from '../../src/render.js';
import { lampsAt } from '../../src/sprites/nights.js';
import { calendarEvent, calendarWords } from '../../src/calendar.js';
import en from '../../src/i18n/en.js';

const STEP = 1 / 60;
const fontRoot = '/node_modules/@fontsource/lato/files';
const canvas = document.querySelector('canvas');

async function loadFonts() {
  for (const weight of [400, 700, 900]) {
    const font = new FontFace('Lato', `url(${fontRoot}/lato-latin-${weight}-normal.woff2)`, { weight: String(weight) });
    document.fonts.add(await font.load());
  }
  await document.fonts.ready;
}

function positionPlayer(player, row, col) {
  Object.assign(player, { row, col, fromRow: row, fromCol: col, hop: 1 });
}

function visibleItems(level, card, transform, width, height, tile) {
  const { e: offsetX, f: offsetY } = transform;
  const inside = (x, row, length) => {
    const left = x * tile + offsetX;
    const top = row * tile + offsetY;
    return left >= 0 && left + length * tile <= width && top >= 0 && top + tile <= height;
  };
  const landmarks = new Set();
  const kinds = new Set();
  const directions = new Set();
  // Puddles and lamp posts in full view, and the dropped ID card.
  let puddles = 0;
  let lamps = 0;
  for (const [row, lane] of level.lanes.entries()) {
    puddles += (lane.puddles ?? []).filter((c) => inside(c, row, 1)).length;
    lamps += lampsAt(lane).filter((x) => inside(x, row, 0)).length;
    for (const block of lane.blocks ?? []) {
      if (inside(block.col, row, block.w)) landmarks.add(block.id);
    }
    for (const vehicle of lane.ents ?? []) {
      if (inside(vehicle.x, row, vehicle.len)) {
        kinds.add(vehicle.kind ?? lane.kind);
        if (lane.type === 'road') directions.add(lane.dir);
      }
    }
  }
  return {
    landmarks: [...landmarks], kinds: [...kinds], directions: [...directions], puddles, lamps,
    card: Boolean(card && inside(card.col, card.row, 1)),
  };
}

window.drawScene = async ({ seed, day, date, row, col = 7, width, height, moment, ticks, morning }) => {
  await loadFonts();
  await loadScenes();
  canvas.width = width;
  canvas.height = height;
  const calendar = calendarEvent(date);
  if (calendar) Object.assign(en, calendarWords);
  const game = createGame({ seed, day, calendar });
  const { state } = game;
  if (moment !== 'cricket') for (const lane of state.level.lanes) {
    delete lane.match;
    delete lane.fielders;
    if (lane.kind === 'ball') delete lane.kind;
  }
  if (morning) {
    // Finish dinner, so the breakfast run comes next.
    Object.assign(state, { mode: 'won', wait: 0 });
    game.step(STEP);
    state.banner = null;
  }
  const renderer = createRenderer(canvas, () => calendar);
  renderer.resize({ width, height, dpr: 1 });

  // Advance the real simulation and the camera once per frame on a fixed clock.
  const originalNow = Object.getOwnPropertyDescriptor(performance, 'now');
  const originalRandom = Math.random;
  const rng = createRng(seed ^ 0xf00d);
  const context = canvas.getContext('2d');
  const setTransform = context.setTransform;
  const scale = context.scale;
  let now = 0;
  let transforms = [];
  let tile;
  Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
  Math.random = () => rng.next();
  // Capture the transform set by the real renderer for the coverage assertions.
  context.setTransform = function (...args) {
    setTransform.apply(this, args);
    transforms.push(this.getTransform());
  };
  context.scale = function (x, y) {
    // The renderer enters tile coordinates when it draws its first sprite.
    tile ??= y;
    scale.call(this, x, y);
  };

  function frame(steps = 1) {
    for (let i = 0; i < steps; i++) {
      now += STEP * 1000;
      game.step(STEP);
      transforms = [];
      renderer.draw(state);
    }
  }

  try {
    if (moment === 'knock-down') {
      game.move(0, -1);
      frame(9);
      game.move(0, -1);
      frame(2);
    } else {
      positionPlayer(state.player, row, col);
      if (moment === 'cricket') {
        game.start();
        state.safe = 100;
      } else if (moment === 'closed') {
        game.start();
        frame(Math.ceil(state.level.closesAt / STEP) + 1);
      } else if (moment === 'dinner') {
        game.move(0, -1);
        // A real run can't reach the mess on its first step. Hide the first
        // run's day banner so the plate and bonus stay in view.
        state.banner = null;
      } else if (moment === 'phone') {
        frame();
        game.move(-1, 0);
      } else if (moment === 'card') {
        // Step onto the path as a monkey comes by: it takes the ID card.
        game.move(0, -1);
      }
    }
    frame(ticks);
    return {
      ...visibleItems(state.level, state.card, transforms[1], width, height, tile),
      closed: state.level.closed,
      night: state.level.night,
      morning: Boolean(state.level.morning),
      meal: state.meal?.place ?? null,
      knocked: state.hurtAt !== null && state.hurt > 0,
      columns: width / tile,
      totalColumns: COLS,
    };
  } finally {
    context.setTransform = setTransform;
    context.scale = scale;
    Math.random = originalRandom;
    if (originalNow) Object.defineProperty(performance, 'now', originalNow);
    else delete performance.now;
  }
};
