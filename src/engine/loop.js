// Fixed-timestep loop. The game updates 60 times a second whatever the
// screen's refresh rate, and draws once per animation frame.
export function startLoop({ step, draw, hz = 60 }) {
  const dt = 1 / hz;
  let last = null;
  let acc = 0;
  let raf = null;

  function start() {
    if (raf !== null) return;
    last = null;
    acc = 0;
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf === null) return;
    cancelAnimationFrame(raf);
    raf = null;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    // After a hidden tab or a long frame, catch up at most 0.1 s.
    const elapsed = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += elapsed;
    while (raf !== null && acc >= dt) {
      step(dt);
      acc -= dt;
    }
    // Blend the last two steps. A stopped loop draws its final state in full.
    draw(raf === null ? 1 : acc / dt, elapsed);
  }

  start();
  return { start, stop };
}
