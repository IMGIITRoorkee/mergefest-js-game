// Channel i lets everyone pick a theme colour (Settings, Change theme) and
// keeps it in localStorage as `selectedColor`. On a Channel i page the game
// uses the same colour; anywhere else it uses Channel i's default, violet.
const THEMES = {
  red: '#db2828',
  orange: '#f2711c',
  yellow: '#fbbd08',
  olive: '#b5cc18',
  green: '#21ba45',
  teal: '#00b5ad',
  blue: '#2185d0',
  violet: '#6435c9',
  purple: '#a333c8',
  pink: '#e03997',
  black: '#1b1c1d',
};

// Choose the higher-contrast of black and white for a six-digit theme colour.
export function themeTextColor(color) {
  const channels = color.match(/[\da-f]{2}/gi).map((hex) => {
    const value = parseInt(hex, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? '#000' : '#fff';
}

export function themeColor(name) {
  if (name && THEMES[name]) return THEMES[name];
  try {
    return THEMES[localStorage.getItem('selectedColor')] || THEMES.violet;
  } catch {
    return THEMES.violet;
  }
}
