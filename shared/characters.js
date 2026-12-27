// Who you can play as. Everybody runs at the same speed; what sets them apart is
// a move of their own, charged by eating dots.
export const QWERTY = 0;
export const CAPTAIN = 1;
export const NINJA = 2;
export const ASTRONAUT = 3;
export const ROBOT = 4;
export const KAIJU = 5;
export const CAPYBARA = 6;
export const POPSTAR = 7;

/** `move` is the name of the move, and `text` what it does. */
export const CHARACTERS = [
  { name: 'Qwerty', move: 'Pulse', text: 'Clears every bug within five tiles.' },
  { name: 'Captain Caps', move: 'Slam', text: 'Leap over the walls and flatten whatever is near the landing.' },
  { name: 'Shinobit', move: 'Vanish', text: 'Six seconds in which nothing can see or touch you.' },
  { name: 'Orbit', move: 'Black hole', text: 'Leaves a hole that swallows the bugs around it.' },
  { name: 'Bitbot', move: 'Lasers', text: 'Fires down every corridor at once.' },
  { name: 'Terabite', move: 'Breath', text: 'A blast of fire straight ahead, through walls and all.' },
  { name: 'Copybara', move: 'Good vibes', text: 'Bugs nearby nod off, and teammates nearby are freed from their bubbles.' },
  { name: 'Encore', move: 'Dance off', text: 'Bugs nearby have to dance. Eat them while they do.' },
];
