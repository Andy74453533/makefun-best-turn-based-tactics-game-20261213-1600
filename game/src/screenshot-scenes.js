// screenshot-scenes.js — deterministic mid-game states for screenshots.
//
// ?shot=1..4 builds a real battle through the same newCampaign /
// startBattle path a player uses, then walks the pieces into a
// representative mid-fight position: damage taken, statuses ticking,
// intents telegraphed, a forecast on screen. Nothing here is a fake
// overlay — every pixel is the game rendering its own state, frozen
// (shotMode stops enemy timers and sound) so renders are reproducible.

import { G, newCampaign, startBattle, addLog } from './game-state.js';
import { BOONS } from './terrain-and-maps.js';
import { refreshIntents } from './enemy-ai.js';

function place(unit, x, y, hp = null) {
  unit.x = x; unit.y = y;
  unit.drawX = x; unit.drawY = y;
  if (hp !== null) unit.hp = hp;
  unit.acted = false;
  unit.ap = 0;
  return unit;
}

function byClass(cls) {
  return G.units.find((u) => u.cls === cls);
}

function enemiesOf(cls) {
  return G.units.filter((u) => u.cls === cls);
}

// Put `current` in the acting slot, with a couple of units already acted
// before it in the track and the rest still to come, by speed.
function setTrack(current, actedClasses = []) {
  const acted = [];
  for (const cls of actedClasses) {
    const unit = G.units.find((u) => u.cls === cls && u !== current && !acted.includes(u));
    if (unit) { unit.acted = true; acted.push(unit); }
  }
  const rest = G.units
    .filter((u) => !u.dead && u !== current && !acted.includes(u))
    .sort((a, b) => b.speed - a.speed);
  G.order = [...acted, current, ...rest];
  G.orderIndex = acted.length;
  current.ap = 2;
  current.attacked = false;
  current.abilityUsed = false;
  current.moved = false;
  G.inspected = current;
  G.cursor = { x: current.x, y: current.y };
  G.undoSnapshot = { x: current.x, y: current.y, ap: 2 };
}

function freeze(logLines) {
  G.shotMode = true;
  G.banner = null;
  G.pendingEnemy = 0;
  G.pendingEnd = 0;
  G.pendingOutcome = 0;
  G.anim = null;
  G.time = 2.35;
  G.log = [];
  for (const [text, kind] of logLines) addLog(text, kind);
  refreshIntents(G.map, G.units);
}

// Shot 1 (the cover): Ilya on high ground lining up a shot across the
// ford — move range, attack diamond, threat wash, turn order, forecast.
function sceneCover() {
  newCampaign(20261213);
  const [mara, ilya, sef, noa] = G.party;
  place(mara, 4, 4, 27); mara.guard = 3; mara.taunting = true;
  place(ilya, 2, 3, 25);
  place(sef, 3, 5, 19);
  place(noa, 2, 4, 24);
  const [huskA, huskB] = enemiesOf('husk');
  place(huskA, 6, 3, 11);
  place(huskB, 7, 4, 17);
  place(byClass('skitter'), 5, 1, 14);
  place(byClass('spitter'), 8, 2, 16);
  const brute = place(byClass('brute'), 7, 5, 28);
  brute.statuses.burn = 2;
  G.round = 3;
  setTrack(ilya, ['skitter']);
  G.mode = 'normal';
  G.hover = { x: 6, y: 3 };
  G.cursor = { x: 6, y: 3 };
  freeze([
    ['Round 3 — initiative: Skitter → Ilya → Noa → Sef → Spitter → Mara → Husk → Husk → Brute', 'round'],
    ['Mara raises the Aegis — Mara, Noa gain +3 armour; enemies will favour Mara.', 'heal'],
    ['Spitter hits Mara for 3 — Poison applied [charwood cover −20%]. Mara: 27/36 HP.', 'hurt'],
    ['Sef hits Brute for 6 — Burn applied. Brute: 28/34 HP.', 'hit'],
    ['Ilya Thorn (Ranger) — 2 AP. Move, attack, ability, in any order.', 'turn'],
  ]);
}

// Shot 2: the chapel, Sef about to drop an Ember Nova on the shrine
// guards — ability blast preview, acolyte intent, poison ticking.
function sceneChapel() {
  newCampaign(20261214);
  startBattle(1);
  const [mara, ilya, sef, noa] = G.party;
  place(mara, 4, 2, 22); mara.statuses.poison = 2;
  place(ilya, 2, 1, 25);
  place(sef, 3, 3, 20);
  place(noa, 3, 4, 27);
  const [huskA, huskB] = enemiesOf('husk');
  place(huskA, 6, 2, 13); huskA.statuses.burn = 1;
  place(huskB, 6, 3, 17);
  place(byClass('skitter'), 8, 1, 8);
  place(byClass('spitter'), 9, 3, 16);
  place(byClass('acolyte'), 7, 2, 21);
  place(byClass('brute'), 5, 4, 34);
  G.round = 2;
  setTrack(sef, ['skitter', 'ranger']);
  G.mode = 'ability';
  G.hover = { x: 6, y: 3 };
  G.cursor = { x: 6, y: 3 };
  freeze([
    ['— Battle II — The Sunken Chapel —', 'banner'],
    ['Objective: Clear the chapel — hold the shrine, mind the acolyte.', 'objective'],
    ['Skitter hits Mara for 4 — Poison applied. Mara: 22/36 HP.', 'hurt'],
    ['Ilya hits Skitter for 6 [high ground +10%, high ground +2 dmg]. Skitter: 8/14 HP.', 'hit'],
    ['Sef Ash (Pyromancer) — 2 AP. Ember Nova is ready: the plus-shape preview shows who burns.', 'turn'],
  ]);
}

// Shot 3: the between-battle boon choice, party wounded from the ford.
function sceneBoon() {
  newCampaign(20261213);
  const [mara, ilya, sef, noa] = G.party;
  mara.hp = 19; ilya.hp = 25; sef.hp = 12; noa.hp = 21;
  G.boonChoices = [BOONS[1], BOONS[0], BOONS[4]]; // edges, hearts, focus
  G.screen = 'boon';
  G.hover = null;
  freeze([
    ['Brute falls to Mara.', 'death'],
    ['Battle won. Choose a boon before the next march.', 'banner'],
  ]);
  G.screen = 'boon';
}

// Shot 4: the Ember Throne — boss enraged below half health, Ilya
// lining up the shot while the Revenant telegraphs its Cinder Nova.
function sceneThrone() {
  newCampaign(20261215);
  // A party that has earned two boons on the way here.
  for (const u of G.party) { u.atk += 2; u.maxHp += 6; u.hp += 6; }
  startBattle(2);
  const [mara, ilya, sef, noa] = G.party;
  place(mara, 6, 3, 24); mara.guard = 3; mara.taunting = true;
  place(ilya, 6, 5, 28);
  place(sef, 4, 5, 17);
  place(noa, 3, 4, 25);
  const boss = place(byClass('revenant'), 8, 3, 24);
  boss.cooldown = 0;
  place(byClass('husk'), 8, 1, 8);
  place(byClass('skitter'), 7, 6, 14);
  place(byClass('spitter'), 9, 2, 16);
  place(byClass('acolyte'), 9, 5, 14);
  const brute = place(byClass('brute'), 7, 4, 22);
  brute.statuses.burn = 2;
  G.round = 4;
  setTrack(ilya, ['skitter']);
  G.mode = 'normal';
  G.hover = { x: 8, y: 3 };
  G.cursor = { x: 8, y: 3 };
  freeze([
    ['— Battle III — The Ember Throne —', 'banner'],
    ['♛ CINDER NOVA catches Mara for 6 fire damage and Burn.', 'fire'],
    ['Noa mends Mara for 14 and cleanses burn.', 'heal'],
    ['Sef hits Ember Revenant for 7 — Burn applied. Ember Revenant: 24/54 HP.', 'hit'],
    ['Ilya Thorn (Ranger) — 2 AP. The Revenant is enraged below half health: finish it.', 'turn'],
  ]);
  // The boss really is planning to burn the clump around Mara.
  boss.intent = '♛ Cinder Nova on Mara + Ilya';
}

export function applyScreenshotScene(name) {
  const scenes = { 1: sceneCover, 2: sceneChapel, 3: sceneBoon, 4: sceneThrone };
  const scene = scenes[name];
  if (!scene) return false;
  scene();
  return true;
}
