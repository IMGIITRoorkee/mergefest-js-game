export const REPLAY_VERSION = 2;

export function createRecorder(seed = 1, cal = null) {
  let tick = 0;
  let events = [];
  let holding = false;
  let queued = -1;
  const op = (dc, dr) => (dc ? (dc > 0 ? 1 : 3) : (dr < 0 ? 0 : 2));

  return {
    step(state) {
      if (!state.paused && !state.countdown) tick += 1;
    },
    sync(state) {
      if (!state.queued) queued = -1;
    },
    move(dc, dr, state) {
      if (!state?.paused && !state?.countdown) {
        if (state?.queued && queued >= 0) events.splice(queued, 1);
        queued = state?.queued ? events.length : -1;
        events.push([tick, op(dc, dr)]);
      }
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
    pause() {
      if (queued >= 0) {
        events.splice(queued, 1);
        queued = -1;
      }
      events.push([tick, 9]);
    },
    data: () => ({ version: REPLAY_VERSION, seed, cal, events }),
  };
}
