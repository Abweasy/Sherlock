import { CHARACTERS } from './characters.js';
import { HATS } from './constants.js';

// Compact array encoding for the entities that go in every snapshot. Fields
// that are usually zero come last, because trailing zeros are left out.
const PLAYER_FIELDS = [
  'id', 'x', 'y', 'd', 'w', 'st', 'lives', 'score', 'charge', 'row', 'ch', 'item', 'str',
  'inv', 'shd', 'pow', 'frz', 'resp', 'bub', 'tur', 'big', 'trl', 'orb', 'clk', 'air', 'tx', 'ty',
];
const BUG_FIELDS = ['id', 'k', 'x', 'y', 'd', 'w', 'z', 't', 'nap', 'jig'];

const pack = (fields) => (o) => {
  const values = fields.map((f) => o[f]);
  while (values.at(-1) === 0) values.pop();
  return values;
};
const unpack = (fields) => (values) => {
  const o = {};
  fields.forEach((f, i) => (o[f] = values[i] ?? 0));
  return o;
};

export const packPlayer = pack(PLAYER_FIELDS);
export const unpackPlayer = unpack(PLAYER_FIELDS);
export const packBug = pack(BUG_FIELDS);
export const unpackBug = unpack(BUG_FIELDS);

export function cleanName(raw) {
  const name = String(raw ?? '')
    .replace(/[\p{C}\p{Z}]+/gu, ' ')
    .trim();
  return [...name].slice(0, 12).join('').trim() || 'Guest';
}

export function cleanCode(raw) {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);
}

const cleanChoice = (raw, count) => (Number.isInteger(raw) && raw >= 0 && raw < count ? raw : 0);

/** What someone looks like: character and hat. */
export const cleanLook = ({ ch, hat }) => ({ ch: cleanChoice(ch, CHARACTERS.length), hat: cleanChoice(hat, HATS) });
