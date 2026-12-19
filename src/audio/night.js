
function noise(ctx) {
  const n = ctx.sampleRate;
  const buf = ctx.createBuffer(1, n, n);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.sin(i * i);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  return src;
}

function osc(ctx, type, freq) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  return o;
}

// One source through a list of [type, frequency] filters.
function through(ctx, src, filters) {
  const out = filters.reduce((prev, [type, freq]) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    prev.connect(f);
    return f;
  }, src);
  return { sources: [src], out };
}

// Each one returns { sources: [things to start], out: node }
const SOUNDS = {
  // Rain: a soft hiss with the low rumble removed.
  rain: (ctx) => through(ctx, noise(ctx), [['highpass', 1500], ['lowpass', 7000]]),
  // Power cut: the bhawan generator, a low 50 Hz hum.
  powercut: (ctx) => through(ctx, osc(ctx, 'sawtooth', 50), [['lowpass', 350]]),
  // Fog: low, muffled wind.
  fog: (ctx) => through(ctx, noise(ctx), [['lowpass', 300]]),
  // Thomso: a steady low rumble.
  thomso: (ctx) => through(ctx, osc(ctx, 'sine', 70), [['lowpass', 200]]),
};

// getAudio() returns { ctx, out } once the visitor has interacted, else null.
export function createNightSound(getAudio) {
  let wanted = null;   // the night event the game says is on
  let active = false;  // true while the game is running, visible and not muted
  let current = null;  // the sound playing right now

  function stop() {
    if (!current) return;
    const { ctx, fader, sources } = current;
    current = null;
    const now = ctx.currentTime;
    fader.gain.setTargetAtTime(0, now, 0.08);
    for (const s of sources) s.stop(now + 0.6);
  }

  function start() {
    if (current || !wanted) return;
    const audio = getAudio();
    if (!audio) return;
    const { ctx, out } = audio;
    const made = SOUNDS[wanted](ctx);
    const fader = ctx.createGain();
    fader.gain.value = 0;
    made.out.connect(fader);
    fader.connect(out);
    for (const s of made.sources) s.start();
    fader.gain.setTargetAtTime(0.15, ctx.currentTime, 0.08);
    current = { ctx, fader, sources: made.sources };
  }

  return {
    // Call on a new day. Unknown or empty means a night with no event.
    setEvent(id) {
      id = SOUNDS[id] ? id : null;
      if (id === wanted) return;
      wanted = id;
      stop();
      if (active) start();
    },
    // Safe to call as often as you like.
    setActive(on) {
      active = !!on;
      if (!active) stop();
      else start();
    },
    get playing() {
      return !!current;
    },
  };
}