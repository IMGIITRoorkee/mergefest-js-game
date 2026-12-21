// Procedural Web Audio synthesizer. The sound recipes and AudioContext
// are only needed after a visitor interacts.
const MASTER_GAIN = 0.18;

export function createSynth() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let sounds, loading, pending;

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
    return loading ??= import('./sounds.js').then(({ makeSounds }) => {
      sounds = makeSounds(ctx, () => master, noiseBuf);
      if (pending) play(...pending);
      pending = null;
    }, () => {
      loading = pending = null;
    });
  }

  function silence() {
    pending = null;
    master?.disconnect();
    master = null;
  }

  function suspend() {
    silence();
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }

  function play(cue, dir) {
    if (!ctx || ctx.state !== 'running') return;
    if (!sounds) {
      if (loading) pending = [cue, dir];
      return;
    }
    if (!master) {
      master = ctx.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(ctx.destination);
    }
    sounds(cue, dir, master);
  }

  return { unlock, suspend, silence, play };
}
