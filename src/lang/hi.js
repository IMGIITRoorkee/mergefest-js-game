// Built as dist/lang/hi.js, and loaded by the game when it's played in Hindi.
import hi from '../i18n/hi.js';

// Safari centres Hindi text too far right. Draw from the left edge and
// centre the full height of each word, including its marks.
function place(ctx, text, x, y, align) {
  ctx.textAlign = 'left';
  const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = ctx.measureText(text);
  return [x - width * { left: 0, center: 0.5, right: 1 }[align], y + (up - down) / 4];
}

customElements.get('cross-to-the-mess').addWords('hi', hi, place);
