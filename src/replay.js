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

export function showReplayActions(view, announcer, data, href, onWatch) {
  ensureBtn(view, 'replay').onclick = () => onWatch(createPlayer);
  ensureBtn(view, 'share').onclick = async () => {
    const u = new URL(href);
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

export function bootReplay(param, onError, onReady) {
  const decoded = decodeReplay(param);
  if (decoded.error) onError(decoded.error);
  else onReady(decoded, createPlayer);
}
