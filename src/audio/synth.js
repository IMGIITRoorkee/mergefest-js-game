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

  // For when the game leaves the page: browsers only allow a few open contexts.
  function close() {
    silence();
    ctx?.close().catch(() => {});
    ctx = null;
    noiseBuf = null;
  }

  // Plays `source` from time `t`: quickly up to `vol`, then fading for `dur`.
  function fade(source, from, t, dur, vol, attack, output) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(attack, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    from.connect(g).connect(output);
    source.start(t);
    source.stop(t + dur + 0.01);
  }

  function tone(type, f0, f1, dur, vol, delay = 0, output = master) {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    fade(osc, osc, t, dur, vol, 0.01, output);
  }

  function noise(filterType, freq, q, dur, vol, delay = 0) {
    if (!noiseBuf) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(freq, t);
    filt.Q.value = q;
    fade(src, src.connect(filt), t, dur, vol, 0.008, master);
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
    ball() {
      // Two airy whistle bursts; the announcer supplies the words.
      tone('sine', 950, 1450, 0.26, 0.36);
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
      noise('bandpass', 1800, 1.8, 0.045, 0.45);
      noise('bandpass', 2300, 2.2, 0.045, 0.4, 0.045);
      noise('bandpass', 1600, 1.6, 0.05, 0.32, 0.09);
    },
    chai() {
      tone('sine', 523, 523, 0.1, 0.3);
      tone('sine', 659, 659, 0.14, 0.32, 0.07);
    },
    life() {
      tone('sine', 523, 523, 0.09, 0.28);
      tone('sine', 659, 659, 0.09, 0.28, 0.07);
      tone('sine', 784, 784, 0.16, 0.32, 0.14);
    },
    rush() {
      tone('triangle', 440, 880, 0.12, 0.28);
    },
    messBell() {
      // Warm celebratory mess bell chime.
      tone('sine', 880, 880, 0.42, 0.38);
      tone('sine', 1320, 1320, 0.35, 0.22);
      tone('sine', 1760, 1760, 0.28, 0.14, 0.02);
    },
    canteenSizzle() {
      // Sad pan sizzle + descending sigh when arriving after the mess shuts.
      noise('highpass', 2400, 0.8, 0.42, 0.32);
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
      tone('triangle', 330, 310, 0.14, 0.32);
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

  return { unlock, suspend, silence, play, close };
}
