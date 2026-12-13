// combat-resolution.js — hit chances, damage, statuses, and the preview
// the player reads before committing to a shot.
//
// The design rule here: no surprises without a reason. Every attack shows
// its hit chance, its damage range and *why* — cover, high ground, range
// falloff — before you click, and the combat log repeats the reason after
// the roll, hit or miss. Positioning matters because these numbers move.

import { terrainAt } from './terrain-and-maps.js';
import { manhattan } from './pathfinding.js';

// A full forecast for attacker -> target from a given tile. Pure: it
// changes nothing, so the HUD, the AI and the real resolution all read
// the same numbers.
export function forecastAttack(map, attacker, target, fromX = attacker.x, fromY = attacker.y) {
  const dist = manhattan(fromX, fromY, target.x, target.y);
  const ranged = dist > 1;
  const fromTerrain = terrainAt(map, fromX, fromY);
  const targetTerrain = terrainAt(map, target.x, target.y);
  const notes = [];

  let hit = ranged ? 86 : 92;
  if (ranged && dist > 2) {
    const falloff = (dist - 2) * 6;
    hit -= falloff;
    notes.push(`range −${falloff}%`);
  }
  if (ranged && targetTerrain && targetTerrain.cover) {
    hit -= targetTerrain.cover;
    notes.push(`charwood cover −${targetTerrain.cover}%`);
  }
  if (fromTerrain && fromTerrain.high && ranged) {
    hit += 10;
    notes.push('high ground +10%');
  }
  if (targetTerrain && targetTerrain.high && ranged && !(fromTerrain && fromTerrain.high)) {
    hit -= 10;
    notes.push('target above −10%');
  }
  if (attacker.statuses.slow) {
    hit -= 10;
    notes.push('slowed −10%');
  }
  hit = Math.max(40, Math.min(98, hit));

  let base = attacker.atk;
  if (attacker.boss && attacker.hp <= attacker.maxHp / 2) {
    base += 2;
    notes.push('enraged +2');
  }
  if (fromTerrain && fromTerrain.high && ranged) {
    base += 2;
    notes.push('high ground +2 dmg');
  }
  const coverArmor = ranged && targetTerrain ? (targetTerrain.armorBonus || 0) : 0;
  if (coverArmor) notes.push(`cover absorbs ${coverArmor}`);
  const armor = target.armor + (target.guard || 0) + coverArmor;
  const dmgMin = Math.max(1, base - 1 - armor);
  const dmgMax = Math.max(1, base + 2 - armor);
  const crit = attacker.crit;
  const critMax = Math.max(1, Math.round((base + 2) * 1.5) - armor);
  const expected = (hit / 100) * ((dmgMin + dmgMax) / 2) * (1 + crit / 200);

  return {
    hit, dmgMin, dmgMax, crit, critMax, dist, ranged, notes, expected,
    lethal: dmgMin >= target.hp,
    likelyKill: expected >= target.hp,
  };
}

// Resolve one attack. Returns an event describing everything that
// happened so the caller can animate, log and play sound for it.
export function resolveAttack(map, attacker, target, rng) {
  const f = forecastAttack(map, attacker, target);
  const roll = Math.floor(rng() * 100) + 1;
  const event = {
    attacker, target, forecast: f, roll,
    hit: roll <= f.hit, crit: false, damage: 0, killed: false, applied: [],
  };
  if (!event.hit) return event;

  event.crit = rng() * 100 < f.crit;
  const spread = f.dmgMin + Math.floor(rng() * (f.dmgMax - f.dmgMin + 1));
  event.damage = event.crit
    ? Math.max(spread + 2, Math.round(spread * 1.5))
    : spread;
  applyDamage(target, event.damage);
  event.killed = target.dead;

  // Signature riders: venom, knockback, the tidecaller's shove.
  if (!target.dead) {
    if (attacker.cls === 'skitter' || attacker.cls === 'spitter') {
      target.statuses.poison = Math.max(target.statuses.poison || 0, 2);
      event.applied.push('Poison');
    }
    if (attacker.cls === 'pyromancer' && rng() < 0.45) {
      target.statuses.burn = Math.max(target.statuses.burn || 0, 2);
      event.applied.push('Burn');
    }
  }
  return event;
}

export function applyDamage(unit, amount) {
  unit.hp = Math.max(0, unit.hp - amount);
  unit.flash = 1;
  if (unit.hp <= 0) unit.dead = true;
  return unit.dead;
}

export function applyHealing(unit, amount) {
  const before = unit.hp;
  unit.hp = Math.min(unit.maxHp, unit.hp + amount);
  return unit.hp - before;
}

// Flat ability damage (novas, piercing shots) ignores hit rolls but
// still respects armour, so the brute shrugs off what kills a skitter.
export function flatDamage(target, raw, { ignoreArmor = false } = {}) {
  const amount = Math.max(1, raw - (ignoreArmor ? 0 : target.armor + (target.guard || 0)));
  applyDamage(target, amount);
  return amount;
}

// Start-of-activation status ticks. Burn and poison bite before the unit
// can act; slow quietly shrinks its movement. Returns log-ready events.
export function tickStatuses(unit) {
  const events = [];
  if (unit.statuses.burn) {
    applyDamage(unit, 3);
    events.push({ unit, kind: 'burn', amount: 3, text: `${unit.name} burns for 3` });
    unit.statuses.burn -= 1;
    if (unit.statuses.burn <= 0) delete unit.statuses.burn;
  }
  if (!unit.dead && unit.statuses.poison) {
    applyDamage(unit, 2);
    events.push({ unit, kind: 'poison', amount: 2, text: `${unit.name} suffers 2 poison` });
    unit.statuses.poison -= 1;
    if (unit.statuses.poison <= 0) delete unit.statuses.poison;
  }
  if (unit.statuses.slow) {
    unit.statuses.slow -= 1;
    if (unit.statuses.slow <= 0) delete unit.statuses.slow;
  }
  return events;
}

export function cleanse(unit) {
  const removed = Object.keys(unit.statuses);
  unit.statuses = {};
  return removed;
}

// Terrain that acts on whoever ends an activation standing on it.
export function endOfActivationTerrain(map, unit) {
  const t = terrainAt(map, unit.x, unit.y);
  if (!t || unit.dead) return null;
  if (t.hazard) {
    applyDamage(unit, t.hazard);
    if (!unit.dead) unit.statuses.burn = Math.max(unit.statuses.burn || 0, 1);
    return { kind: 'hazard', amount: t.hazard, text: `${unit.name} ends on live coals — ${t.hazard} fire damage` };
  }
  if (t.shrine && unit.hp < unit.maxHp) {
    const healed = applyHealing(unit, t.shrine);
    const removed = Object.keys(unit.statuses)[0];
    if (removed) delete unit.statuses[removed];
    return { kind: 'shrine', amount: healed, text: `The shrine mends ${unit.name} for ${healed}` };
  }
  return null;
}
