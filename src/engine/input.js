// Keyboard, swipe, tap and on-screen buttons, all turned into one-step moves,
// and a held key into "keep walking this way". How often to step is the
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

function isTyping(el) {
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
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

export function bindBoard({ surface, onMove, onHold = () => {}, onPause, race = false }) {
  // The direction keys that are down, oldest first. Keys are kept by their
  // code, so ArrowUp and W together are two keys that mean the same way.
  const down = [[], []];
  const walking = ['', '']; // the way the newest key points, as "dc,dr"; '' if none

  function playerIndex(code) {
    return race && code.startsWith('Key') ? 1 : 0;
  }

  // Tells the game which way is held, only when that changes. The newest key
  // wins, and when it is let go the one before it takes over again.
  function report(i) {
    const keys = down[i];
    const move = KEYS[keys[keys.length - 1]];
    const now = move ? String(move) : '';
    if (now === walking[i]) return;
    walking[i] = now;
    const direction = move || [null];
    if (race) onHold(i + 1, ...direction);
    else onHold(...direction);
  }

  function releaseAll() {
    down.forEach((keys, i) => {
      keys.length = 0;
      report(i);
    });
  }

  function onKey(e) {
    const active = surface.getRootNode().activeElement;
    if (!active) return;

    if (e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;

    const move = KEYS[e.code];

    if (move && active === surface) {
      e.preventDefault();
      if (e.repeat) return;

      const i = playerIndex(e.code);
      const keys = down[i];
      const was = keys.indexOf(e.code);
      if (was >= 0) keys.splice(was, 1); // its keyup was missed: a fresh press
      keys.push(e.code);
      if (race) onMove(i + 1, ...move);
      else onMove(...move);
      report(i);
    } else if ((!race || !e.repeat) && (e.code === 'KeyP' || e.code === 'Escape')) {
      onPause();
    }
  }

  // A key is let go whatever else is going on: with a modifier down, or
  // while typing somewhere else, so it can never stay stuck.
  function onKeyUp(e) {
    const i = playerIndex(e.code);
    const keys = down[i];
    const was = keys.indexOf(e.code);
    if (was < 0) return;
    keys.splice(was, 1);
    report(i);
  }

  // One finger, or the mouse, at a time. A press shorter than HOLD_MS is a tap
  // and a quick drag is a swipe, both as before, and both are decided when
  // the finger lifts. Kept down and still, it walks forward until it lifts.
  // Once it has started, moving the finger does not turn it into a swipe.
  let start = null;
  function onDown(e) {
    surface.focus({ preventScroll: true });
    if (race) return;
    if (start && e.isPrimary === false) return; // a second finger
    endTouch(); // the lift of an earlier press never came
    start = { x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType, swiping: false, holding: false };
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
    if (Math.max(Math.abs(e.clientX - start.x), Math.abs(e.clientY - start.y)) >= SWIPE_MIN) {
      start.swiping = true;
      clearTimeout(start.timer);
    }
  }
  function onUp(e) {
    if (!start || start.id !== e.pointerId) return;
    const { x, y, holding } = start;
    endTouch();
    if (holding) return; // the walk is over; lifting is not another step
    const dx = e.clientX - x;
    const dy = e.clientY - y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) onMove(0, -1);
    else if (Math.abs(dx) > Math.abs(dy)) onMove(Math.sign(dx), 0);
    else onMove(0, Math.sign(dy));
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
