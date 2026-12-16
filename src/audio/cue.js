// Pure sound-cue selection and rate limiting, kept separate from Web Audio so
// it can be tested in Node without a browser.

export const COOLDOWNS = {
  hop: 70,
  bark: 350,
  horn: 300,
  bell: 300,
  monkey: 350,
  hit: 250,
  tick: 750,
  crunch: 150,
  chai: 150,
  life: 150,
  rush: 250,
  closed: 500,
  messBell: 500,
  canteenSizzle: 500,
  over: 500,
};

const HIT_CUE = {
  rickshaw: 'horn',
  buggy: 'horn',
  scooter: 'horn',
  cycle: 'bell',
  dog: 'bark',
  monkey: 'monkey',
};

export function createCuePicker({ now = () => Date.now(), muted = false } = {}) {
  const lastAt = new Map();
  let isMuted = muted;

  function pick(type, data, state, hidden = false) {
    if (isMuted || hidden || !state || state.paused || state.mode === 'ready') return null;

    let cue = null;
    if (type === 'hop') cue = 'hop';
    else if (type === 'wake') cue = 'bark';
    else if (type === 'tick') cue = 'tick';
    else if (type === 'rush') cue = 'rush';
    else if (type === 'closed') cue = 'closed';
    else if (type === 'over') cue = 'over';
    else if (type === 'snack') cue = data.kind === 'samosa' ? 'crunch' : data.kind === 'chai' ? 'chai' : 'life';
    else if (type === 'arrive') cue = data && data.place === 'canteen' ? 'canteenSizzle' : 'messBell';
    else if (type === 'hit') cue = HIT_CUE[data] || 'hit';

    if (!cue) return null;
    const t = now();
    const minGap = COOLDOWNS[cue] || 0;
    const prev = lastAt.get(cue);
    if (prev !== undefined && t - prev < minGap) return null;
    lastAt.set(cue, t);
    return cue;
  }

  return {
    pick,
    isMuted: () => isMuted,
    setMuted(next) {
      isMuted = Boolean(next);
    },
  };
}
