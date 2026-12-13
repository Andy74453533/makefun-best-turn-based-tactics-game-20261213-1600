// unit-classes.js — who fights, and how each of them fights differently.
//
// Four lantern-keepers with silhouettes you can tell apart at a glance
// (shield, bow, staff-flame, tide-orb) against six kinds of enemy, each
// with a behaviour the AI file can lean on: husks shamble, skitters dart
// and poison, spitters keep their distance, brutes knock you back, the
// acolyte keeps its friends standing, and the Revenant burns clumps.

export const ABILITIES = {
  aegis: {
    id: 'aegis', name: 'Aegis Stance', icon: '⛨', cooldown: 3, target: 'self',
    text: 'Guard yourself and adjacent allies: +3 armour until your next activation, and enemies prefer to attack you.',
  },
  piercing: {
    id: 'piercing', name: 'Piercing Volley', icon: '➳', cooldown: 3, target: 'line',
    text: 'A shot that punches through: hits every enemy in a straight line up to 5 tiles, ignoring cover.',
  },
  nova: {
    id: 'nova', name: 'Ember Nova', icon: '✸', cooldown: 3, target: 'tile',
    text: 'Hurl a bursting coal up to 3 tiles: 7 fire damage to everything in a plus shape, and Burn.',
  },
  mend: {
    id: 'mend', name: 'Tide Mend', icon: '✚', cooldown: 2, target: 'ally',
    text: 'Heal an ally (or yourself) for 14 and cleanse Burn, Poison and Slow.',
  },
  cinderNova: {
    id: 'cinderNova', name: 'Cinder Nova', icon: '♛', cooldown: 3, target: 'tile',
    text: 'The Revenant calls fire down on a clump of keepers.',
  },
  darkMend: {
    id: 'darkMend', name: 'Grave Mend', icon: '✚', cooldown: 2, target: 'ally',
    text: 'The acolyte stitches a wounded ally back together.',
  },
};

export const CLASSES = {
  // ---- the party ------------------------------------------------------
  warden: {
    name: 'Warden', side: 'player', glyph: 'W', shape: 'shield',
    hp: 36, move: 4, atk: 9, range: 1, minRange: 1, armor: 3, speed: 5, crit: 10,
    ability: 'aegis', color: '#e8b34b', cloak: '#8a5a1e', weapon: 'sword & tower shield',
    role: 'Front line. Holds the ford, soaks hits, guards neighbours.',
  },
  ranger: {
    name: 'Ranger', side: 'player', glyph: 'R', shape: 'bow',
    hp: 25, move: 5, atk: 8, range: 4, minRange: 2, armor: 1, speed: 8, crit: 15,
    ability: 'piercing', color: '#7fd08a', cloak: '#2e5d3a', weapon: 'longbow',
    role: 'Long reach. Deadly from high ground, helpless up close.',
  },
  pyromancer: {
    name: 'Pyromancer', side: 'player', glyph: 'P', shape: 'staff',
    hp: 23, move: 4, atk: 9, range: 3, minRange: 1, armor: 0, speed: 6, crit: 10,
    ability: 'nova', color: '#ff8a4d', cloak: '#7a2d16', weapon: 'ember staff',
    role: 'Area fire. Punishes enemies who stand together.',
  },
  tidecaller: {
    name: 'Tidecaller', side: 'player', glyph: 'T', shape: 'orb',
    hp: 27, move: 4, atk: 6, range: 3, minRange: 1, armor: 1, speed: 7, crit: 5,
    ability: 'mend', color: '#5ec8d8', cloak: '#1e4d63', weapon: 'tide orb',
    role: 'Healer. Her bolt also shoves enemies one tile back.',
  },

  // ---- the enemy ------------------------------------------------------
  husk: {
    name: 'Husk', side: 'enemy', glyph: 'H', shape: 'claw',
    hp: 17, move: 4, atk: 6, range: 1, minRange: 1, armor: 1, speed: 4, crit: 5,
    color: '#b8a88f', cloak: '#4c4234', weapon: 'grave claws',
    role: 'Shambles at the nearest keeper and claws.',
  },
  skitter: {
    name: 'Skitter', side: 'enemy', glyph: 'S', shape: 'spider',
    hp: 14, move: 6, atk: 5, range: 1, minRange: 1, armor: 0, speed: 9, crit: 10,
    poisonBite: true, color: '#c86dd7', cloak: '#4a2454', weapon: 'venom fangs',
    role: 'Very fast. Hunts the weakest keeper; its bite poisons.',
  },
  spitter: {
    name: 'Spitter', side: 'enemy', glyph: 'V', shape: 'sac',
    hp: 16, move: 4, atk: 6, range: 3, minRange: 2, armor: 0, speed: 6, crit: 5,
    poisonShot: true, color: '#a8d84d', cloak: '#3d5216', weapon: 'venom sac',
    role: 'Keeps its distance and spits poison over the front line.',
  },
  brute: {
    name: 'Brute', side: 'enemy', glyph: 'B', shape: 'brute',
    hp: 34, move: 3, atk: 10, range: 1, minRange: 1, armor: 3, speed: 3, crit: 5,
    knockback: true, color: '#d86a5e', cloak: '#5c241c', weapon: 'tombstone maul',
    role: 'Slow wall of meat. Its maul knocks keepers backward.',
  },
  acolyte: {
    name: 'Acolyte', side: 'enemy', glyph: 'A', shape: 'hood',
    hp: 21, move: 4, atk: 6, range: 3, minRange: 1, armor: 1, speed: 6, crit: 5,
    ability: 'darkMend', color: '#9a8fd8', cloak: '#332b5c', weapon: 'grave candle',
    role: 'Heals wounded allies instead of attacking, when it can.',
  },
  revenant: {
    name: 'Ember Revenant', side: 'enemy', glyph: '♛', shape: 'boss',
    hp: 54, move: 4, atk: 10, range: 2, minRange: 1, armor: 3, speed: 7, crit: 10,
    ability: 'cinderNova', boss: true, color: '#ff5e3a', cloak: '#571c10', weapon: 'crown of coals',
    role: 'Boss. Burns clumped keepers; enrages below half health.',
  },
};

export const PARTY_ROSTER = [
  { cls: 'warden', name: 'Mara Vane' },
  { cls: 'ranger', name: 'Ilya Thorn' },
  { cls: 'pyromancer', name: 'Sef Ash' },
  { cls: 'tidecaller', name: 'Noa Liss' },
];

let nextUnitId = 1;

export function makeUnit(clsId, name, x, y) {
  const c = CLASSES[clsId];
  return {
    id: nextUnitId++,
    cls: clsId,
    name: name || c.name,
    className: c.name,
    side: c.side,
    glyph: c.glyph,
    shape: c.shape,
    color: c.color,
    cloak: c.cloak,
    weapon: c.weapon,
    role: c.role,
    ability: c.ability || null,
    boss: !!c.boss,
    x, y,
    drawX: x, drawY: y, // animated position, in tile units
    hp: c.hp, maxHp: c.hp,
    move: c.move, atk: c.atk,
    range: c.range, minRange: c.minRange,
    armor: c.armor, speed: c.speed, crit: c.crit,
    ap: 0, acted: false, attacked: false, moved: false,
    cooldown: 0,
    statuses: {}, // burn / poison / slow -> turns remaining
    guard: 0, // bonus armour from Aegis, until own next activation
    taunting: false,
    intent: '—',
    flash: 0, // hit-flash timer for rendering
    dead: false,
  };
}

export function resetUnitIds() { nextUnitId = 1; }

export function statusList(unit) {
  const out = [];
  if (unit.statuses.burn) out.push({ id: 'burn', label: 'Burn', icon: '♨', turns: unit.statuses.burn, color: '#ff8a4d' });
  if (unit.statuses.poison) out.push({ id: 'poison', label: 'Poison', icon: '☠', turns: unit.statuses.poison, color: '#a8d84d' });
  if (unit.statuses.slow) out.push({ id: 'slow', label: 'Slow', icon: '❄', turns: unit.statuses.slow, color: '#5ec8d8' });
  if (unit.guard > 0) out.push({ id: 'guard', label: 'Guard', icon: '⛨', turns: 1, color: '#e8b34b' });
  return out;
}
