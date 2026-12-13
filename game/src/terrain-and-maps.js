// terrain-and-maps.js — the ground the tactics stand on.
//
// Terrain is the silent fifth unit in every fight: forest breaks ranged
// shots, high ground extends them, marsh eats movement, ember burns anyone
// foolish enough to end an activation on it, walls block line of sight, and
// a shrine mends whoever holds it. The three campaign maps are written as
// character grids so their shape can be read at a glance in this file.

export const COLS = 11;
export const ROWS = 8;

export const TERRAIN = {
  '.': {
    id: 'plain', name: 'Ashen Plain', moveCost: 1, cover: 0,
    blurb: 'Open ground. No cover, no tricks.',
  },
  '=': {
    id: 'road', name: 'Old Road', moveCost: 1, cover: 0,
    blurb: 'Worn stones. Fast to cross, nothing to hide behind.',
  },
  'F': {
    id: 'forest', name: 'Charwood', moveCost: 2, cover: 20, armorBonus: 2,
    blurb: 'Cover: ranged attacks against a unit here lose 20% hit and 2 damage. Costs 2 to enter.',
  },
  '^': {
    id: 'high', name: 'High Ground', moveCost: 2, cover: 0, high: true,
    blurb: 'High ground: +1 range and +2 damage for ranged attacks, +10% hit. Costs 2 to climb.',
  },
  '~': {
    id: 'marsh', name: 'Drowned Marsh', moveCost: 2, cover: 0,
    blurb: 'Sucking mud. Costs 2 movement to enter.',
  },
  '#': {
    id: 'wall', name: 'Broken Wall', moveCost: Infinity, cover: 0, blocksSight: true,
    blurb: 'Impassable, and blocks line of sight for ranged attacks.',
  },
  '*': {
    id: 'ember', name: 'Ember Bed', moveCost: 1, cover: 0, hazard: 4,
    blurb: 'Live coals: a unit ending its activation here takes 4 fire damage and may catch Burn.',
  },
  '+': {
    id: 'shrine', name: 'Lantern Shrine', moveCost: 1, cover: 0, shrine: 5,
    blurb: 'A kept lantern: a unit ending its activation here heals 5 and sheds one status.',
  },
};

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return TERRAIN[map.rows[y][x]] || TERRAIN['.'];
}

export function terrainCharAt(map, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
  return map.rows[y][x];
}

// The campaign: three linked battles, each teaching one more idea.
// Battle 1 teaches cover and the ford chokepoint, battle 2 adds walls,
// line of sight and a shrine worth holding, battle 3 is the boss arena
// where the ember beds punish standing still in a clump.
export const CAMPAIGN = [
  {
    id: 'ashen-ford',
    title: 'Battle I — The Ashen Ford',
    objective: 'Defeat every husk holding the ford',
    intro: 'The river road is the only way north, and something dead is collecting the toll.',
    rows: [
      '..F...~.F..',
      '.F.^..~..F.',
      '....F.~....',
      '..^...=..^.',
      '....F.=....',
      '.F....~.F..',
      '...^..~..^.',
      '..F...~.F..',
    ],
    partySpawns: [[1, 3], [0, 2], [0, 5], [1, 4]],
    enemySpawns: [
      { cls: 'husk', x: 8, y: 3 },
      { cls: 'husk', x: 9, y: 4 },
      { cls: 'skitter', x: 9, y: 1 },
      { cls: 'spitter', x: 10, y: 3 },
      { cls: 'brute', x: 8, y: 5 },
    ],
  },
  {
    id: 'sunken-chapel',
    title: 'Battle II — The Sunken Chapel',
    objective: 'Clear the chapel — hold the shrine, mind the acolyte',
    intro: 'One lantern still burns in the drowned chapel. The acolyte means to snuff it.',
    rows: [
      '.F..#...F..',
      '...#..F..^.',
      '.^...++....',
      '..F.#++.#F.',
      '....#...#..',
      '.F..~.~..F.',
      '..^..~...^.',
      '.F...~..F..',
    ],
    partySpawns: [[1, 3], [0, 2], [0, 5], [1, 4]],
    enemySpawns: [
      { cls: 'husk', x: 8, y: 2 },
      { cls: 'husk', x: 9, y: 5 },
      { cls: 'skitter', x: 10, y: 1 },
      { cls: 'spitter', x: 9, y: 3 },
      { cls: 'acolyte', x: 10, y: 4 },
      { cls: 'brute', x: 7, y: 4 },
    ],
  },
  {
    id: 'ember-throne',
    title: 'Battle III — The Ember Throne',
    objective: 'Destroy the Ember Revenant and its court',
    intro: 'The Revenant wears a crown of coals. Do not stand together when it raises its hand.',
    rows: [
      '.F..*...F..',
      '..^..*..^..',
      '....***....',
      '.#..*+*..#.',
      '....***....',
      '..F..*..F..',
      '.^...*...^.',
      '..F.....F..',
    ],
    partySpawns: [[1, 3], [0, 2], [0, 5], [1, 4]],
    enemySpawns: [
      { cls: 'revenant', x: 9, y: 3 },
      { cls: 'husk', x: 8, y: 1 },
      { cls: 'skitter', x: 10, y: 6 },
      { cls: 'spitter', x: 10, y: 2 },
      { cls: 'acolyte', x: 10, y: 5 },
      { cls: 'brute', x: 7, y: 4 },
    ],
  },
];

// Between-battle boons. After each victory the party chooses one of three;
// the choice is the campaign's long game — armour now, or damage forever.
export const BOONS = [
  {
    id: 'hearts', title: 'Lantern Hearts', icon: '♥',
    text: 'Every keeper gains +6 max HP and heals 6.',
    apply(party) { for (const u of party) { u.maxHp += 6; u.hp = Math.min(u.maxHp, u.hp + 6); } },
  },
  {
    id: 'edges', title: 'Whetstone Rite', icon: '⚔',
    text: 'Every keeper gains +2 attack, permanently.',
    apply(party) { for (const u of party) u.atk += 2; },
  },
  {
    id: 'boots', title: 'Ashwalker Boots', icon: '➤',
    text: 'Every keeper gains +1 movement.',
    apply(party) { for (const u of party) u.move += 1; },
  },
  {
    id: 'plate', title: 'Riveted Coats', icon: '⛨',
    text: 'Every keeper gains +1 armour.',
    apply(party) { for (const u of party) u.armor += 1; },
  },
  {
    id: 'focus', title: 'Ember Focus', icon: '✦',
    text: 'Every keeper gains +10% critical chance.',
    apply(party) { for (const u of party) u.crit += 10; },
  },
  {
    id: 'rest', title: 'A Night of Rest', icon: '☾',
    text: 'The party heals to full before the next battle.',
    apply(party) { for (const u of party) u.hp = u.maxHp; },
  },
  {
    id: 'swiftness', title: 'First Light', icon: '☀',
    text: 'Every keeper gains +2 speed — earlier in the turn order.',
    apply(party) { for (const u of party) u.speed += 2; },
  },
];

// Deterministic per-tile speckle so the board texture is stable between
// frames (and between screenshot renders) without storing any image.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 1274126177) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
