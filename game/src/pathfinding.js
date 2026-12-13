// pathfinding.js — movement ranges, paths, line of sight, threat tiles.
//
// Movement is Dijkstra over terrain costs (forest and marsh cost 2, walls
// are impassable, occupied tiles block). The same flood fill powers three
// things the player sees: the blue move overlay, the hover path preview,
// and the red threat tiles showing everywhere an enemy could strike next.

import { COLS, ROWS, terrainAt } from './terrain-and-maps.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function unitAt(units, x, y) {
  return units.find((u) => !u.dead && u.x === x && u.y === y) || null;
}

// Every tile `unit` can reach within its movement budget, with the cost
// and the path. Allies can be passed through but not stopped on; enemies
// block entirely — slipping past a husk should cost you something.
export function reachableTiles(map, units, unit, budget = unit.move) {
  const dist = new Map();
  const prev = new Map();
  const start = key(unit.x, unit.y);
  dist.set(start, 0);
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, x, y] = queue.shift();
    if (cost > dist.get(key(x, y))) continue;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(map, nx, ny);
      if (!terrain || terrain.moveCost === Infinity) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const next = cost + terrain.moveCost;
      if (next > budget) continue;
      const k = key(nx, ny);
      if (next < (dist.get(k) ?? Infinity)) {
        dist.set(k, next);
        prev.set(k, key(x, y));
        queue.push([next, nx, ny]);
      }
    }
  }
  const tiles = new Map();
  for (const [k, cost] of dist) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(units, x, y);
    if (occupant && occupant !== unit) continue; // can pass, cannot stop
    tiles.set(k, { x, y, cost, path: buildPath(prev, start, k) });
  }
  return tiles;
}

function buildPath(prev, start, end) {
  const path = [];
  let k = end;
  while (k && k !== start) {
    const [x, y] = k.split(',').map(Number);
    path.unshift({ x, y });
    k = prev.get(k);
  }
  const [sx, sy] = start.split(',').map(Number);
  path.unshift({ x: sx, y: sy });
  return path;
}

// Bresenham line between tile centres; walls (and only walls) block it.
// Forest gives cover instead of blocking, which keeps archers useful.
export function hasLineOfSight(map, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === bx && y === by) return true;
    if (!(x === ax && y === ay)) {
      const t = terrainAt(map, x, y);
      if (t && t.blocksSight) return false;
    }
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return true;
}

// Effective attack range from a tile: high ground stretches ranged weapons.
export function effectiveRange(map, unit, x = unit.x, y = unit.y) {
  const t = terrainAt(map, x, y);
  const bonus = t && t.high && unit.range > 1 ? 1 : 0;
  return unit.range + bonus;
}

export function canAttackFrom(map, units, attacker, ax, ay, target) {
  const d = manhattan(ax, ay, target.x, target.y);
  if (d < attacker.minRange || d > effectiveRange(map, attacker, ax, ay)) return false;
  if (d > 1 && !hasLineOfSight(map, ax, ay, target.x, target.y)) return false;
  return true;
}

// Tiles a unit threatens from where it stands (its attack diamond).
export function attackDiamond(map, unit, x = unit.x, y = unit.y) {
  const range = effectiveRange(map, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= unit.minRange && d <= range) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

// The red wash: every tile any living enemy could attack on its next
// activation — move range first, then weapon range from each stop.
// This is the single most useful overlay in the game; positioning is
// only a real choice when you can see what it costs.
export function threatTiles(map, units) {
  const threatened = new Set();
  for (const enemy of units) {
    if (enemy.dead || enemy.side !== 'enemy') continue;
    const stops = reachableTiles(map, units, enemy, enemy.move);
    // The enemy might also stay put and shoot from where it stands.
    stops.set(key(enemy.x, enemy.y), { x: enemy.x, y: enemy.y });
    for (const stop of stops.values()) {
      for (const t of attackDiamond(map, enemy, stop.x, stop.y)) {
        threatened.add(key(t.x, t.y));
      }
    }
  }
  return threatened;
}

// Straight-line tiles for the Ranger's Piercing Volley, in the four
// cardinal directions, stopping at walls.
export function lineTiles(map, unit, dirX, dirY, length = 5) {
  const tiles = [];
  for (let i = 1; i <= length; i++) {
    const x = unit.x + dirX * i, y = unit.y + dirY * i;
    if (!inBounds(x, y)) break;
    const t = terrainAt(map, x, y);
    if (t && t.blocksSight) break;
    tiles.push({ x, y });
  }
  return tiles;
}

// Plus-shaped blast used by Ember Nova and the Revenant's Cinder Nova.
export function blastTiles(cx, cy) {
  return [
    { x: cx, y: cy },
    { x: cx + 1, y: cy }, { x: cx - 1, y: cy },
    { x: cx, y: cy + 1 }, { x: cx, y: cy - 1 },
  ].filter((t) => inBounds(t.x, t.y));
}
