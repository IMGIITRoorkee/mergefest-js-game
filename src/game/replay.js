import { REPLAY_VERSION, createRecorder } from './recorder.js';

export { REPLAY_VERSION, createRecorder };

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const CALS = [null, 'diwali', 'endsem', 'winter'];
const bad = { error: 'replayBad' };

export function createPlayer(replay, game) {
  let tick = 0;
  let i = 0;
  const { events } = replay;

  return {
    step() {
      const { state } = game;
      if (state.paused || state.countdown) return;
      while (i < events.length && events[i][0] === tick) {
        const op = events[i++][1];
        if (op < 4) game.move(...DIRS[op]);
        else if (op === 9) game.hold(false);
        else game.hold(...(op < 8 ? DIRS[op - 4] : [null]));
      }
      tick += 1;
    },
  };
}

export function encodeReplay({ version = REPLAY_VERSION, seed, cal = null, events }) {
  let bin = '';
  let prev = 0;
  const put = (v) => {
    do {
      let b = v & 127;
      v >>>= 7;
      if (v) b |= 128;
      bin += String.fromCharCode(b);
    } while (v);
  };
  put(version);
  put(seed >>> 0);
  put(Math.max(0, CALS.indexOf(cal)));
  for (const [tick, op] of events) {
    put((tick - prev) * 16 + op);
    prev = tick;
  }
  return btoa(bin);
}

export function decodeReplay(code) {
  let bin;
  try {
    bin = atob(code);
  } catch {
    return bad;
  }
  const nums = [];
  for (let i = 0; i < bin.length; ) {
    let v = 0;
    let shift = 1;
    let b;
    do {
      if (i >= bin.length) return bad;
      b = bin.charCodeAt(i++);
      v += (b & 127) * shift;
      shift *= 128;
    } while (b & 128);
    nums.push(v);
  }
  if (nums.length < 4) return bad;
  const version = nums[0];
  if (version !== REPLAY_VERSION) return { error: 'replayOld', version };
  const cal = CALS[nums[2]];
  if (cal === undefined) return bad;
  const events = [];
  let tick = 0;
  for (let j = 3; j < nums.length; j++) {
    const v = nums[j];
    const op = v & 15;
    if (op > 9) return bad;
    tick += v >>> 4;
    events.push([tick, op]);
  }
  return { version, seed: nums[1], cal, events };
}
