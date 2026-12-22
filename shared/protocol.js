// Compact array encoding for the entities that go in every snapshot.
const PLAYER_FIELDS = [
  'id', 'x', 'y', 'd', 'w', 'st', 'lives', 'score', 'charge', 'pow', 'frz', 'inv', 'resp', 'row',
];
const BUG_FIELDS = ['id', 'k', 'x', 'y', 'd', 'w', 'z'];

const pack = (fields) => (o) => fields.map((f) => o[f]);
const unpack = (fields) => (a) => {
  const o = {};
  fields.forEach((f, i) => (o[f] = a[i]));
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
