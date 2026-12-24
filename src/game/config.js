import { ROUTE } from '../data/route.js';

export const COLS = 15;
export const ROWS = ROUTE.length; // row 0 is the mess, the last row is the start
export const START = { col: Math.floor(COLS / 2), row: ROWS - 1 };

export const LIVES = 3;
export const HOP_TIME = 0.11; // seconds for one step
export const HOLD_STEP = 0.2; // seconds between steps while a key is held, the same on every computer
export const SAFE_TIME = 1.2; // seconds of safety after being sent back to the start
export const WIN_PAUSE = 3.4; // seconds of dinner before the next day
export const COUNTDOWN = 3; // seconds counted down on the board before a paused run carries on
export const HURT_TIME = 0.8; // seconds lying flat after a hit, before going back
export const RUSH_GAP = 0.45; // forward steps this close together keep a rush going
export const BUMP_GAP = 2; // the program waits this many seconds before showing another bump toast

// The lawn guard walks one grass row on some dinner runs. His torch lights the
// `cone` tiles in front of him. `odds` is how likely he is on a day.
export const GUARD = { from: 3, odds: 0.4, speed: 1.25, pause: 0.3, cone: 2 }; // tiles per second, seconds at each turn

// Snacks lying on the grass. `odds` is how likely a grass lane is to have one.
export const SNACKS = {
  odds: 0.45,
  samosa: { points: 50 },
  chai: { seconds: 4 }, // keeps the mess open a little longer
  coffee: { seconds: 5 }, // keeps a rush alive through a pause
  coffeeOdds: 0.08,
  life: { points: 100 }, // a spare life, or points when you have all three
};

// The mess shuts this many seconds after the first step of the day, and the
// board counts it down: "Mess closes in 12s". `early` seconds for the first
// `earlyDays` days, then `later`.
export const CLOSES_IN = { early: 15, earlyDays: 2, later: 10 };
export const SOON = 5; // seconds left when the countdown turns red and is read out

// After the dinner of every third day comes a breakfast run, before the next
// day starts. It has the same clock, scoring and lives as that day's dinner.
export const MORNING_EVERY = 3;

// A thunderstorm, in seconds: the least and most time between two flashes, how
// long after a flash the thunder comes, and when every trace of it is gone.
export const STORM = { gap: [3, 5], thunder: 0.7, fade: 2.4 };

// Points for dinner. In the mess: `mess`, plus `perSecond` for every second
// to spare.
export const DINNER = { mess: 100, perSecond: 5 };

// Too late for the mess, dinner at the canteen costs points: `bill`, plus
// `perSecond` for every second since the mess shut. The canteen shuts
// `opensFor` seconds after the mess. Miss that too and a life is gone.
export const CANTEEN = { bill: 40, perSecond: 4, opensFor: 20 };

// How hard a day is. Day 1 is gentle; it gets faster and busier from there.
export function dayDifficulty(day) {
  const d = day - 1;
  return {
    speed: Math.min(2, 1.05 ** d), // multiplies every hazard's speed: 5% more each day
    gap: Math.max(1.6, 3.2 - 0.15 * d), // smallest empty stretch in a lane, in tiles
    closesIn: day <= CLOSES_IN.earlyDays ? CLOSES_IN.early : CLOSES_IN.later, // seconds
  };
}
