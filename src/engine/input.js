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

export function bindInput({ surface, buttons = [], onMove, onHold = () => {}, onPause }) {
  // The direction keys that are down, oldest first. Keys are kept by their
  // code, so ArrowUp and W together are two keys that mean the same way.
  const down = [];
  let walking = ''; // the way the newest key points, as "dc,dr"; '' if none

  // Tells the game which way is held, only when that changes. The newest key
  // wins, and when it is let go the one before it takes over again.
  function report() {
    const move = KEYS[down[down.length - 1]];
    const now = move ? String(move) : '';
    if (now === walking) return;
    walking = now;
    if (move) onHold(move[0], move[1]);
    else onHold(null);
  }

  function releaseAll() {
    down.length = 0;
    report();
  }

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

  // Buttons move on pointerdown, so a tap feels instant. The click that follows
  // a tap is ignored; only a keyboard click (detail 0) moves again.
  const buttonHandlers = buttons.map((button) => {
    const [dc, dr] = button.dataset.move.split(',').map(Number);
    const down = (e) => {
      e.preventDefault();
      onMove(dc, dr);
    };
    const click = (e) => {
      if (e.detail === 0) onMove(dc, dr);
    };
    button.addEventListener('pointerdown', down);
    button.addEventListener('click', click);
    return { button, down, click };
  });

  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  const blur = () => {
    releaseAll(); // a key let go in another window never sends its keyup
    endTouch();
  };
  window.addEventListener('blur', blur);
  surface.addEventListener('pointerdown', onDown);
  surface.addEventListener('pointermove', onPointerMove);
  surface.addEventListener('pointerup', onUp);
  surface.addEventListener('pointercancel', endTouch);
  surface.addEventListener('lostpointercapture', endTouch);
  surface.addEventListener('contextmenu', onContextMenu);

  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', blur);
    releaseAll();
    endTouch();
    surface.removeEventListener('pointerdown', onDown);
    surface.removeEventListener('pointermove', onPointerMove);
    surface.removeEventListener('pointerup', onUp);
    surface.removeEventListener('pointercancel', endTouch);
    surface.removeEventListener('lostpointercapture', endTouch);
    surface.removeEventListener('contextmenu', onContextMenu);
    for (const { button, down, click } of buttonHandlers) {
      button.removeEventListener('pointerdown', down);
      button.removeEventListener('click', click);
    }
  };
}
