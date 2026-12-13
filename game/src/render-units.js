// render-units.js — unit silhouettes, health, status, intent, effects.
//
// Every class is drawn from simple vector shapes but with a distinct
// silhouette: the Warden is a wall of shield, the Ranger a hooded bow,
// the Pyromancer a staff with a living flame, the Tidecaller an orb of
// water; husks claw, skitters sprawl on legs, spitters bulge, the brute
// looms, the acolyte hoods, and the Revenant wears its crown of coals.
// Team rings (cyan keepers, red dead), HP bars, status pips and enemy
// intent icons keep the board readable at a glance.

import { G, currentUnit } from './game-state.js';
import { LAYOUT, tileCenter } from './render-board.js';
import { statusList } from './unit-classes.js';

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// One unit's body, centred at (cx, cy) with feet near cy+22*scale.
export function drawUnitShape(ctx, unit, cx, cy, scale = 1) {
  const s = scale * (unit.boss ? 1.28 : unit.cls === 'brute' ? 1.16 : 1);
  const bob = Math.sin(G.time * 2.6 + unit.id * 1.7) * 1.6 * s;
  const y = cy + bob;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(s, s);
  if (unit.acted && unit.side === 'player') ctx.globalAlpha = 0.75;

  // Cloak / body mass.
  ctx.fillStyle = unit.cloak;
  ctx.beginPath();
  ctx.moveTo(-13, 22);
  ctx.quadraticCurveTo(-15, -4, -8, -14);
  ctx.lineTo(8, -14);
  ctx.quadraticCurveTo(15, -4, 13, 22);
  ctx.quadraticCurveTo(0, 27, -13, 22);
  ctx.closePath();
  ctx.fill();
  // Lit front panel in the class colour.
  ctx.fillStyle = unit.color;
  ctx.beginPath();
  ctx.moveTo(-6, 21);
  ctx.quadraticCurveTo(-7, -2, -4, -12);
  ctx.lineTo(4, -12);
  ctx.quadraticCurveTo(7, -2, 6, 21);
  ctx.quadraticCurveTo(0, 24, -6, 21);
  ctx.closePath();
  ctx.fill();

  // Head.
  const skin = unit.side === 'player' ? '#f0c8a0' : '#cbb99a';
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -19, 7.5, 0, Math.PI * 2);
  ctx.fill();
  // Eyes: keepers look right (toward the enemy), the dead glow.
  if (unit.side === 'player') {
    ctx.fillStyle = '#2a1c10';
    ctx.beginPath(); ctx.arc(2.6, -19.5, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-1.6, -19.5, 1.3, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = unit.boss ? '#ffcf5e' : '#ff6a4d';
    ctx.beginPath(); ctx.arc(2.6, -19.5, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-2.4, -19.5, 1.7, 0, Math.PI * 2); ctx.fill();
  }

  switch (unit.shape) {
    case 'shield': { // Mara: tower shield + sword + helm crest
      ctx.fillStyle = '#c8ccd4';
      ctx.beginPath();
      ctx.moveTo(9, -12); ctx.lineTo(21, -9); ctx.lineTo(20, 14);
      ctx.quadraticCurveTo(14, 22, 10, 15);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a7f8a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#e8b34b';
      ctx.beginPath(); ctx.arc(15, 1, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-11, 4); ctx.lineTo(-19, -14); ctx.stroke();
      ctx.fillStyle = '#e8b34b';
      ctx.fillRect(-2, -30, 4, 7);
      break;
    }
    case 'bow': { // Ilya: hood ring (face stays visible) + longbow + quiver
      ctx.strokeStyle = '#24452c';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -19, 9, Math.PI * 0.85, Math.PI * 2.15);
      ctx.stroke();
      ctx.fillStyle = '#24452c';
      ctx.beginPath();
      ctx.moveTo(-4, -27); ctx.lineTo(3, -34); ctx.lineTo(7, -26);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(14, -4, 17, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,220,0.85)'; ctx.lineWidth = 1.2;
      const bx = 14 + Math.cos(Math.PI * 0.42) * 17, by = Math.sin(Math.PI * 0.42) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -4 - by); ctx.lineTo(bx, -4 + by); ctx.stroke();
      ctx.strokeStyle = '#d8c9a0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(-15, -12); ctx.stroke();
      break;
    }
    case 'staff': { // Sef: ember staff, living flame, pointed hat
      ctx.fillStyle = '#5c2413';
      ctx.beginPath();
      ctx.moveTo(-11, -24); ctx.lineTo(1, -38); ctx.lineTo(9, -23);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-12, -25, 23, 4);
      ctx.strokeStyle = '#6b3a1e'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(15, 20); ctx.lineTo(17, -20); ctx.stroke();
      const flicker = 1 + Math.sin(G.time * 9 + unit.id) * 0.18;
      ctx.fillStyle = 'rgba(255,140,60,0.35)';
      ctx.beginPath(); ctx.arc(17, -26, 11 * flicker, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8a4d';
      ctx.beginPath();
      ctx.moveTo(17, -38 * flicker);
      ctx.quadraticCurveTo(24, -27, 17, -19);
      ctx.quadraticCurveTo(10, -27, 17, -38 * flicker);
      ctx.fill();
      ctx.fillStyle = '#ffd54d';
      ctx.beginPath(); ctx.arc(17, -25, 3.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'orb': { // Noa: tide orb + circlet + wave hem
      ctx.strokeStyle = '#5ec8d8'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const wx = -12 + i * 6;
        const wy = 20 + Math.sin(i * 1.6 + G.time * 3) * 2.4;
        if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(94,200,216,0.35)';
      ctx.beginPath(); ctx.arc(16, -12, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8fe3f2';
      ctx.beginPath(); ctx.arc(16, -12, 6.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(13.6, -14.6, 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e8d9ae'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, -21, 8, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      break;
    }
    case 'claw': { // husk: hunched, long claws
      ctx.strokeStyle = '#cbb99a'; ctx.lineWidth = 3;
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(side * 9, -6); ctx.lineTo(side * 17, 8); ctx.stroke();
        ctx.lineWidth = 1.8;
        for (let c = -1; c <= 1; c++) {
          ctx.beginPath();
          ctx.moveTo(side * 17, 8);
          ctx.lineTo(side * (19 + Math.abs(c)), 15 + c * 2);
          ctx.stroke();
        }
        ctx.lineWidth = 3;
      }
      ctx.fillStyle = '#3a3226';
      ctx.beginPath(); ctx.arc(0, -24, 8, Math.PI, Math.PI * 2); ctx.fill();
      break;
    }
    case 'spider': { // skitter: sprawled legs, venom sacs
      ctx.strokeStyle = '#4a2454'; ctx.lineWidth = 2.6;
      for (const side of [-1, 1]) {
        for (let leg = 0; leg < 3; leg++) {
          const ly = -2 + leg * 8;
          ctx.beginPath();
          ctx.moveTo(side * 8, ly - 4);
          ctx.lineTo(side * 19, ly - 10);
          ctx.lineTo(side * 23, ly + 6);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#c86dd7';
      ctx.beginPath(); ctx.arc(-9, -14, 4.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(9, -14, 4.6, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'sac': { // spitter: swollen venom sac, tube mouth
      ctx.fillStyle = 'rgba(168,216,77,0.55)';
      ctx.beginPath(); ctx.arc(0, 4, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a8d84d';
      ctx.beginPath(); ctx.arc(-4, 0, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(5, 8, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7ba83a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-4, -17); ctx.lineTo(-13, -12); ctx.stroke();
      break;
    }
    case 'brute': { // brute: tombstone maul, horned helm
      ctx.fillStyle = '#8a8f99';
      ctx.fillRect(12, -26, 13, 20);
      ctx.strokeStyle = '#5c6068'; ctx.lineWidth = 2;
      ctx.strokeRect(12, -26, 13, 20);
      ctx.strokeStyle = '#6b3a1e'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(15, 16); ctx.lineTo(18, -6); ctx.stroke();
      ctx.strokeStyle = '#d8c9a0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-7, -25); ctx.quadraticCurveTo(-15, -30, -16, -36); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -25); ctx.quadraticCurveTo(15, -30, 16, -36); ctx.stroke();
      break;
    }
    case 'hood': { // acolyte: deep hood ring, grave candle
      ctx.strokeStyle = '#241d45';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, -19, 9.5, Math.PI * 0.8, Math.PI * 2.2);
      ctx.stroke();
      ctx.fillStyle = '#241d45';
      ctx.beginPath();
      ctx.moveTo(-5, -27); ctx.lineTo(1, -36); ctx.lineTo(8, -26);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8e2cc';
      ctx.fillRect(13, -2, 5, 12);
      const flicker = 1 + Math.sin(G.time * 7 + unit.id * 2) * 0.2;
      ctx.fillStyle = '#b9a8ff';
      ctx.beginPath();
      ctx.moveTo(15.5, -13 * flicker);
      ctx.quadraticCurveTo(19, -6, 15.5, -3);
      ctx.quadraticCurveTo(12, -6, 15.5, -13 * flicker);
      ctx.fill();
      break;
    }
    case 'boss': { // the Revenant: crown of coals, ember cape
      ctx.fillStyle = 'rgba(255,90,50,0.28)';
      ctx.beginPath();
      ctx.moveTo(-16, 24); ctx.quadraticCurveTo(-24, -6, -12, -16);
      ctx.lineTo(12, -16); ctx.quadraticCurveTo(24, -6, 16, 24);
      ctx.quadraticCurveTo(0, 30, -16, 24);
      ctx.fill();
      for (let i = -2; i <= 2; i++) {
        const fx = i * 6;
        const fh = 12 + (2 - Math.abs(i)) * 5 + Math.sin(G.time * 8 + i * 2) * 2;
        ctx.fillStyle = i % 2 ? '#ff8a4d' : '#ffb03a';
        ctx.beginPath();
        ctx.moveTo(fx - 3.4, -26);
        ctx.quadraticCurveTo(fx, -26 - fh, fx + 3.4, -26);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(16, 18); ctx.lineTo(22, -16); ctx.stroke();
      ctx.fillStyle = '#ff5e3a';
      ctx.beginPath(); ctx.arc(22, -19, 4.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default:
      break;
  }

  // Hit flash washes the whole silhouette white.
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, -4, 17, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export function drawUnits(ctx) {
  const current = currentUnit();
  const sorted = G.units.filter((u) => !u.dead).slice().sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) {
    const { px, py } = tileCenter(unit.drawX, unit.drawY);
    const isCurrent = unit === current && G.screen === 'battle';

    // Team ring + ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ellipse(ctx, px, py + 24, 21, 6.5);
    ctx.strokeStyle = unit.side === 'player' ? '#4dd8e6' : '#ff5e4d';
    ctx.lineWidth = isCurrent ? 3.6 : 2.4;
    ctx.beginPath();
    ctx.ellipse(px, py + 24, 22, 7.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (isCurrent) {
      const pulse = 1 + Math.sin(G.time * 5) * 0.08;
      ctx.strokeStyle = 'rgba(255,213,110,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(px, py + 24, 27 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Bouncing chevron: this one acts now.
      const cy = py - 52 + Math.sin(G.time * 5) * 3;
      ctx.fillStyle = '#ffd56e';
      ctx.beginPath();
      ctx.moveTo(px - 8, cy); ctx.lineTo(px + 8, cy); ctx.lineTo(px, cy + 10);
      ctx.closePath(); ctx.fill();
    }

    drawUnitShape(ctx, unit, px, py + 4, 1);

    // HP bar with numeric HP for the wounded.
    const barW = unit.boss ? 54 : 44;
    const barX = px - barW / 2, barY = py - 44;
    ctx.fillStyle = 'rgba(10,8,6,0.78)';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, 8);
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#7fd08a' : frac > 0.28 ? '#ffd54d' : '#ff5e4d';
    ctx.fillRect(barX, barY, barW * frac, 6);
    ctx.fillStyle = '#fff6e6';
    ctx.font = 'bold 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${unit.hp}`, px, barY - 3);

    // Class glyph badge.
    ctx.fillStyle = unit.side === 'player' ? '#173a42' : '#47201a';
    ctx.beginPath(); ctx.arc(px + 22, py + 20, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = unit.color; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fff6e6';
    ctx.font = 'bold 10px Georgia, serif';
    ctx.fillText(unit.glyph, px + 22, py + 24);

    // AP pips for the acting unit.
    if (isCurrent) {
      for (let i = 0; i < 2; i++) {
        ctx.fillStyle = i < unit.ap ? '#ffd56e' : 'rgba(255,213,110,0.25)';
        ctx.beginPath(); ctx.arc(px - 8 + i * 16, py + 34, 4.6, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Status pips down the left side.
    const statuses = statusList(unit);
    statuses.forEach((st, i) => {
      const sx = px - 24, sy = py - 26 + i * 16;
      ctx.fillStyle = 'rgba(10,8,6,0.8)';
      ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = st.color; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = st.color;
      ctx.font = '10px Georgia, serif';
      ctx.fillText(st.icon, sx, sy + 3.5);
    });

    // Enemy intent icon: what it means to do next, telegraphed.
    if (unit.side === 'enemy' && G.screen === 'battle') {
      const icon = unit.intent ? unit.intent.charAt(0) : '?';
      ctx.fillStyle = 'rgba(40,14,10,0.88)';
      ctx.beginPath(); ctx.arc(px + 24, py - 34, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff8a6a'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#ffd9c9';
      ctx.font = 'bold 11px Georgia, serif';
      ctx.fillText(icon, px + 24, py - 30);
    }

    // Name plate for the boss only, above its HP bar — the acting unit
    // already has the chevron, the gold ring and the side card.
    if (unit.boss) {
      ctx.font = 'bold 12.5px Georgia, serif';
      const label = `♛ ${unit.name}`;
      const w = ctx.measureText(label).width + 16;
      ctx.fillStyle = 'rgba(16,11,8,0.85)';
      ctx.fillRect(px - w / 2, py - 70, w, 18);
      ctx.strokeStyle = '#ff8a6a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px - w / 2, py - 70, w, 18);
      ctx.fillStyle = '#ffc9b8';
      ctx.fillText(label, px, py - 57);
    }
  }
}

export function drawEffects(ctx) {
  // Projectiles: a bright head with a fading trail arc.
  for (const p of G.projectiles) {
    const t = Math.min(1, p.t / p.dur);
    const x = p.x0 + (p.x1 - p.x0) * t;
    const y = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * 0.55;
    const { px, py } = tileCenter(x, y);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const back = Math.max(0, t - 0.16);
    const bx = p.x0 + (p.x1 - p.x0) * back;
    const by = p.y0 + (p.y1 - p.y0) * back - Math.sin(back * Math.PI) * 0.55;
    const b = tileCenter(bx, by);
    ctx.moveTo(b.px, b.py);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(px, py, 3.4, 0, Math.PI * 2); ctx.fill();
  }

  for (const p of G.particles) {
    const { px, py } = tileCenter(p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(px, py, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating combat text.
  ctx.textAlign = 'center';
  for (const f of G.floaters) {
    const { px, py } = tileCenter(f.x, f.y);
    const rise = (f.t / f.life) * 42;
    ctx.globalAlpha = Math.max(0, 1 - Math.pow(f.t / f.life, 2));
    ctx.font = f.big ? 'bold 24px Georgia, serif' : 'bold 17px Georgia, serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,6,4,0.9)';
    const yy = py - 34 - rise;
    ctx.strokeText(f.text, px, yy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, px, yy);
  }
  ctx.globalAlpha = 1;
  void LAYOUT;
}
