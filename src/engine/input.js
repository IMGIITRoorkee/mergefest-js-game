// Keyboard, swipe, tap and on-screen buttons, all turned into one-step moves.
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

function isTyping(el) {
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

export function bindInput({ surface, buttons = [], onMove, onPause }) {
  function onKey(e) {
    const active = surface.getRootNode().activeElement;
    if (!active) return;
    if (e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
    const move = KEYS[e.code];
    if (move && active === surface) {
      e.preventDefault();
      if (!e.repeat) onMove(move[0], move[1]);
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      onPause();
    }
  }

  let start = null;
  function onDown(e) {
    surface.focus({ preventScroll: true });
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }
  function onUp(e) {
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) onMove(0, -1);
    else if (Math.abs(dx) > Math.abs(dy)) onMove(Math.sign(dx), 0);
    else onMove(0, Math.sign(dy));
  }
  function onCancel() {
    start = null;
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
  surface.addEventListener('pointerdown', onDown);
  surface.addEventListener('pointerup', onUp);
  surface.addEventListener('pointercancel', onCancel);

  return () => {
    window.removeEventListener('keydown', onKey);
    surface.removeEventListener('pointerdown', onDown);
    surface.removeEventListener('pointerup', onUp);
    surface.removeEventListener('pointercancel', onCancel);
    for (const { button, down, click } of buttonHandlers) {
      button.removeEventListener('pointerdown', down);
      button.removeEventListener('click', click);
    }
  };
}
