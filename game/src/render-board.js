// render-board.js — drawing the ground and everything written on it:
// terrain, movement range, attack range, threat tiles, hover path,
// ability blast previews and the keyboard cursor. Overlays are drawn
// translucent and edged, never as solid slabs, so the board and the
// units on it stay readable underneath — a range overlay that hides
// the game it explains is worse than none.

import { COLS, ROWS, terrainAt, terrainCharAt, tileHash } from './terrain-and-maps.js';
import { G, currentUnit, moveTilesFor, threatSet, attackableTargets } from './game-state.js';
import { key, manhattan, blastTiles, lineTiles, attackDiamond } from './pathfinding.js';

export const LAYOUT = {
  W: 1280, H: 800,
  boardX: 24, boardY: 108, tile: 64,
  panelX: 744, panelW: 512,
};

export function tileCenter(x, y) {
  return {
    px: LAYOUT.boardX + (x + 0.5) * LAYOUT.tile,
    py: LAYOUT.boardY + (y + 0.5) * LAYOUT.tile,
  };
}

export function tileRect(x, y) {
  return {
    px: LAYOUT.boardX + x * LAYOUT.tile,
    py: LAYOUT.boardY + y * LAYOUT.tile,
    size: LAYOUT.tile,
  };
}

const TERRAIN_FILL = {
  plain: ['#4a4234', '#443c30'],
  road: ['#6b5b45', '#63543f'],
  forest: ['#2e4a2c', '#2a4428'],
  high: ['#7a6a4d', '#726244'],
  marsh: ['#33504e', '#2e4947'],
  wall: ['#3a363d', '#353138'],
  ember: ['#4d2417', '#462015'],
  shrine: ['#5c4d2c', '#554728'],
};

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export { rounded };

function drawTerrainTile(ctx, x, y) {
  const { px, py, size } = tileRect(x, y);
  const ch = terrainCharAt(G.map, x, y);
  const terrain = terrainAt(G.map, x, y);
  const fills = TERRAIN_FILL[terrain.id] || TERRAIN_FILL.plain;
  ctx.fillStyle = fills[(x + y) % 2];
  ctx.fillRect(px, py, size, size);

  // Stable speckle texture — same every frame, no image assets.
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + tileHash(x, y, i) * (size - 12);
    const sy = py + 6 + tileHash(y, x, i + 9) * (size - 12);
    ctx.fillRect(sx, sy, 3, 2);
  }
  ctx.fillStyle = 'rgba(255,240,210,0.07)';
  for (let i = 0; i < 3; i++) {
    const sx = px + 8 + tileHash(x, y, i + 20) * (size - 16);
    const sy = py + 8 + tileHash(y, x, i + 30) * (size - 16);
    ctx.fillRect(sx, sy, 4, 2);
  }

  const cx = px + size / 2, cy = py + size / 2;
  if (terrain.id === 'forest') {
    // Three charred pines: dark cones with ember-lit tips.
    for (const [ox, oy, s] of [[-14, 6, 1], [12, 2, 0.85], [0, -12, 0.7]]) {
      ctx.fillStyle = '#1d3320';
      ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy - 20 * s);
      ctx.lineTo(cx + ox - 11 * s, cy + oy + 12 * s);
      ctx.lineTo(cx + ox + 11 * s, cy + oy + 12 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(cx + ox - 2, cy + oy + 10 * s, 4, 7 * s);
      ctx.fillStyle = 'rgba(255,150,70,0.8)';
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy - 20 * s, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (terrain.id === 'high') {
    ctx.strokeStyle = 'rgba(60,45,25,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 10, py + size - 14);
    ctx.lineTo(cx - 6, py + 16);
    ctx.lineTo(cx + 8, py + 30);
    ctx.lineTo(px + size - 10, py + size - 14);
    ctx.stroke();
    ctx.fillStyle = '#e8d9ae';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('▲', cx, py + 16);
  } else if (terrain.id === 'marsh') {
    ctx.strokeStyle = 'rgba(140,210,205,0.4)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 16;
      ctx.beginPath();
      for (let wx = px + 8; wx < px + size - 8; wx += 6) {
        const yy = wy + Math.sin((wx + G.time * 22 + i * 40) * 0.14) * 2;
        if (wx === px + 8) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (terrain.id === 'wall') {
    ctx.fillStyle = '#4a4550';
    ctx.fillRect(px + 4, py + 10, size - 8, size - 16);
    ctx.strokeStyle = '#2c2830';
    ctx.lineWidth = 2;
    for (let r = 0; r < 3; r++) {
      const wy = py + 10 + r * 16;
      ctx.strokeRect(px + 4, wy, size - 8, 16);
      const off = r % 2 ? 16 : 32;
      ctx.beginPath();
      ctx.moveTo(px + off, wy);
      ctx.lineTo(px + off, wy + 16);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,240,210,0.12)';
    ctx.fillRect(px + 4, py + 10, size - 8, 4);
  } else if (terrain.id === 'ember') {
    for (let i = 0; i < 7; i++) {
      const ex = px + 9 + tileHash(x, y, i + 40) * (size - 18);
      const ey = py + 9 + tileHash(y, x, i + 50) * (size - 18);
      const pulse = 0.55 + 0.45 * Math.sin(G.time * 3 + i * 1.7 + x);
      ctx.fillStyle = `rgba(255,${Math.floor(90 + pulse * 90)},40,${0.5 + pulse * 0.5})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.4 + pulse * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,110,50,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 3, py + 3, size - 6, size - 6);
  } else if (terrain.id === 'shrine') {
    // A little stone lantern, lit.
    ctx.fillStyle = '#8a7a5c';
    ctx.fillRect(cx - 3, cy + 2, 6, 18);
    ctx.fillRect(cx - 10, cy + 18, 20, 5);
    ctx.fillStyle = '#6b5c40';
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 8);
    ctx.lineTo(cx, cy - 20);
    ctx.lineTo(cx + 13, cy - 8);
    ctx.closePath();
    ctx.fill();
    const glow = 0.7 + 0.3 * Math.sin(G.time * 2.4 + x * 2);
    ctx.fillStyle = `rgba(255,205,110,${glow})`;
    ctx.fillRect(cx - 6, cy - 7, 12, 10);
    ctx.fillStyle = 'rgba(255,190,90,0.16)';
    ctx.beginPath();
    ctx.arc(cx, cy - 2, 24, 0, Math.PI * 2);
    ctx.fill();
  } else if (terrain.id === 'road') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 12 + tileHash(x, y, i + 60) * 40, py + 12 + i * 13, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void ch;
}

export function drawBoard(ctx) {
  const { boardX, boardY, tile } = LAYOUT;
  // Board frame and backdrop.
  ctx.fillStyle = '#241a12';
  rounded(ctx, boardX - 8, boardY - 8, COLS * tile + 16, ROWS * tile + 16, 10);
  ctx.fill();
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, x, y);
  }

  const unit = currentUnit();
  const playerTurn = unit && unit.side === 'player' && G.screen === 'battle' && !G.anim;

  // Threat wash first (under everything else): where the enemy can strike.
  if (G.showThreat && G.screen === 'battle') {
    ctx.fillStyle = 'rgba(255,70,50,0.13)';
    for (const k of threatSet()) {
      const [x, y] = k.split(',').map(Number);
      const { px, py, size } = tileRect(x, y);
      ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
    }
  }

  // Movement range: blue wash with a bright rim on the frontier.
  if (playerTurn && unit.ap >= 1 && G.mode === 'normal') {
    const tiles = moveTilesFor(unit);
    for (const t of tiles.values()) {
      if (t.x === unit.x && t.y === unit.y) continue;
      const { px, py, size } = tileRect(t.x, t.y);
      ctx.fillStyle = 'rgba(80,170,255,0.26)';
      ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
      ctx.strokeStyle = 'rgba(140,205,255,0.75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 2.5, py + 2.5, size - 5, size - 5);
    }
    // Attack diamond from the current tile, as a red outline only.
    if (!unit.attacked) {
      ctx.strokeStyle = 'rgba(255,90,70,0.55)';
      ctx.lineWidth = 2;
      for (const t of attackDiamond(G.map, unit)) {
        if (t.x === unit.x && t.y === unit.y) continue;
        const { px, py, size } = tileRect(t.x, t.y);
        ctx.strokeRect(px + 4.5, py + 4.5, size - 9, size - 9);
      }
      // Enemies actually hittable right now get corner brackets.
      for (const target of attackableTargets(unit)) {
        const { px, py, size } = tileRect(target.x, target.y);
        ctx.strokeStyle = '#ff5e4d';
        ctx.lineWidth = 3;
        const L = 13;
        for (const [cx, cy, sx, sy] of [[px + 3, py + 3, 1, 1], [px + size - 3, py + 3, -1, 1],
                                        [px + 3, py + size - 3, 1, -1], [px + size - 3, py + size - 3, -1, -1]]) {
          ctx.beginPath();
          ctx.moveTo(cx + sx * L, cy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx, cy + sy * L);
          ctx.stroke();
        }
      }
    }
  }

  // Ability targeting previews.
  if (playerTurn && G.mode === 'ability' && G.hover) {
    const ability = unit.ability;
    let preview = [];
    if (ability === 'nova') preview = blastTiles(G.hover.x, G.hover.y);
    else if (ability === 'piercing') {
      const dx = Math.sign(G.hover.x - unit.x);
      const dy = Math.sign(G.hover.y - unit.y);
      if ((dx === 0) !== (dy === 0) && (G.hover.x === unit.x || G.hover.y === unit.y)) {
        preview = lineTiles(G.map, unit, dx, dy, 5);
      }
    } else if (ability === 'mend') preview = [G.hover];
    for (const t of preview) {
      const { px, py, size } = tileRect(t.x, t.y);
      ctx.fillStyle = ability === 'mend' ? 'rgba(110,230,150,0.35)' : 'rgba(255,140,60,0.4)';
      ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
      ctx.strokeStyle = ability === 'mend' ? '#7fd08a' : '#ffab7a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px + 3, py + 3, size - 6, size - 6);
    }
  }

  // Hover path preview: dots along the exact route a click would take.
  if (playerTurn && G.hover && G.mode === 'normal' && unit.ap >= 1) {
    const dest = moveTilesFor(unit).get(key(G.hover.x, G.hover.y));
    if (dest && dest.path.length > 1) {
      ctx.fillStyle = '#dff2ff';
      for (const step of dest.path.slice(1)) {
        const { px, py } = tileCenter(step.x, step.y);
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      const end = tileCenter(G.hover.x, G.hover.y);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(end.px, end.py, 12 + Math.sin(G.time * 6) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Grid lines over everything, faint.
  ctx.strokeStyle = 'rgba(20,14,8,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= COLS; x++) {
    ctx.moveTo(boardX + x * tile + 0.5, boardY);
    ctx.lineTo(boardX + x * tile + 0.5, boardY + ROWS * tile);
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.moveTo(boardX, boardY + y * tile + 0.5);
    ctx.lineTo(boardX + COLS * tile, boardY + y * tile + 0.5);
  }
  ctx.stroke();

  // Hover + keyboard cursor.
  if (G.hover && G.screen === 'battle') {
    const { px, py, size } = tileRect(G.hover.x, G.hover.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1.5, py + 1.5, size - 3, size - 3);
  }
  if (G.screen === 'battle' && (!G.hover || manhattan(G.cursor.x, G.cursor.y, G.hover.x, G.hover.y) > 0)) {
    const { px, py, size } = tileRect(G.cursor.x, G.cursor.y);
    ctx.strokeStyle = 'rgba(255,213,110,0.8)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 5, py + 5, size - 10, size - 10);
    ctx.setLineDash([]);
  }
}
