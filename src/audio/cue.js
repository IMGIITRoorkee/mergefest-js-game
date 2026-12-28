// Pure sound-cue selection and rate limiting, kept separate from Web Audio so
// it can be tested in Node without a browser.

export const COOLDOWNS = {
  hop: 70,
  bark: 350,
  traffic: 600,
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

// Events that sound like their name.
const SAME_NAME = ['hop', 'tick', 'rush', 'thunder', 'closed', 'over'];

const HIT_CUE = {
  dog: 'bark',
  monkey: 'monkey',
};

export function createCuePicker({ now = () => Date.now(), muted = false } = {}) {
  const lastAt = new Map();
  let isMuted = muted;

  function pick(type, data, state, hidden = false) {
    if (isMuted || hidden || !state || state.paused || state.mode === 'ready') return null;

    let cue = null;
    if (SAME_NAME.includes(type)) cue = type;
    else if (type === 'traffic' && state.mode === 'play') cue = data.kind === 'cycle' ? 'bell' : 'horn';
    else if (type === 'ball' && state.mode === 'play') cue = 'ball';
    else if (type === 'wake') cue = 'bark';
    else if (type === 'hungry') cue = 'closed';
    else if (type === 'snack') cue = data.kind === 'samosa' ? 'crunch' : data.kind === 'chai' ? 'chai' : 'life';
    else if (type === 'card' && !data) cue = 'life';
    else if (type === 'arrive') cue = data && data.place === 'canteen' ? 'canteenSizzle' : 'messBell';
    else if (type === 'hit') cue = HIT_CUE[data] || 'hit';

    if (!cue) return null;
    const t = now();
    const key = type === 'traffic' ? type : cue;
    const minGap = COOLDOWNS[key] || 0;
    const prev = lastAt.get(key);
    if (prev !== undefined && t - prev < minGap) return null;
    lastAt.set(key, t);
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
