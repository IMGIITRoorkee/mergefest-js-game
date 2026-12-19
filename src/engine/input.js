// Keyboard, gamepad, swipe, tap and on-screen buttons, all turned into one-step moves,
// and a held input into "keep walking this way". How often to step is the
// game's call, not this file's: key repeat is never counted.
const KEYS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

const SWIPE_MIN = 18; // px; anything shorter is a tap
const HOLD_MS = 300; // a finger or mouse button kept down this long, without moving, walks forward
const STICK_DEAD_ZONE = 0.35;

function axisMove(x, y, min) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  return Math.max(ax, ay) < min ? null : ax > ay ? [Math.sign(x), 0] : [0, Math.sign(y)];
}

function isTyping(el) {
  return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

// Group listeners by lifetime so hiding the board or removing the element
// releases the entire group, including any still-held input handlers.
export function listeners() {
  const cleanups = [];
  return {
    on(target, type, handler, options) {
      target.addEventListener(type, handler, options);
      cleanups.push(() => target.removeEventListener(type, handler, options));
    },
    off() {
      for (const remove of cleanups) remove();
    },
  };
}

export function bindBoard({ surface, onMove, onHold = () => {}, onPause, onController }) {
  // The direction keys that are down, oldest first. Keys are kept by their
  // code, so ArrowUp and W together are two keys that mean the same way.
  const down = [];
  let walking = ''; // the way the newest key points, as "dc,dr"; '' if none

  // Tells the game which way is held, only when that changes. The newest key
  // wins, and when it is let go the one before it takes over again.
  function report() {
    const move = KEYS[down[down.length - 1]];
    const now = String(move || '');
    if (now === walking) return;
    walking = now;
    if (move) onHold(move[0], move[1]);
    else onHold(null);
  }

  function releaseAll() {
    down.length = 0;
    report();
  }

  // Poll only after a pad is connected, and only while this visible board is
  // bound. Directions enter the same move/hold callbacks as keyboard input.
  let gamepadFrame = null;
  let padDirection = 0;
  let buttonState = 0;
  const getGamepad = () => {
    for (const p of navigator.getGamepads?.() || []) if (p?.connected) return p;
  };
  function pollGamepad() {
    gamepadFrame = null;
    const pad = getGamepad();
    if (!pad) {
      padDirection = buttonState = 0;
      onHold(null);
      onController?.(0);
      return;
    }
    const b = pad.buttons;
    let dc = 0;
    let dr = 0;
    if (b[12]?.pressed) dr = -1;
    else if (b[13]?.pressed) dr = 1;
    else if (b[14]?.pressed) dc = -1;
    else if (b[15]?.pressed) dc = 1;
    else [dc, dr] = axisMove(pad.axes[0] || 0, pad.axes[1] || 0, STICK_DEAD_ZONE) || [0, 0];
    const now = dc * 2 + dr;
    if (now !== padDirection) {
      padDirection = now;
      if (now) {
        onMove(dc, dr);
        onHold(dc, dr);
      } else onHold(null);
    }

    const pressed = (b[0]?.pressed ? 1 : 0) | (b[9]?.pressed ? 2 : 0);
    if (pressed & ~buttonState & 1) onController?.(1);
    if (pressed & ~buttonState & 2) onPause();
    buttonState = pressed;
    ensureGamepadPolling();
  }
  const ensureGamepadPolling = () => {
    gamepadFrame ??= requestAnimationFrame(pollGamepad);
  };
  function onKey(e) {
    const active = surface.getRootNode().activeElement;
    if (!active) return;

    if (e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;

    const move = KEYS[e.code];

    if (move && active === surface) {
      e.preventDefault();
      if (e.repeat) return;

      const was = down.indexOf(e.code);
      if (was >= 0) down.splice(was, 1); // its keyup was missed: a fresh press

      down.push(e.code);
      onMove(move[0], move[1]);
      report();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      onPause();
    }
  }

  // A key is let go whatever else is going on: with a modifier down, or
  // while typing somewhere else, so it can never stay stuck.
  function onKeyUp(e) {
    const was = down.indexOf(e.code);
    if (was < 0) return;
    down.splice(was, 1);
    report();
  }

  // One finger, or the mouse, at a time. A press shorter than HOLD_MS is a tap
  // and a quick drag is a swipe, both as before, and both are decided when
  // the finger lifts. Kept down and still, it walks forward until it lifts.
  // Once it has started, moving the finger does not turn it into a swipe.
  let start = null;
  function onDown(e) {
    surface.focus({ preventScroll: true });
    if (start && e.isPrimary === false) return; // a second finger
    endTouch(); // the lift of an earlier press never came
    start = { x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType };
    start.timer = setTimeout(() => {
      if (!start || start.swiping) return;
      start.holding = true;
      onMove(0, -1);
      onHold(0, -1);
    }, HOLD_MS);
    // Keeps the lift and the cancel coming here even if the finger leaves the board.
    try {
      surface.setPointerCapture?.(e.pointerId);
    } catch {
      // not every pointer can be captured; the cancel and blur still end the hold
    }
  }
  function onPointerMove(e) {
    if (!start || start.id !== e.pointerId || start.holding || start.swiping) return;
    if (axisMove(e.clientX - start.x, e.clientY - start.y, SWIPE_MIN)) {
      start.swiping = true;
      clearTimeout(start.timer);
    }
  }
  function onUp(e) {
    if (!start || start.id !== e.pointerId) return;
    const { x, y, holding } = start;
    endTouch();
    if (holding) return; // the walk is over; lifting is not another step
    onMove(...(axisMove(e.clientX - x, e.clientY - y, SWIPE_MIN) || [0, -1]));
  }
  // Safe to call at any time, and as often as you like: the lift, a cancel,
  // a lost capture, a blur and an unbind can all arrive for the same press.
  function endTouch() {
    if (!start) return;
    const { timer, holding } = start;
    start = null;
    clearTimeout(timer);
    if (holding) onHold(null);
  }
  // A long press can open the browser's menu on a phone, which would cancel the walk.
  function onContextMenu(e) {
    if (start && start.type !== 'mouse') e.preventDefault();
  }

  const { on, off } = listeners();
  on(window, 'gamepadconnected', ensureGamepadPolling);
  // A controller can be connected before this board becomes visible.
  if (getGamepad()) ensureGamepadPolling();
  on(window, 'keydown', onKey);
  on(window, 'keyup', onKeyUp);
  const blur = () => {
    releaseAll(); // a key let go in another window never sends its keyup
    endTouch();
  };
  on(window, 'blur', blur);
  on(surface, 'pointerdown', onDown);
  on(surface, 'pointermove', onPointerMove);
  on(surface, 'pointerup', onUp);
  on(surface, 'pointercancel', endTouch);
  on(surface, 'lostpointercapture', endTouch);
  on(surface, 'contextmenu', onContextMenu);

  return () => {
    off();
    if (gamepadFrame !== null) cancelAnimationFrame(gamepadFrame);
    if (padDirection) onHold(null);
    blur();
  };
}

// Optional direction buttons are separate so canvas-only games omit their handlers.
export function bindInput(options) {
  const unbind = bindBoard(options);
  const { buttons = [], onMove } = options;
  // Buttons move on pointerdown, so a tap feels instant. The click that follows
  // a tap is ignored; only a keyboard click (detail 0) moves again.
  const { on, off } = listeners();
  for (const button of buttons) {
    const [dc, dr] = button.dataset.move.split(',').map(Number);
    on(button, 'pointerdown', (e) => {
      e.preventDefault();
      onMove(dc, dr);
    });
    on(button, 'click', (e) => {
      if (e.detail === 0) onMove(dc, dr);
    });
  }
  return () => {
    unbind();
    off();
  };
}
