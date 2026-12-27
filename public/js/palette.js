// Colours shared by the 3D scene and the page around it.
export const INK = '#231d16';

export const PLAYER_COLORS = [
  { name: 'red', top: '#ff5a46', side: '#a82a1c' },
  { name: 'blue', top: '#49c4ff', side: '#1a6fa6' },
  { name: 'yellow', top: '#ffd93b', side: '#b08300' },
  { name: 'pink', top: '#ff8fd0', side: '#b03f83' },
  { name: 'lime', top: '#b9f04a', side: '#6a9413' },
  { name: 'violet', top: '#b08bff', side: '#5f3bb8' },
  { name: 'white', top: '#fdfbf4', side: '#a49e8f' },
  { name: 'orange', top: '#ffa03a', side: '#b05a00' },
];
export const colorsOf = (n) => PLAYER_COLORS[n % PLAYER_COLORS.length];

// By bug kind: hunter, dropper, lurker, drifter, worm, crawler, mimic.
export const BUG_COLORS = ['#e8412f', '#f0a321', '#9a5cf0', '#3fae5a', '#ff7f5c', '#23b8c9', '#ffb81c'];

// By special key; see shared/items.js.
export const ITEM_COLORS = [
  '', '#ff4b4b', '#49c4ff', '#ffa03a', '#b08bff', '#45d97e', '#ffd93b', '#ff3d5e', '#6ff0e6',
  '#8fb8ff', '#ffb35c', '#5df2ff', '#ff8fd0', '#c9a6ff', '#7dff9a', '#fff36b', '#ffffff',
];

// By character: the colour of their move. See shared/characters.js.
export const MOVE_COLORS = ['#ffd93b', '#ffb35c', '#c9a6ff', '#8f6bff', '#5df2ff', '#ff7a1c', '#7dff9a', '#ff5fb0'];
