// Channel i lets everyone pick a theme colour (Settings, Change theme) and
// keeps it in localStorage as `selectedColor`. On a Channel i page the game
// uses the same colour; anywhere else it uses Channel i's default, violet.
export const THEMES = {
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

// The four palette entries where white has higher contrast. The test
// checks every entry so the game needn't calculate luminance per frame.
export function themeTextColor(color) {
  return [THEMES.red, THEMES.violet, THEMES.purple, THEMES.black].includes(color) ? '#fff' : '#000';
}

export function themeColor(name, saved) {
  return THEMES[name] || THEMES[saved] || THEMES.violet;
}
