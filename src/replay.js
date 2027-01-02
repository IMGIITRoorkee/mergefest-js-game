import { encodeReplay, decodeReplay, createPlayer } from './game/replay.js';
export { replayWords } from './i18n/en.js';

function ensureBtn(view, name) {
  let btn = view.$(name);
  if (!btn) {
    btn = document.createElement('button');
    btn.className = 'btn';
    btn.type = 'button';
    btn.dataset.el = name;
    view.$('overlay-btn').before(btn);
  }
  btn.hidden = false;
  view.write(name, { id: name });
  return btn;
}

async function resolveCal(id) {
  return id ? (await import('./calendar.js').catch(() => null))?.calendarEvent(null, id) || null : null;
}

export function showReplayActions(view, announcer, data, onWatch) {
  ensureBtn(view, 'replay').onclick = async () => onWatch(data, createPlayer, await resolveCal(data.cal));
  ensureBtn(view, 'share').onclick = async () => {
    const u = new URL(globalThis.location?.href || 'http://x');
    u.searchParams.set('replay', encodeReplay(data));
    let id = 'copyFailed';
    try {
      await navigator.clipboard.writeText(u.href);
      id = 'copied';
    } catch {}
    view.write('overlay-text', [{ id }]);
    announcer.handle('toast', [{ id }]);
  };
}

export async function bootReplay(param, view, onBlock, onReady) {
  const decoded = decodeReplay(param);
  if (decoded.error) {
    onBlock();
    view.showOverlay({ id: decoded.error }, [], { id: 'play' });
  } else onReady(decoded, createPlayer, await resolveCal(decoded.cal));
}
