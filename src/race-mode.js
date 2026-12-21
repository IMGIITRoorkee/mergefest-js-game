import { playerPosition, timeText } from './game/game.js';
import { drawStudent } from './sprites/student.js';
import { drawKnocked } from './sprites/effects.js';
import { circle, inTiles } from './sprites/shapes.js';

export { raceRules } from './game/race.js';

export const words = {
  en: {
    'race.back': 'Back to solo',
    'race.rematch': 'Rematch',
    'race.finish': 'Reached the {place}.',
    'race.elimination': 'Last player standing.',
    'race.bothOut': 'Both players ran out of lives.',
    'race.summary': '{reason} · {time} · P1 {first} pts · P2 {second} pts',
    'race.hud': 'P{number} · {keys} · {lives} lives · {score} pts',
    'keys.arrows': 'Arrows',
    'keys.wasd': 'WASD',
  },
  hi: {
    'race.back': 'एकल खेल पर लौटें',
    'race.rematch': 'फिर दौड़ें',
    'race.finish': '{place} तक पहुँचे।',
    'race.elimination': 'आख़िरी बचे खिलाड़ी।',
    'race.bothOut': 'दोनों खिलाड़ियों के जीवन ख़त्म हो गए।',
    'race.summary': '{reason} · {time} · P1 {first} अंक · P2 {second} अंक',
    'race.hud': 'P{number} · {keys} · {lives} जीवन · {score} अंक',
    'keys.arrows': 'तीर कुंजियाँ',
    'keys.wasd': 'WASD',
  },
};

const CSS = `
.racing canvas{width:50%}
.racing .second{left:50%;border-left:2px solid #fff8;pointer-events:none}
.race-hud{position:absolute;top:55px;left:10px;right:10px;display:flex;justify-content:space-between;gap:8px;pointer-events:none}
.race-hud .chip{white-space:normal;max-width:50%}
.racing .side .chip:first-child{display:none}
`;

function mountStyle(root) {
  if ('adoptedStyleSheets' in root && typeof CSSStyleSheet.prototype.replaceSync === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    return () => { root.adoptedStyleSheets = root.adoptedStyleSheets.filter(rule => rule !== sheet); };
  }
  const style = document.createElement('style');
  style.textContent = CSS;
  root.append(style);
  return () => style.remove();
}

export function mountRace(root, view, renderer, createRenderer, fitCanvas, draw, exit, t) {
  const board = root.querySelector('.board');
  const unstyle = mountStyle(root);
  board.classList.add('racing');
  const pane = document.createElement('canvas');
  pane.className = 'second';
  pane.setAttribute('aria-hidden', 'true');
  view.canvas.after(pane);
  const second = createRenderer(pane);
  const unfit = fitCanvas(pane, (size) => {
    second.resize(size);
    draw();
  });

  const hud = document.createElement('div');
  hud.className = 'race-hud';
  hud.innerHTML = '<span class="chip"></span><span class="chip"></span>';
  board.append(hud);
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'btn';
  view.overlayButton.after(back);
  back.addEventListener('click', exit);
  back.hidden = true;
  let lastHud = '';

  return {
    draw(state, still) {
      if (state.mode !== 'over') back.hidden = true;
      const racers = state.students;
      for (let i = 0; i < racers.length; i++) {
        const self = racers[i];
        const other = racers[1 - i];
        const first = self.hurtAt || playerPosition(self.player, still);
        const next = other.hurtAt || playerPosition(other.player, still);
        const target = i ? second : renderer;
        target.draw({ ...state, ...self }, still, {
          companion(ctx, tile) {
            inTiles(ctx, tile, next.col + 0.5, next.row + 0.5, () => {
              if (other.hurtAt) drawKnocked(ctx, other.hurtAt.face, 0, still);
              else drawStudent(ctx, other.player.face, 0);
            });
          },
          markers(ctx, tile) {
            mark(ctx, tile, first, i + 1);
            mark(ctx, tile, next, 2 - i);
          },
        });
      }
      const key = [board.lang, ...racers.map(s => [s.lives, s.score])].join('|');
      if (key === lastHud) return;
      lastHud = key;
      racers.forEach(({ lives, score }, i) => {
        hud.children[i].textContent = t({ id: 'race.hud', number: i + 1, keys: i ? 'wasd' : 'arrows', lives, score });
      });
    },
    setAccent(color) {
      second.setAccent(color);
    },
    result({ winner, reason, place, time, scores: [first, second] }) {
      const id = reason === 'finish' ? 'finish' : winner ? 'elimination' : 'bothOut';
      view.showOverlay(
        { id: winner ? 'race.win' : 'race.draw', number: winner },
        { id: 'race.summary', reason: t({ id: 'race.' + id, place }), time: timeText(time), first, second },
        { id: 'race.rematch' },
      );
      back.textContent = t({ id: 'race.back' });
      back.hidden = false;
    },
    settled(state) {
      return state.students.every(s => !s.shake);
    },
    destroy() {
      unfit();
      unstyle();
      pane.remove();
      hud.remove();
      back.remove();
      board.classList.remove('racing');
    },
  };
}

function mark(ctx, tile, point, number) {
  inTiles(ctx, tile, point.col + 0.5, point.row + 0.5, () => {
    const x = number === 1 ? -0.23 : 0.23;
    circle(ctx, x, -0.7, 0.18, '#172338');
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 0.26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(number, x, -0.7);
  });
}
