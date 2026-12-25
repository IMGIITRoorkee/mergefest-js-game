// Everything that moves on the board.
//   lanes: the lane types it appears on
//   len:   length in tiles
//   speed: tiles per second on day 1
//   from:  the first day it shows up
//   pack:  most that travel together
//   naps:  stops and starts at random
//   joins: never gets a lane of its own; now and then it takes a place in a
//          lane of this kind instead
//   odds:  how often it does that
//   most:  the most of it in one lane
// The crowd is never picked for a lane: it only comes on Thomso night. One
// "thing" in its lane is a whole group of students.
export const KINDS = {
  ball: { lanes: [], len: 0.4, speed: 12 },
  cycle: { lanes: ['road'], len: 1, speed: 2.3, from: 1 },
  rickshaw: {
    lanes: ['road'], len: 1.45, speed: 1.5, from: 1,
    traffic: { from: 2, brake: 0.35, stop: 1, accelerate: 0.5, followDelay: 0.15 },
  },
  scooter: {
    lanes: ['road'], len: 1.3, speed: 3.2, from: 2,
    traffic: { from: 4, accelerate: 0.2, hold: 0.3, recover: 0.25, extra: 0.3 },
  },
  delivery: { lanes: ['road'], len: 1.5, speed: 4.5, from: 3 },
  buggy: { lanes: ['road'], len: 2.6, speed: 1.5, from: 1, joins: 'rickshaw', odds: 0.12, most: 1 },
  dog: { lanes: ['track', 'lawn'], len: 1, speed: 3.2, from: 1, pack: 3, naps: true },
  monkey: { lanes: ['path'], len: 0.8, speed: 2.6, from: 1 },
  jogger: { lanes: ['ground'], len: 0.7, speed: 1.9, from: 1, pack: 2 },
  crowd: { lanes: [], len: 1.6, speed: 0.95, from: 3, most: 4 },
  studyGroup: { lanes: ['path'], len: 0.59, speed: 1.4, from: 2, pack: 2 },
};

export const CUE_TIME = 0.5; // how long a cue shows before the vehicle changes speed
// The ones with a brake stop for a pickup, the others put on a burst of speed.
export const TRAFFIC = { interval: [2, 5], from: 2, headway: 1, safeColumns: 3 };
