import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, themeTextColor } from '../src/ui/theme.js';

// Choose the higher-contrast of black and white for a six-digit theme colour.
function contrastColor(color) {
  const channels = color.match(/[\da-f]{2}/gi).map((hex) => {
    const value = parseInt(hex, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? '#000' : '#fff';
}

test('each theme uses the higher-contrast text colour', () => {
  for (const [name, color] of Object.entries(THEMES)) {
    assert.equal(themeTextColor(color), contrastColor(color), name);
  }
});
