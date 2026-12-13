// game-state.js — the campaign's beating heart.
//
// One mutable state object `G`, plus every rule that changes it: starting
// battles, walking the initiative track, spending action points, moving,
// attacking, abilities, undo, boons between battles, and the animation
// queue that makes all of it readable. Rendering and input only read `G`
// and call the verbs exported here, so the rules live in exactly one place.
//
// An activation grants 2 AP: move (up to your Move in terrain cost),
// attack once, use your ability once, in any order — move-attack,
// attack-move, double-move, or stand and guard. Then the track moves on.

import { CAMPAIGN, BOONS, terrainAt } from './terrain-and-maps.js';
import { PARTY_ROSTER, ABILITIES, makeUnit, resetUnitIds } from './unit-classes.js';
import { buildInitiative, nextLivingIndex, battleOutcome } from './turn-order.js';
import { reachableTiles, canAttackFrom, manhattan, lineTiles, blastTiles, unitAt, threatTiles, key } from './pathfinding.js';
import { resolveAttack, flatDamage, applyHealing, cleanse, tickStatuses, endOfActivationTerrain } from './combat-resolution.js';
import { planEnemyActivation, refreshIntents } from './enemy-ai.js';
import { sfx } from './synth-audio.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const G = {
  screen: 'title', // title | battle | boon | victory | defeat
  paused: false,
  help: false,
  shotMode: false,
  time: 0,
  seed: 20261213,
  rng: mulberry32(20261213),
  battleIndex: 0,
  map: CAMPAIGN[0],
  units: [],
  party: [],
  order: [],
  orderIndex: 0,
  round: 1,
  mode: 'normal', // normal | attack | ability
  hover: null, // {x, y} tile under the mouse
  cursor: { x: 1, y: 3 }, // keyboard cursor tile
  inspected: null,
  log: [],
  floaters: [],
  particles: [],
  projectiles: [],
  anim: null,
  buttons: [],
  showThreat: true,
  banner: null,
  boonChoices: [],
  undoSnapshot: null,
  pendingEnemy: 0,
  pendingEnd: 0,
  pendingOutcome: 0,
  shake: 0,
  stats: { kills: 0, damageDealt: 0, activations: 0 },
  threatCache: { sig: '', tiles: new Set() },
};

export function currentUnit() {
  return G.order[G.orderIndex] || null;
}

export function addLog(text, kind = 'info') {
  G.log.push({ text, kind });
  if (G.log.length > 60) G.log.shift();
}

export function addFloater(x, y, text, color = '#fff', big = false) {
  G.floaters.push({ x, y, text, color, big, t: 0, life: big ? 1.5 : 1.1 });
}

export function burst(x, y, color, count = 16, speed = 2.4) {
  for (let i = 0; i < count; i++) {
    const angle = G.rng() * Math.PI * 2;
    const v = (0.4 + G.rng() * 0.6) * speed;
    G.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.8,
      t: 0, life: 0.5 + G.rng() * 0.6, color, size: 2 + G.rng() * 3,
    });
  }
}

function showBanner(title, sub = '') {
  G.banner = { title, sub, t: 0, life: 2.2 };
}

export function newCampaign(seed = 20261213) {
  G.seed = seed;
  G.rng = mulberry32(seed);
  G.stats = { kills: 0, damageDealt: 0, activations: 0 };
  G.log = [];
  resetUnitIds();
  G.party = PARTY_ROSTER.map((p) => makeUnit(p.cls, p.name, 0, 0));
  startBattle(0);
}

export function startBattle(index) {
  G.battleIndex = index;
  G.map = CAMPAIGN[index];
  G.screen = 'battle';
  G.paused = false;
  G.help = false;
  G.mode = 'normal';
  G.anim = null;
  G.pendingEnemy = 0;
  G.pendingEnd = 0;
  G.pendingOutcome = 0;
  G.floaters = [];
  G.particles = [];
  G.projectiles = [];

  // Keepers carry their wounds (and boons) between battles; a fallen
  // keeper's lantern is relit at 40% — the campaign only ends if all fall.
  G.party.forEach((unit, i) => {
    const [x, y] = G.map.partySpawns[i];
    unit.x = x; unit.y = y; unit.drawX = x; unit.drawY = y;
    if (unit.dead || unit.hp <= 0) {
      unit.dead = false;
      unit.hp = Math.ceil(unit.maxHp * 0.4);
      addLog(`${unit.name}'s lantern is relit — back at ${unit.hp} HP.`, 'heal');
    } else if (index > 0) {
      unit.hp = Math.min(unit.maxHp, unit.hp + Math.ceil(unit.maxHp * 0.5));
    }
    unit.statuses = {};
    unit.guard = 0;
    unit.taunting = false;
    unit.cooldown = 0;
    unit.acted = false;
  });

  const enemies = G.map.enemySpawns.map((s) => makeUnit(s.cls, null, s.x, s.y));
  G.units = [...G.party, ...enemies];
  G.round = 1;
  addLog(`— ${G.map.title} —`, 'banner');
  addLog(G.map.intro, 'info');
  addLog(`Objective: ${G.map.objective}.`, 'objective');
  showBanner(G.map.title, G.map.objective);
  beginRound();
}

function beginRound() {
  for (const u of G.units) u.acted = false;
  G.order = buildInitiative(G.units, G.rng);
  G.orderIndex = 0;
  addLog(`Round ${G.round} — initiative: ${G.order.map((u) => (u.boss ? 'Revenant' : u.name.split(' ')[0])).join(' → ')}`, 'round');
  refreshIntents(G.map, G.units);
  const first = nextLivingIndex(G.order, 0);
  if (first === -1) return;
  G.orderIndex = first;
  beginActivation(G.order[first]);
}

function beginActivation(unit) {
  G.mode = 'normal';
  G.inspected = unit;
  G.cursor = { x: unit.x, y: unit.y };
  unit.guard = 0; // Aegis lasts until your own next activation
  unit.taunting = false;
  if (unit.cooldown > 0) unit.cooldown -= 1;
  unit.ap = 2;
  unit.attacked = false;
  unit.abilityUsed = false;
  unit.moved = false;
  G.undoSnapshot = { x: unit.x, y: unit.y, ap: unit.ap };
  G.stats.activations += 1;

  for (const event of tickStatuses(unit)) {
    addLog(event.text + '.', event.kind === 'burn' ? 'fire' : 'poison');
    addFloater(unit.x, unit.y - 0.4, `-${event.amount}`, event.kind === 'burn' ? '#ff8a4d' : '#a8d84d');
  }
  if (unit.dead) {
    onUnitDeath(unit, null);
    if (!checkOutcome()) advanceTrack();
    return;
  }

  if (unit.side === 'player') {
    addLog(`${unit.name} (${unit.className}) — 2 AP. Move, attack, ability, in any order.`, 'turn');
    if (!G.shotMode) sfx.playerTurn();
  } else {
    addLog(`${unit.name} stirs… (${unit.intent})`, 'enemy');
    if (!G.shotMode) sfx.enemyTurn();
    G.pendingEnemy = G.shotMode ? 0 : 0.6;
  }
  refreshIntents(G.map, G.units);
}

function advanceTrack() {
  const next = nextLivingIndex(G.order, G.orderIndex + 1);
  if (next === -1) {
    G.round += 1;
    beginRound();
  } else {
    G.orderIndex = next;
    beginActivation(G.order[next]);
  }
}

export function endActivation() {
  const unit = currentUnit();
  if (!unit || G.screen !== 'battle') return;
  const terrainEvent = endOfActivationTerrain(G.map, unit);
  if (terrainEvent) {
    addLog(terrainEvent.text + '.', terrainEvent.kind === 'hazard' ? 'fire' : 'heal');
    addFloater(unit.x, unit.y - 0.4,
      terrainEvent.kind === 'hazard' ? `-${terrainEvent.amount}` : `+${terrainEvent.amount}`,
      terrainEvent.kind === 'hazard' ? '#ff8a4d' : '#7fd08a');
    if (unit.dead) onUnitDeath(unit, null);
  }
  unit.acted = true;
  unit.ap = 0;
  G.mode = 'normal';
  if (checkOutcome()) return;
  advanceTrack();
}

function checkOutcome() {
  const outcome = battleOutcome(G.units);
  if (!outcome) return false;
  if (G.pendingOutcome > 0) return true;
  G.pendingOutcome = G.shotMode ? 0.01 : 0.9;
  G.outcome = outcome;
  return true;
}

function settleOutcome() {
  if (G.outcome === 'lost') {
    G.screen = 'defeat';
    if (!G.shotMode) sfx.defeat();
    addLog('Every lantern has gone out.', 'banner');
    return;
  }
  if (G.battleIndex >= CAMPAIGN.length - 1) {
    G.screen = 'victory';
    if (!G.shotMode) sfx.victory();
    addLog('The Revenant crumbles. The road north is lit again.', 'banner');
    return;
  }
  // Offer three distinct boons; the party picks one before marching on.
  const pool = BOONS.slice();
  G.boonChoices = [];
  for (let i = 0; i < 3; i++) {
    const pick = Math.floor(G.rng() * pool.length);
    G.boonChoices.push(pool.splice(pick, 1)[0]);
  }
  G.screen = 'boon';
  if (!G.shotMode) sfx.victory();
  addLog('Battle won. Choose a boon before the next march.', 'banner');
}

export function chooseBoon(index) {
  const boon = G.boonChoices[index];
  if (!boon || G.screen !== 'boon') return;
  boon.apply(G.party);
  addLog(`Boon chosen: ${boon.title} — ${boon.text}`, 'heal');
  if (!G.shotMode) sfx.heal();
  startBattle(G.battleIndex + 1);
}

function onUnitDeath(unit, killer) {
  burst(unit.x, unit.y, unit.color, 26, 3);
  addFloater(unit.x, unit.y - 0.5, '✝', '#ffd9a0', true);
  addLog(unit.boss
    ? '♛ The Ember Revenant is destroyed!'
    : `${unit.name} falls${killer ? ` to ${killer.name}` : ''}.`, 'death');
  if (unit.side === 'enemy') G.stats.kills += 1;
  if (!G.shotMode) sfx.death();
  G.shake = Math.max(G.shake, unit.boss ? 8 : 4);
}

// ---- movement ---------------------------------------------------------

export function moveTilesFor(unit) {
  const budget = unit.statuses.slow ? Math.max(2, unit.move - 2) : unit.move;
  return reachableTiles(G.map, G.units, unit, budget);
}

export function threatSet() {
  const sig = G.units.map((u) => `${u.id}:${u.x},${u.y},${u.dead ? 1 : 0}`).join('|');
  if (sig !== G.threatCache.sig) {
    G.threatCache = { sig, tiles: threatTiles(G.map, G.units) };
  }
  return G.threatCache.tiles;
}

export function doMove(unit, tile) {
  if (G.anim || unit.ap < 1) return false;
  const tiles = moveTilesFor(unit);
  const dest = tiles.get(key(tile.x, tile.y));
  if (!dest || (tile.x === unit.x && tile.y === unit.y)) return false;
  unit.ap -= 1;
  unit.moved = true;
  G.mode = 'normal';
  animateMove(unit, dest.path, () => {
    addLog(`${unit.name} moves to ${terrainAt(G.map, unit.x, unit.y).name}.`, 'move');
    refreshIntents(G.map, G.units);
    maybeAutoEnd(unit);
  });
  return true;
}

function animateMove(unit, path, onDone) {
  if (!path || path.length < 2) {
    if (path && path.length === 1) { unit.x = path[0].x; unit.y = path[0].y; }
    unit.drawX = unit.x; unit.drawY = unit.y;
    if (onDone) onDone();
    return;
  }
  const dest = path[path.length - 1];
  unit.x = dest.x; unit.y = dest.y; // logical position first; draw catches up
  G.anim = { kind: 'move', unit, path, seg: 0, t: 0, onDone };
  if (!G.shotMode) sfx.move();
}

export function undoMove() {
  const unit = currentUnit();
  if (!unit || unit.side !== 'player' || G.anim) return false;
  if (!unit.moved || unit.attacked || unit.abilityUsed || !G.undoSnapshot) {
    addLog('Nothing to undo — undo only rewinds a move before you act.', 'info');
    if (!G.shotMode) sfx.denied();
    return false;
  }
  unit.x = G.undoSnapshot.x;
  unit.y = G.undoSnapshot.y;
  unit.drawX = unit.x; unit.drawY = unit.y;
  unit.ap = G.undoSnapshot.ap;
  unit.moved = false;
  addLog(`${unit.name} thinks better of it and steps back.`, 'move');
  refreshIntents(G.map, G.units);
  return true;
}

// ---- attacks and abilities ---------------------------------------------

export function attackableTargets(unit) {
  return G.units.filter((u) =>
    !u.dead && u.side !== unit.side &&
    canAttackFrom(G.map, G.units, unit, unit.x, unit.y, u));
}

export function doAttack(attacker, target) {
  if (G.anim || attacker.ap < 1 || attacker.attacked) return false;
  if (!canAttackFrom(G.map, G.units, attacker, attacker.x, attacker.y, target)) return false;
  attacker.ap -= 1;
  attacker.attacked = true;
  G.mode = 'normal';
  const ranged = manhattan(attacker.x, attacker.y, target.x, target.y) > 1;
  if (!G.shotMode) (ranged ? sfx.bow() : sfx.swing());
  G.anim = {
    kind: 'attack', attacker, target, t: 0, dur: ranged ? 0.42 : 0.34, resolved: false,
    onDone: () => { refreshIntents(G.map, G.units); maybeAutoEnd(attacker); },
  };
  if (ranged) {
    G.projectiles.push({
      x0: attacker.x, y0: attacker.y - 0.25, x1: target.x, y1: target.y - 0.25,
      t: 0, dur: 0.42, color: attacker.color,
    });
  }
  return true;
}

function resolveAttackAnim(anim) {
  const { attacker, target } = anim;
  const event = resolveAttack(G.map, attacker, target, G.rng);
  const f = event.forecast;
  if (!event.hit) {
    addFloater(target.x, target.y - 0.5, 'MISS', '#cfd8dc');
    addLog(`${attacker.name} attacks ${target.name} — rolled ${event.roll} vs ${f.hit}%: miss${f.notes.length ? ` (${f.notes.join(', ')})` : ''}.`, 'miss');
    if (!G.shotMode) sfx.miss();
    return;
  }
  if (attacker.side === 'player') G.stats.damageDealt += event.damage;
  addFloater(target.x, target.y - 0.5, `-${event.damage}${event.crit ? ' CRIT' : ''}`,
    event.crit ? '#ffd54d' : '#ffffff', event.crit);
  burst(target.x, target.y - 0.2, target.color, event.crit ? 22 : 12, 2.2);
  addLog(`${attacker.name} hits ${target.name} for ${event.damage}${event.crit ? ' (critical!)' : ''}` +
    `${event.applied.length ? ` — ${event.applied.join(', ')} applied` : ''}` +
    `${f.notes.length ? ` [${f.notes.join(', ')}]` : ''}. ${target.name}: ${Math.max(0, target.hp)}/${target.maxHp} HP.`,
    attacker.side === 'player' ? 'hit' : 'hurt');
  if (!G.shotMode) (event.crit ? sfx.crit() : sfx.hit());
  G.shake = Math.max(G.shake, event.crit ? 5 : 2.5);

  if (target.dead) { onUnitDeath(target, attacker); checkOutcome(); return; }

  // Shoves: the brute's maul and the tidecaller's bolt push one tile.
  if (attacker.cls === 'brute' || attacker.cls === 'tidecaller') {
    const dx = Math.sign(target.x - attacker.x);
    const dy = Math.sign(target.y - attacker.y);
    const px = target.x + (Math.abs(target.x - attacker.x) >= Math.abs(target.y - attacker.y) ? dx : 0);
    const py = target.y + (Math.abs(target.x - attacker.x) >= Math.abs(target.y - attacker.y) ? 0 : dy);
    const t = terrainAt(G.map, px, py);
    if (t && t.moveCost !== Infinity && !unitAt(G.units, px, py)) {
      target.x = px; target.y = py;
      addFloater(px, py - 0.5, 'shoved!', '#cfd8dc');
      addLog(`${target.name} is shoved onto ${t.name}.`, 'move');
    }
  }
}

export function abilityReady(unit) {
  return !!unit.ability && unit.cooldown <= 0 && !unit.abilityUsed && unit.ap >= 1;
}

export function doAbility(unit, tile) {
  if (G.anim || !abilityReady(unit)) return false;
  const ability = ABILITIES[unit.ability];
  if (!ability) return false;

  if (ability.target === 'self') {
    unit.ap -= 1; unit.abilityUsed = true; unit.cooldown = ability.cooldown;
    unit.guard = 3; unit.taunting = true;
    const guarded = [unit.name];
    for (const ally of G.units) {
      if (!ally.dead && ally.side === unit.side && ally !== unit &&
          manhattan(unit.x, unit.y, ally.x, ally.y) === 1) {
        ally.guard = Math.max(ally.guard, 3);
        guarded.push(ally.name);
      }
    }
    burst(unit.x, unit.y, '#e8b34b', 20, 1.8);
    addFloater(unit.x, unit.y - 0.6, '⛨ AEGIS', '#e8b34b', true);
    addLog(`${unit.name} raises the Aegis — ${guarded.join(', ')} gain +3 armour; enemies will favour ${unit.name}.`, 'heal');
    if (!G.shotMode) sfx.shield();
    G.mode = 'normal';
    maybeAutoEnd(unit);
    return true;
  }

  if (!tile) return false;

  if (ability.target === 'ally') {
    const target = unitAt(G.units, tile.x, tile.y);
    if (!target || target.side !== unit.side) return false;
    if (manhattan(unit.x, unit.y, target.x, target.y) > 3) return false;
    unit.ap -= 1; unit.abilityUsed = true; unit.cooldown = ability.cooldown;
    const healed = applyHealing(target, unit.side === 'player' ? 14 : 10);
    const cleansed = cleanse(target);
    burst(target.x, target.y - 0.2, '#7fd08a', 18, 1.6);
    addFloater(target.x, target.y - 0.6, `+${healed}`, '#7fd08a', true);
    addLog(`${unit.name} mends ${target.name} for ${healed}${cleansed.length ? ` and cleanses ${cleansed.join(', ')}` : ''}.`, 'heal');
    if (!G.shotMode) sfx.heal();
    G.mode = 'normal';
    maybeAutoEnd(unit);
    return true;
  }

  if (ability.target === 'line') {
    const dx = Math.sign(tile.x - unit.x);
    const dy = Math.sign(tile.y - unit.y);
    if ((dx === 0) === (dy === 0)) return false; // must be a straight line
    if (tile.x !== unit.x && tile.y !== unit.y) return false;
    unit.ap -= 1; unit.abilityUsed = true; unit.cooldown = ability.cooldown;
    const tiles = lineTiles(G.map, unit, dx, dy, 5);
    G.projectiles.push({
      x0: unit.x, y0: unit.y - 0.25,
      x1: tiles.length ? tiles[tiles.length - 1].x : unit.x,
      y1: tiles.length ? tiles[tiles.length - 1].y - 0.25 : unit.y,
      t: 0, dur: 0.35, color: '#b9f6ca',
    });
    let hits = 0;
    for (const t of tiles) {
      const victim = unitAt(G.units, t.x, t.y);
      if (victim && victim.side !== unit.side) {
        const dmg = flatDamage(victim, 8);
        hits += 1;
        if (unit.side === 'player') G.stats.damageDealt += dmg;
        addFloater(victim.x, victim.y - 0.5, `-${dmg}`, '#b9f6ca');
        addLog(`Piercing Volley spears ${victim.name} for ${dmg} (cover ignored).`, 'hit');
        if (victim.dead) onUnitDeath(victim, unit);
      }
    }
    if (!hits) addLog(`${unit.name}'s Piercing Volley finds only empty air.`, 'miss');
    if (!G.shotMode) sfx.bow();
    G.mode = 'normal';
    checkOutcome();
    maybeAutoEnd(unit);
    return true;
  }

  if (ability.target === 'tile') {
    const range = unit.boss ? 4 : 3;
    if (manhattan(unit.x, unit.y, tile.x, tile.y) > range) return false;
    unit.ap -= 1; unit.abilityUsed = true; unit.cooldown = ability.cooldown;
    const raw = unit.boss ? 8 : 7;
    burst(tile.x, tile.y, '#ff8a4d', 34, 3.2);
    G.shake = Math.max(G.shake, 5);
    addFloater(tile.x, tile.y - 0.7, unit.boss ? '♛ CINDER NOVA' : '✸ EMBER NOVA', '#ffab7a', true);
    for (const t of blastTiles(tile.x, tile.y)) {
      const victim = unitAt(G.units, t.x, t.y);
      if (victim && victim !== unit) {
        const dmg = flatDamage(victim, raw);
        if (!victim.dead) victim.statuses.burn = Math.max(victim.statuses.burn || 0, 2);
        if (unit.side === 'player' && victim.side === 'enemy') G.stats.damageDealt += dmg;
        addFloater(victim.x, victim.y - 0.5, `-${dmg}`, '#ffab7a');
        addLog(`${ability.name} catches ${victim.name} for ${dmg} fire damage and Burn.`, 'fire');
        if (victim.dead) onUnitDeath(victim, unit);
      }
    }
    if (!G.shotMode) sfx.fire();
    G.mode = 'normal';
    checkOutcome();
    maybeAutoEnd(unit);
    return true;
  }
  return false;
}

function maybeAutoEnd(unit) {
  if (G.screen !== 'battle' || G.pendingOutcome > 0) return;
  // Enemies take one move + one action, then yield the track.
  if (unit === currentUnit() && (unit.ap <= 0 || unit.side === 'enemy')) G.pendingEnd = 0.45;
}

// ---- enemy execution ----------------------------------------------------

function executeEnemyPlan(unit) {
  const plan = planEnemyActivation(G.map, G.units, unit);
  const doAction = () => {
    if (unit.dead || G.screen !== 'battle') return;
    const action = plan.action;
    if (action.kind === 'attack' && !action.target.dead) {
      if (!doAttack(unit, action.target)) G.pendingEnd = 0.3;
    } else if (action.kind === 'heal' && !action.target.dead) {
      if (!doAbility(unit, { x: action.target.x, y: action.target.y })) G.pendingEnd = 0.3;
      else G.pendingEnd = 0.55;
    } else if (action.kind === 'nova') {
      if (!doAbility(unit, action.tile)) G.pendingEnd = 0.3;
      else G.pendingEnd = 0.55;
    } else {
      addLog(`${unit.name} waits, watching.`, 'enemy');
      G.pendingEnd = 0.35;
    }
  };
  if (plan.moveTo && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y) && unit.ap >= 1) {
    unit.ap -= 1;
    unit.moved = true;
    animateMove(unit, plan.path, doAction);
  } else {
    doAction();
  }
}

// ---- per-frame update ----------------------------------------------------

export function updateGame(dt) {
  G.time += dt;
  if (G.banner) {
    G.banner.t += dt;
    if (G.banner.t > G.banner.life) G.banner = null;
  }
  G.shake = Math.max(0, G.shake - dt * 22);
  for (const u of G.units) u.flash = Math.max(0, u.flash - dt * 3.2);

  G.floaters = G.floaters.filter((f) => (f.t += dt) < f.life);
  G.particles = G.particles.filter((p) => {
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt;
    return p.t < p.life;
  });
  G.projectiles = G.projectiles.filter((p) => (p.t += dt) < p.dur);

  if (G.anim) {
    const anim = G.anim;
    if (anim.kind === 'move') {
      anim.t += dt * 5.2; // tiles per second along the path
      const path = anim.path;
      const seg = Math.min(path.length - 2, Math.floor(anim.t));
      const frac = Math.min(1, anim.t - seg);
      const a = path[seg], b = path[seg + 1];
      if (a && b) {
        anim.unit.drawX = a.x + (b.x - a.x) * frac;
        anim.unit.drawY = a.y + (b.y - a.y) * frac;
      }
      if (anim.t >= path.length - 1) {
        anim.unit.drawX = anim.unit.x;
        anim.unit.drawY = anim.unit.y;
        G.anim = null;
        if (anim.onDone) anim.onDone();
      }
    } else if (anim.kind === 'attack') {
      anim.t += dt;
      if (!anim.resolved && anim.t >= anim.dur * 0.55) {
        anim.resolved = true;
        resolveAttackAnim(anim);
      }
      if (anim.t >= anim.dur) {
        G.anim = null;
        if (anim.onDone) anim.onDone();
      }
    }
  }

  if (G.screen === 'battle' && !G.paused && !G.help) {
    if (G.pendingOutcome > 0) {
      G.pendingOutcome -= dt;
      if (G.pendingOutcome <= 0) settleOutcome();
    } else if (!G.anim) {
      if (G.pendingEnemy > 0) {
        G.pendingEnemy -= dt;
        if (G.pendingEnemy <= 0) {
          const unit = currentUnit();
          if (unit && unit.side === 'enemy' && !unit.dead) executeEnemyPlan(unit);
        }
      } else if (G.pendingEnd > 0) {
        G.pendingEnd -= dt;
        if (G.pendingEnd <= 0) endActivation();
      }
    }
  }
}

export { ABILITIES };
