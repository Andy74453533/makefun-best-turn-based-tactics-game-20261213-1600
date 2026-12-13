// enemy-ai.js — how the dead decide.
//
// Each enemy scores every tile it can reach against every keeper it could
// hit from there, using the same forecast the player sees. It prefers
// kills, then expected damage, then good ground (forest, high ground),
// and it avoids ending on ember beds. Class flavour bends the scoring:
// skitters hunt the weakest, spitters keep their distance, the acolyte
// heals, and the Revenant looks for a clump to burn. The chosen plan is
// also what the intent panel telegraphs before the enemy acts.

import { terrainAt } from './terrain-and-maps.js';
import { reachableTiles, canAttackFrom, manhattan, blastTiles, unitAt } from './pathfinding.js';
import { forecastAttack } from './combat-resolution.js';

function groundScore(map, unit, x, y) {
  const t = terrainAt(map, x, y);
  if (!t) return -50;
  let score = 0;
  if (t.id === 'forest') score += 6; // cover is worth having
  if (t.high && unit.range > 1) score += 7;
  if (t.hazard) score -= 26; // even the dead dislike standing in fire
  if (t.id === 'marsh') score -= 2;
  return score;
}

function targetScore(enemy, target, forecast) {
  let score = forecast.expected * 10;
  if (forecast.lethal) score += 90; // a certain kill is always taken
  else if (forecast.likelyKill) score += 45;
  score += (1 - target.hp / target.maxHp) * 18; // finish the wounded
  if (target.taunting) score += 55; // the Warden's Aegis draws attacks
  if (enemy.cls === 'skitter') score += (30 - target.hp) * 1.2; // hunt the weak
  if (target.cls === 'tidecaller') score += 8; // kill the healer, eventually
  if (target.cls === 'pyromancer') score += 5;
  return score;
}

// Plan one enemy activation: { moveTo, path, action } where action is
// { kind: 'attack'|'heal'|'nova'|'wait', target?, tile? }.
export function planEnemyActivation(map, units, enemy) {
  const players = units.filter((u) => !u.dead && u.side === 'player');
  const allies = units.filter((u) => !u.dead && u.side === 'enemy' && u !== enemy);
  if (!players.length) return { moveTo: null, path: null, action: { kind: 'wait' } };

  // The acolyte mends first, fights second.
  if (enemy.cls === 'acolyte' && enemy.cooldown <= 0) {
    const wounded = allies
      .filter((a) => a.hp < a.maxHp * 0.65)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) {
      const stops = reachableTiles(map, units, enemy);
      let best = null;
      for (const stop of stops.values()) {
        if (manhattan(stop.x, stop.y, wounded.x, wounded.y) <= 3) {
          const score = groundScore(map, enemy, stop.x, stop.y) - stop.cost;
          if (!best || score > best.score) best = { stop, score };
        }
      }
      if (best) {
        return {
          moveTo: { x: best.stop.x, y: best.stop.y },
          path: best.stop.path,
          action: { kind: 'heal', target: wounded },
          intent: `✚ mend ${wounded.name}`,
        };
      }
    }
  }

  // The Revenant burns clumps: any plus-shape catching 2+ keepers.
  if (enemy.boss && enemy.cooldown <= 0) {
    let bestBlast = null;
    for (const p of players) {
      if (manhattan(enemy.x, enemy.y, p.x, p.y) > 4) continue;
      const caught = blastTiles(p.x, p.y)
        .map((t) => unitAt(units, t.x, t.y))
        .filter((u) => u && u.side === 'player');
      if (caught.length >= 2 && (!bestBlast || caught.length > bestBlast.caught.length)) {
        bestBlast = { tile: { x: p.x, y: p.y }, caught };
      }
    }
    if (bestBlast) {
      return {
        moveTo: null, path: null,
        action: { kind: 'nova', tile: bestBlast.tile },
        intent: `♛ Cinder Nova on ${bestBlast.caught.map((u) => u.name).join(' + ')}`,
      };
    }
  }

  // Everyone else: best (tile, target) pair by expected value.
  const stops = reachableTiles(map, units, enemy);
  stops.set(enemy.x + ',' + enemy.y, { x: enemy.x, y: enemy.y, cost: 0, path: [{ x: enemy.x, y: enemy.y }] });
  let best = null;
  for (const stop of stops.values()) {
    const ground = groundScore(map, enemy, stop.x, stop.y);
    for (const target of players) {
      if (!canAttackFrom(map, units, enemy, stop.x, stop.y, target)) continue;
      const forecast = forecastAttack(map, enemy, target, stop.x, stop.y);
      let score = targetScore(enemy, target, forecast) + ground - stop.cost * 0.6;
      if (enemy.cls === 'spitter') {
        // Spitters hate being adjacent to anyone who can hit back.
        const nearest = Math.min(...players.map((p) => manhattan(stop.x, stop.y, p.x, p.y)));
        if (nearest <= 1) score -= 30;
        if (nearest === 3) score += 6;
      }
      if (!best || score > best.score) best = { stop, target, forecast, score };
    }
  }
  if (best) {
    return {
      moveTo: { x: best.stop.x, y: best.stop.y },
      path: best.stop.path,
      action: { kind: 'attack', target: best.target },
      intent: `⚔ strike ${best.target.name} (${best.forecast.hit}%)`,
    };
  }

  // Nobody in reach: advance toward the nearest keeper, preferring
  // ground that sets up next round's attack.
  const focus = players.slice().sort((a, b) =>
    manhattan(enemy.x, enemy.y, a.x, a.y) - manhattan(enemy.x, enemy.y, b.x, b.y))[0];
  let bestAdvance = null;
  for (const stop of stops.values()) {
    const d = manhattan(stop.x, stop.y, focus.x, focus.y);
    const score = -d * 10 + groundScore(map, enemy, stop.x, stop.y) - stop.cost * 0.4;
    if (!bestAdvance || score > bestAdvance.score) bestAdvance = { stop, score };
  }
  return {
    moveTo: { x: bestAdvance.stop.x, y: bestAdvance.stop.y },
    path: bestAdvance.stop.path,
    action: { kind: 'wait' },
    intent: `➤ advance on ${focus.name}`,
  };
}

// Refresh every enemy's telegraphed intent without moving anyone.
export function refreshIntents(map, units) {
  for (const enemy of units) {
    if (enemy.dead || enemy.side !== 'enemy') continue;
    try {
      enemy.intent = planEnemyActivation(map, units, enemy).intent || 'waiting';
    } catch {
      enemy.intent = 'waiting';
    }
  }
}
