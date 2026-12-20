// Procedural Web Audio synthesizer. No sound files, no network requests, and
// no AudioContext created until the visitor interacts.
const MASTER_GAIN = 0.18;

export function createSynth() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  let ctx = null;
  let master = null;
  let noiseBuf = null;

  function ensureContext() {
    if (!Ctx) return null;
    if (!ctx) ctx = new Ctx();
    return ctx;
  }

  // Must be called from a keydown / pointerdown / touchstart handler.
  // Plays a 1-sample silent buffer so iOS Safari unlocks WebKit audio.
  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    if (!noiseBuf) {
      const len = Math.floor(c.sampleRate * 0.6);
      noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    try {
      const s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, c.sampleRate);
      s.connect(c.destination);
      s.start(0);
    } catch {
      // Ignore if context is not ready yet.
    }
  }

  function silence() {
    master?.disconnect();
    master = null;
  }

  function suspend() {
    silence();
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }

  function tone(type, f0, f1, dur, vol = 0.5, delay = 0, output = master) {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.01, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(output);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  function noise(filterType, freq, q, dur, vol = 0.4, delay = 0) {
    if (!noiseBuf) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(freq, t);
    filt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.008, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(master);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  const SOUNDS = {
    hop() {
      tone('triangle', 220, 110, 0.055, 0.25);
      noise('bandpass', 900, 1.5, 0.04, 0.16);
    },
    horn(output) {
      // Two-tone campus e-rickshaw horn.
      tone('sawtooth', 392, 385, 0.16, 0.22, 0, output);
      tone('sawtooth', 494, 488, 0.16, 0.2, 0, output);
    },
    bell(output) {
      // Crisp cycle bell: two bright partials.
      tone('sine', 1560, 1550, 0.22, 0.35, 0, output);
      tone('sine', 2340, 2320, 0.14, 0.18, 0, output);
      tone('sine', 1560, 1550, 0.18, 0.28, 0.09, output);
    },
    bark() {
      // Short dog bark: pitch-dropping sawtooth + rasp.
      tone('sawtooth', 360, 145, 0.09, 0.32);
      noise('bandpass', 750, 2, 0.07, 0.2);
      tone('sawtooth', 390, 160, 0.08, 0.24, 0.11);
    },
    monkey() {
      // Quick monkey chatter: rising and falling chirps.
      tone('triangle', 850, 1550, 0.06, 0.3);
      tone('triangle', 1450, 900, 0.06, 0.28, 0.07);
      tone('triangle', 950, 1650, 0.07, 0.26, 0.14);
    },
    hit() {
      tone('sine', 170, 52, 0.16, 0.5);
      noise('lowpass', 600, 1, 0.12, 0.35);
    },
    crunch() {
      // Crispy samosa crunch: three short filtered noise bursts.
      noise('bandpass', 1800, 1.8, 0.045, 0.45, 0);
      noise('bandpass', 2300, 2.2, 0.045, 0.4, 0.045);
      noise('bandpass', 1600, 1.6, 0.05, 0.32, 0.09);
    },
    chai() {
      tone('sine', 523, 523, 0.1, 0.3, 0);
      tone('sine', 659, 659, 0.14, 0.32, 0.07);
    },
    life() {
      tone('sine', 523, 523, 0.09, 0.28, 0);
      tone('sine', 659, 659, 0.09, 0.28, 0.07);
      tone('sine', 784, 784, 0.16, 0.32, 0.14);
    },
    rush() {
      tone('triangle', 440, 880, 0.12, 0.28);
    },
    messBell() {
      // Warm celebratory mess bell chime.
      tone('sine', 880, 880, 0.42, 0.38, 0);
      tone('sine', 1320, 1320, 0.35, 0.22, 0);
      tone('sine', 1760, 1760, 0.28, 0.14, 0.02);
    },
    canteenSizzle() {
      // Sad pan sizzle + descending sigh when arriving after the mess shuts.
      noise('highpass', 2400, 0.8, 0.42, 0.32, 0);
      tone('triangle', 330, 190, 0.28, 0.22, 0.04);
    },
    thunder() {
      // A crack far away, then a rumble that rolls off.
      noise('lowpass', 420, 0.7, 0.6, 0.8);
      noise('lowpass', 240, 0.7, 0.6, 0.9, 0.3);
      noise('lowpass', 150, 0.7, 0.6, 0.9, 0.7);
      tone('sine', 75, 38, 1.3, 0.5);
    },
    tick() {
      noise('highpass', 2600, 2.5, 0.02, 0.24);
      tone('square', 980, 720, 0.018, 0.12);
    },
    closed() {
      tone('triangle', 210, 95, 0.24, 0.32);
      noise('lowpass', 700, 1.2, 0.18, 0.2);
    },
    over() {
      tone('triangle', 330, 310, 0.14, 0.32, 0);
      tone('triangle', 262, 245, 0.14, 0.32, 0.14);
      tone('triangle', 196, 170, 0.28, 0.36, 0.28);
    },
  };

  function play(cue, dir) {
    if (!ctx || ctx.state !== 'running') return;
    if (!master) {
      master = ctx.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(ctx.destination);
    }
    let output = master;
    if (dir && ctx.createStereoPanner) {
      output = ctx.createStereoPanner();
      output.pan.value = -dir * 0.8;
      output.connect(master);
    }
    SOUNDS[cue]?.(output);
  }

  // Lets other audio files (night.js) share this context and volume.
  function audio() {
    return ctx ? { ctx, out: master, noise: noiseBuf } : null;
  }

  return { unlock, suspend, silence, play, audio };
}
