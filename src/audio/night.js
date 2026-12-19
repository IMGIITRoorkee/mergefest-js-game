// Quiet background sound for each night event, made in code with Web Audio.
// It has its own tiny random generator, so the game's seeded random numbers
// are never touched.

const FADE = 0.4;    // seconds to fade a night in or out
const LEVEL = 0.15;  // loudness of the night sound; tune by ear

function noise(ctx) {
  let s = 12345;
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    d[i] = (s / 4294967296) * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  return src;
}

function filter(ctx, type, freq) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  return f;
}

function gain(ctx, value) {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

// Each one returns { sources: [things to start], out: node, tick?: function }
const SOUNDS = {
  // Rain: a soft hiss with the low rumble removed.
  rain(ctx) {
    const src = noise(ctx);
    const hp = filter(ctx, 'highpass', 1500);
    const lp = filter(ctx, 'lowpass', 7000);
    src.connect(hp);
    hp.connect(lp);
    return { sources: [src], out: lp };
  },

  // Power cut: the bhawan generator, a low 50 Hz hum with two overtones.
  powercut(ctx) {
    const lp = filter(ctx, 'lowpass', 350);
    const sources = [[50, 0.6], [100, 0.3], [150, 0.15]].map(([freq, level]) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      const g = gain(ctx, level);
      o.connect(g);
      g.connect(lp);
      return o;
    });
    return { sources, out: lp };
  },

  // Fog: low wind that slowly gets louder and softer.
  fog(ctx) {
    const src = noise(ctx);
    const lp = filter(ctx, 'lowpass', 300);
    const breath = gain(ctx, 0.6);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.1;
    const depth = gain(ctx, 0.3);
    lfo.connect(depth);
    depth.connect(breath.gain);
    src.connect(lp);
    lp.connect(breath);
    return { sources: [src, lfo], out: breath };
  },

  // Thomso: a fixed little tune of soft notes, scheduled a bit ahead.
  thomso(ctx) {
    const out = gain(ctx, 0.5);
    const notes = [392, 440, 523.25, 440, 587.33, 523.25, 440, 392];
    let i = 0;
    let next = ctx.currentTime + 0.1;
    function tick() {
      while (next < ctx.currentTime + 0.5) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = notes[i++ % notes.length];
        g.gain.setValueAtTime(0.0001, next);
        g.gain.linearRampToValueAtTime(0.6, next + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, next + 1.2);
        o.connect(g);
        g.connect(out);
        o.start(next);
        o.stop(next + 1.3);
        next += 0.9;
      }
    }
    return { sources: [], out, tick };
  },
};

// getAudio() returns { ctx, out } once the visitor has interacted, else null.
export function createNightSound(getAudio, timers = {}) {
  const setTimer = timers.setInterval || setInterval;
  const clearTimer = timers.clearInterval || clearInterval;
  let wanted = null;   // the night event the game says is on
  let active = false;  // true while the game is running, visible and not muted
  let current = null;  // the sound playing right now

  function stop() {
    if (!current) return;
    const { ctx, fader, sources, timer } = current;
    current = null;
    if (timer) clearTimer(timer);
    const now = ctx.currentTime;
    fader.gain.setTargetAtTime(0, now, FADE / 5);
    for (const s of sources) s.stop(now + FADE + 0.2);
  }

  function start() {
    if (current || !wanted) return;
    const audio = getAudio();
    if (!audio) return;
    const { ctx, out } = audio;
    const made = SOUNDS[wanted](ctx);
    const fader = gain(ctx, 0);
    made.out.connect(fader);
    fader.connect(out);
    for (const s of made.sources) s.start();
    fader.gain.setTargetAtTime(LEVEL, ctx.currentTime, FADE / 5);
    let timer = null;
    if (made.tick) {
      made.tick();
      timer = setTimer(made.tick, 200);
    }
    current = { ctx, fader, sources: made.sources, timer };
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
      active = Boolean(on);
      if (!active) stop();
      else start();
    },
    get playing() {
      return Boolean(current);
    },
  };
}