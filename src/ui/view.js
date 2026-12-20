import { timeText } from '../game/game.js';
import { SOON } from '../game/config.js';
import { t } from '../i18n/t.js';

const CSS = `
:host{--accent:#6435c9;--accent-text:#fff;display:block;color:#000d;font:15px/1.43 Lato,Arial,sans-serif}
*{box-sizing:border-box;min-width:0}
.board{position:relative;height:var(--board-height,clamp(360px,calc(100svh - 260px),900px));border-radius:.285rem;overflow:hidden;background:#233d3c;box-shadow:0 2px 10px #2224}
canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;outline:none}
.chips{position:absolute;inset:10px 10px auto;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;pointer-events:none}
.left{display:flex;align-items:center;gap:6px}
.side{display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.soon{animation:beat 1s ease-in-out infinite}
.chip.soon,.chip.shut{background:#d64545e6}
@keyframes beat{50%{transform:scale(1.06)}}
.chip{display:inline-flex;align-items:center;gap:10px;padding:4px 12px;border-radius:999px;background:#0e0c22b8;color:#fff;font-weight:700;line-height:1.6;white-space:nowrap}
button{border:0;cursor:pointer;font:inherit}
.mute{pointer-events:auto;padding:6px 10px;min-height:32px}
button:enabled:hover{filter:brightness(.93)}
.mute:disabled{cursor:default;opacity:.45}
svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
[aria-pressed=true] .wave,[aria-pressed=false] .off{display:none}
.watch{width:15px}
.late{color:#ff8a80}
.lives{display:flex;gap:4px}
.lives i{width:11px;height:11px;border-radius:50%;background:#fff4}
.lives i.on{background:#fff;box-shadow:0 0 0 2px var(--accent)}
.toast{position:absolute;left:50%;top:96px;width:max-content;max-width:95%;margin:0;padding:.7em 1em;border-radius:.285rem;background:#fff;box-shadow:0 2px 10px #0004;font-size:14px;text-align:center;pointer-events:none;opacity:0;transform:translateX(-50%);transition:opacity .2s}
.toast.on{opacity:1}
.practice:focus{position:absolute;z-index:4;top:45%;left:10%}
.practice:not(:focus),.live{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
.overlay{position:absolute;inset:0;display:grid;place-items:center;overflow:auto;padding:16px;background:#0009}
.result{white-space:pre-line}
.count{position:absolute;inset:0;display:grid;place-items:center;margin:0;color:#fff;font:900 clamp(72px,24vmin,160px)/1 Lato,Arial,sans-serif;text-shadow:0 2px 8px #000;pointer-events:none}
.count.a{animation:pa .9s ease-out both}
.count.b{animation:pb .9s ease-out both}
@keyframes pa{from{transform:scale(1.4);opacity:0}30%{transform:scale(1);opacity:1}}
@keyframes pb{from{transform:scale(1.4);opacity:0}30%{transform:scale(1);opacity:1}}
.card{max-width:320px;padding:1.25rem 1.5rem;border-radius:.285rem;background:#fff;box-shadow:0 2px 10px #0004;text-align:center}
h2{margin:0;line-height:1.2}
.card p{margin:.6em 0}
.btn{min-height:44px;padding:0 12px;margin:3px;border-radius:.285rem;background:var(--accent);color:var(--accent-text);font-weight:700}
[hidden]{display:none}
.board:focus-within,:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
@media (prefers-reduced-motion:reduce){.toast{transition:none}.closing.soon,.count.a,.count.b{animation:none}}
`;

const HTML = `
<div class="board">
  <button type="button" class="btn practice" data-el="practice">${t({ id: 'practice' })}</button>
  <div data-el="walk" role="application" tabindex="0" aria-label="${t({ id: 'practice' })}" hidden></div>
  <canvas data-el="canvas" tabindex="0" role="img" aria-label="Night campus. Cross from the bottom to the mess at the top. Dodge traffic, joggers, dogs and monkeys. Go around buildings."></canvas>
  <div class="chips">
    <div class="left">
      <span class="chip"><svg class="watch" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="9" r="5"/><path d="M8 9V6M6.5 2h3M12 4.5l1-1"/></svg><span data-el="clock" role="timer" aria-label="Time">0:00</span></span>
      <button class="chip mute" type="button" data-el="pause" aria-label="Pause" disabled><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 4v8M11 4v8"/></svg></button>
      <button class="chip mute" type="button" data-el="mute" aria-label="Mute sound" aria-pressed="false"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6H5L8 3V13L5 10H2Z"/><path class="wave" d="M11 6q2 2 0 4M13 4q4 4 0 8"/><path class="off" d="M11 6l3 4M14 6l-3 4"/></svg></button>
    </div>
    <div class="side">
      <span class="chip"><span class="lives" data-el="lives" role="img"><i></i><i></i><i></i></span><b class="score" data-el="score" aria-label="Score">0</b></span>
      <span class="chip closing" data-el="closing" role="timer">Mess closes in 15s</span>
    </div>
  </div>
  <p class="toast" data-el="toast" aria-hidden="true"></p>
  <p class="count" data-el="count" aria-hidden="true" hidden></p>
  <p class="live" data-el="live" role="status" aria-live="polite"></p>
  <div class="overlay" data-el="overlay" hidden>
    <div class="card">
      <h2 data-el="overlay-title"></h2><p data-el="overlay-text"></p>
      <p class="result" data-el="result" hidden></p>
      <button class="btn" type="button" data-el="copy" hidden>Copy result</button>
      <button class="btn" type="button" data-el="overlay-btn"></button>
    </div>
  </div>
</div>
`;

// Share the constructed sheet across games without requiring inline styles.
let sheet;

function mountView(root) {
  if (!('adoptedStyleSheets' in root) || typeof CSSStyleSheet.prototype.replaceSync !== 'function') {
    // Older browsers can still play on pages that allow inline styles.
    root.innerHTML = `<style>${CSS}</style>${HTML}`;
    return;
  }

  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
  }
  // Reconnecting the element reuses its shadow root and adopted sheets.
  if (!root.adoptedStyleSheets.includes(sheet)) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  }
  root.innerHTML = HTML;
}

// The DOM around the canvas: stopwatch, lives and score on top of the board,
// messages, pause and game-over cards.
export function createView(root) {
  mountView(root);
  const $ = (name) => root.querySelector(`[data-el="${name}"]`);
  const toast = $('toast');
  const copy = $('copy');
  const result = $('result');
  const el = {
    practice: $('practice'),
    walk: $('walk'),
    live: $('live'),
    canvas: $('canvas'),
    muteButton: $('mute'),
    pauseButton: $('pause'),
    overlayButton: $('overlay-btn'),
  };
  let lastHud = '';
  let toastTimer = 0;
  let showing = ''; // the name of the toast's first message

  return {
    ...el,
    result(text, announcer) {
      result.hidden = copy.hidden = false;
      result.textContent = text;
      copy.onclick = async function send() {
        let copied = false;
        try {
          await navigator.clipboard.writeText(text);
          copied = true;
        } catch {
          // Insecure contexts and denied permission both need manual copy.
        }
        if (copy.onclick !== send) return;
        if (!copied) window.getSelection()?.selectAllChildren(result);
        const message = [{ id: copied ? 'copied' : 'copyFailed' }];
        $('overlay-text').textContent = t(message);
        announcer.handle('toast', message);
      };
    },

    hud(state) {
      const { level } = state;
      const clock = timeText(state.clock);
      const left = Math.max(0, Math.ceil(level.closesAt - state.clock));
      // Pausing only works mid-run, so the button is off before the first move,
      // on the game-over card and under the pause card.
      const canPause = !state.practice && state.mode === 'play' && !state.paused;
      const key = [clock, state.lives, state.score, level.closed, left, canPause].join('|');
      if (key === lastHud) return;
      lastHud = key;
      el.pauseButton.disabled = !canPause;
      $('clock').textContent = clock;
      $('clock').classList.toggle('late', level.closed);
      const closing = $('closing');
      closing.textContent = level.closed ? 'Mess closed: canteen' : `Mess closes in ${left}s`;
      closing.classList.toggle('soon', !level.closed && left <= SOON);
      closing.classList.toggle('shut', level.closed);
      const lives = $('lives');
      [...lives.children].forEach((dot, i) => dot.classList.toggle('on', i < state.lives));
      lives.setAttribute('aria-label', `${state.lives} lives left`);
      $('score').textContent = state.score;
    },

    // The HUD isn't redrawn while the game is paused, so the pause card turns
    // the button off itself. Forgetting the last frame makes the first frame
    // after the resume turn it back on.
    setPaused() {
      el.pauseButton.disabled = true;
      lastHud = '';
    },

    // Text for screen readers only. It's the one live region on the board, so
    // messages can't compete; src/ui/announcer.js decides what goes in and when.
    announce(text) {
      $('live').textContent = text;
    },

    // A message that stays up until the next toast, like "press a key to start".
    prompt(message) {
      clearTimeout(toastTimer);
      showing = message[0].id;
      toast.textContent = t(message);
      toast.classList.add('on');
    },

    // Hides the prompt on the first step. Any other toast stays for its time.
    hidePrompt() {
      if (showing.startsWith('start.')) this.hideToast();
    },

    toast(message) {
      this.prompt(message);
      toastTimer = setTimeout(this.hideToast, 2600);
    },

    showOverlay(title, text, button) {
      $('overlay-title').textContent = title;
      $('overlay-text').textContent = text;
      el.overlayButton.textContent = button;
      $('overlay').hidden = false;
      // No scrolling: a board paused off screen stays where the reader left it.
      el.overlayButton.focus({ preventScroll: true });
    },

    hideToast() {
      clearTimeout(toastTimer);
      toast.classList.remove('on');
    },

    hideOverlay() {
      copy.onclick = null;
      copy.hidden = result.hidden = true;
      $('overlay').hidden = true;
    },

    // Boxes on the board (px, the same units the canvas draws in) that the day
    // banner must stay clear of: every chip, plus the toast while it shows.
    keepOutRects() {
      if (!root.querySelectorAll) return [];
      const box = root.querySelector('.chips');
      const rects = [...root.querySelectorAll('.chip')].map((c) => ({
        x: box.offsetLeft + c.offsetLeft,
        y: box.offsetTop + c.offsetTop,
        w: c.offsetWidth,
        h: c.offsetHeight,
      }));
      if (toast.classList.contains('on')) {
        rects.push({ x: toast.offsetLeft - toast.offsetWidth / 2, y: toast.offsetTop, w: toast.offsetWidth, h: toast.offsetHeight });
      }
      return rects;
    },

    // The big 3, 2, 1 before a paused run carries on; 0 hides it. Each number
    // switches between two copies of the same animation, so it plays again.
    count(n) {
      const c = $('count');
      c.hidden = !n;
      c.textContent = n || '';
      c.className = n ? `count ${n % 2 ? 'a' : 'b'}` : 'count';
    },

    setMuted(muted) {
      el.muteButton.setAttribute('aria-pressed', String(muted));
      el.muteButton.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    },

    destroy() {
      clearTimeout(toastTimer);
    },
  };
}
