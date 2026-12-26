export const REPLAY_VERSION = 2;

export function createRecorder(seed = 1, cal = null) {
  let tick = 0;
  let events = [];
  let holding = false;
  const op = (dc, dr) => (dc ? (dc > 0 ? 1 : 3) : (dr < 0 ? 0 : 2));

  return {
    reset(nextSeed, nextCal = null) {
      seed = nextSeed >>> 0;
      cal = nextCal;
      tick = 0;
      events = [];
      holding = false;
    },
    step(state) {
      if (!state.paused && !state.countdown) tick += 1;
    },
    move(dc, dr, state) {
      if (!state?.paused && !state?.countdown) events.push([tick, op(dc, dr)]);
    },
    hold(dc, dr, state) {
      if (dc == null) {
        if (holding) {
          holding = false;
          events.push([tick, 8]);
        }
      } else if (!state?.paused && !state?.countdown) {
        holding = true;
        events.push([tick, 4 + op(dc, dr)]);
      }
    },
    data: () => ({ version: REPLAY_VERSION, seed, cal, events }),
  };
}
