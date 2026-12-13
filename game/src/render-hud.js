// render-hud.js — everything around the board: header, the initiative
// track, the acting unit's card, action buttons, the attack forecast,
// enemy intent list, combat log, terrain legend, and every overlay
// screen (title, help, pause, boon choice, victory, defeat).
//
// Buttons are registered into G.buttons as they are drawn, so what you
// see is exactly what input-controls.js can click — no invisible hit
// boxes drifting away from their labels.

import { G, currentUnit, abilityReady, attackableTargets } from './game-state.js';
import { LAYOUT, rounded } from './render-board.js';
import { drawUnitShape } from './render-units.js';
import { CAMPAIGN, terrainAt } from './terrain-and-maps.js';
import { ABILITIES, statusList } from './unit-classes.js';
import { forecastAttack } from './combat-resolution.js';
import { canAttackFrom, unitAt } from './pathfinding.js';
import { audioMuted } from './synth-audio.js';

const INK = '#f3e6d2';
const DIM = '#c9b18c';
const GOLD = '#ffd56e';
const PANEL = 'rgba(34,25,18,0.94)';
const PANEL_EDGE = '#6b4a2f';

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  ctx.textAlign = 'left';
  const words = String(text).split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      if (lines >= maxLines) return lines;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, y + lines * lineHeight);
    lines += 1;
  }
  return lines;
}

function panel(ctx, x, y, w, h, fill = PANEL) {
  ctx.fillStyle = fill;
  rounded(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

export function drawButton(ctx, id, x, y, w, h, label, { enabled = true, accent = false, small = false } = {}) {
  const hovered = G.mouse && G.mouse.px >= x && G.mouse.px <= x + w && G.mouse.py >= y && G.mouse.py <= y + h;
  ctx.fillStyle = !enabled ? 'rgba(70,58,44,0.55)'
    : accent ? (hovered ? '#a86f24' : '#8a5a1e')
    : hovered ? '#4d3a26' : '#3a2c1e';
  rounded(ctx, x, y, w, h, 7);
  ctx.fill();
  ctx.strokeStyle = enabled ? (accent ? GOLD : '#8a6a44') : '#55452f';
  ctx.lineWidth = accent ? 2 : 1.4;
  ctx.stroke();
  ctx.fillStyle = enabled ? INK : '#8d7c62';
  ctx.font = `${small ? '13px' : 'bold 15px'} Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  G.buttons.push({ id, x, y, w, h, enabled });
}

function drawHeader(ctx) {
  ctx.fillStyle = 'rgba(24,17,12,0.96)';
  ctx.fillRect(0, 0, LAYOUT.W, 54);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.beginPath(); ctx.moveTo(0, 54.5); ctx.lineTo(LAYOUT.W, 54.5); ctx.stroke();

  // Lantern mark + title.
  ctx.fillStyle = 'rgba(255,190,90,0.25)';
  ctx.beginPath(); ctx.arc(30, 27, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffcf7a';
  ctx.fillRect(24, 18, 12, 15);
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(21, 14, 18, 5);
  ctx.fillRect(21, 33, 18, 4);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER LANTERNS', 56, 36);
  ctx.fillStyle = DIM;
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText('turn-based tactics', 292, 36);

  const battle = CAMPAIGN[G.battleIndex];
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText(battle.title, 660, 24);
  ctx.fillStyle = DIM;
  ctx.font = '14px Georgia, serif';
  const enemiesLeft = G.units.filter((u) => !u.dead && u.side === 'enemy').length;
  ctx.fillText(`Round ${G.round} · ${enemiesLeft} enemies remain · objective: ${battle.objective}`, 660, 44);

  drawButton(ctx, 'threat', 1012, 10, 82, 34, G.showThreat ? 'Threat ✓' : 'Threat', { small: true });
  drawButton(ctx, 'help', 1100, 10, 52, 34, 'Help', { small: true });
  drawButton(ctx, 'pause', 1158, 10, 52, 34, G.paused ? '▶' : '❚❚', { small: true });
  drawButton(ctx, 'sound', 1216, 10, 52, 34, audioMuted() ? 'Mute✕' : '♪', { small: true });
}

// The initiative track: every living unit in acting order, current one
// lit gold, those who already acted dimmed. This strip IS the turn order.
function drawInitiative(ctx) {
  const y = 60, h = 40;
  ctx.fillStyle = DIM;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('TURN', 24, y + 16);
  ctx.fillText('ORDER', 24, y + 31);
  const units = G.order.length ? G.order : G.units;
  if (!units.length) return;
  const startX = 76;
  const chipW = Math.min(108, (LAYOUT.W - startX - 16) / units.length);
  units.forEach((unit, i) => {
    const x = startX + i * chipW;
    const isCurrent = i === G.orderIndex && !unit.dead && G.screen === 'battle';
    ctx.fillStyle = unit.dead ? 'rgba(50,42,34,0.7)'
      : isCurrent ? '#6b4a1e'
      : unit.acted ? 'rgba(44,34,24,0.75)'
      : unit.side === 'player' ? '#1d3a42' : '#47201a';
    rounded(ctx, x + 2, y, chipW - 5, h, 7);
    ctx.fill();
    ctx.strokeStyle = isCurrent ? GOLD : unit.side === 'player' ? '#4dd8e6' : '#ff8a6a';
    ctx.lineWidth = isCurrent ? 2.4 : 1.2;
    ctx.stroke();
    ctx.fillStyle = unit.dead ? '#8d7c62' : INK;
    ctx.font = 'bold 12.5px Georgia, serif';
    ctx.textAlign = 'left';
    const name = unit.boss ? 'Revenant' : unit.name.split(' ')[0];
    ctx.fillText(`${unit.glyph} ${name}`, x + 8, y + 17);
    ctx.font = '11px Georgia, serif';
    ctx.fillStyle = DIM;
    ctx.fillText(unit.dead ? 'fallen' : `${unit.boss ? 'Boss' : unit.className} · spd ${unit.speed}`, x + 8, y + 32);
    if (!unit.dead) {
      const frac = unit.hp / unit.maxHp;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x + chipW - 34, y + 6, 26, 5);
      ctx.fillStyle = frac > 0.5 ? '#7fd08a' : frac > 0.28 ? '#ffd54d' : '#ff5e4d';
      ctx.fillRect(x + chipW - 34, y + 6, 26 * frac, 5);
    }
    if (i < units.length - 1) {
      ctx.fillStyle = DIM;
      ctx.font = '13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('›', x + chipW - 2, y + 25);
    }
  });
}

function statLine(ctx, label, value, x, y) {
  ctx.fillStyle = DIM;
  ctx.font = '13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);
  ctx.fillStyle = INK;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText(String(value), x + 54, y);
}

function drawUnitCard(ctx, x, y, w) {
  const unit = G.inspected || currentUnit();
  panel(ctx, x, y, w, 168);
  if (!unit) return;
  const isCurrent = unit === currentUnit();
  ctx.fillStyle = unit.side === 'player' ? 'rgba(29,58,66,0.85)' : 'rgba(71,32,26,0.85)';
  rounded(ctx, x + 10, y + 10, 92, 148, 8);
  ctx.fill();
  drawUnitShape(ctx, unit, x + 56, y + 70, 1.22);
  ctx.fillStyle = INK;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(unit.className, x + 56, y + 146);

  const tx = x + 116;
  ctx.textAlign = 'left';
  ctx.fillStyle = isCurrent ? GOLD : INK;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(unit.name + (isCurrent ? '  — acting now' : ''), tx, y + 30);
  ctx.fillStyle = DIM;
  ctx.font = 'italic 13px Georgia, serif';
  wrapText(ctx, unit.role, tx, y + 50, w - 132, 16, 2);

  // HP bar.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(tx, y + 84, 220, 13);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7fd08a' : frac > 0.28 ? '#ffd54d' : '#ff5e4d';
  ctx.fillRect(tx, y + 84, 220 * frac, 13);
  ctx.fillStyle = INK;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText(`HP ${unit.hp}/${unit.maxHp}`, tx + 228, y + 95);

  statLine(ctx, 'Attack', `${unit.atk} (${unit.weapon})`, tx, y + 118);
  statLine(ctx, 'Range', unit.minRange === unit.range ? unit.range : `${unit.minRange}–${unit.range}`, tx + 250, y + 118);
  statLine(ctx, 'Move', unit.move, tx, y + 140);
  statLine(ctx, 'Armour', unit.armor + (unit.guard || 0), tx + 105, y + 140);
  statLine(ctx, 'Speed', unit.speed, tx + 215, y + 140);
  statLine(ctx, 'Crit', `${unit.crit}%`, tx + 300, y + 140);

  const statuses = statusList(unit);
  ctx.font = '13px Georgia, serif';
  if (statuses.length) {
    ctx.fillStyle = '#ffb03a';
    ctx.fillText(statuses.map((s) => `${s.icon} ${s.label} ${s.turns}`).join('   '), tx, y + 160);
  } else if (unit.ability) {
    const ability = ABILITIES[unit.ability];
    ctx.fillStyle = DIM;
    ctx.fillText(`${ability.icon} ${ability.name}${unit.cooldown > 0 ? ` — ready in ${unit.cooldown}` : ' — ready'}`, tx, y + 160);
  }
}

function drawActions(ctx, x, y, w) {
  const unit = currentUnit();
  const playerTurn = unit && unit.side === 'player' && G.screen === 'battle' && !G.anim && !G.paused;
  const bw = (w - 18) / 3;
  if (!playerTurn) {
    panel(ctx, x, y, w, 76, 'rgba(40,28,20,0.9)');
    ctx.fillStyle = '#ffb59a';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(unit && unit.side === 'enemy' ? `⚔ ${unit.name} is acting…` : '…', x + w / 2, y + 34);
    ctx.fillStyle = DIM;
    ctx.font = '13.5px Georgia, serif';
    ctx.fillText(unit && unit.side === 'enemy' ? `Intent: ${unit.intent}` : '', x + w / 2, y + 56);
    return;
  }
  const ability = unit.ability ? ABILITIES[unit.ability] : null;
  const targets = attackableTargets(unit);
  drawButton(ctx, 'attack', x, y, bw, 36,
    `⚔ Attack${targets.length ? ` (${targets.length})` : ''} [1]`,
    { enabled: !unit.attacked && unit.ap >= 1 && targets.length > 0, accent: G.mode === 'attack' });
  drawButton(ctx, 'ability', x + bw + 9, y, bw, 36,
    ability ? `${ability.icon} ${ability.name} [2]` : 'No ability',
    { enabled: abilityReady(unit), accent: G.mode === 'ability' });
  drawButton(ctx, 'wait', x + (bw + 9) * 2, y, bw, 36, '☾ Wait [3]', { enabled: true });
  drawButton(ctx, 'undo', x, y + 44, bw, 32, '↩ Undo move [U]',
    { enabled: unit.moved && !unit.attacked && !unit.abilityUsed, small: true });
  drawButton(ctx, 'end', x + bw + 9, y + 44, bw, 32, 'End turn [E]', { small: true, accent: unit.ap <= 0 });
  drawButton(ctx, 'threat2', x + (bw + 9) * 2, y + 44, bw, 32,
    G.showThreat ? 'Threat tiles ✓ [T]' : 'Threat tiles [T]', { small: true });
  ctx.fillStyle = DIM;
  ctx.font = '13px Georgia, serif';
  ctx.textAlign = 'left';
  const hint = G.mode === 'ability' && ability
    ? ability.text
    : G.mode === 'attack'
      ? 'Click a bracketed enemy to strike. The forecast below shows the odds.'
      : `Blue tiles: move (1 AP). Red brackets: enemies in range. AP left: ${unit.ap}.`;
  wrapText(ctx, hint, x + 2, y + 92, w - 4, 16, 2);
}

function drawForecast(ctx, x, y, w) {
  panel(ctx, x, y, w, 94);
  const unit = currentUnit();
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText('FORECAST', x + 12, y + 20);

  const hoverUnit = G.hover ? unitAt(G.units, G.hover.x, G.hover.y) : null;
  if (unit && unit.side === 'player' && hoverUnit && hoverUnit.side === 'enemy' &&
      canAttackFrom(G.map, G.units, unit, unit.x, unit.y, hoverUnit)) {
    const f = forecastAttack(G.map, unit, hoverUnit);
    ctx.fillStyle = INK;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(`${unit.name} → ${hoverUnit.name}:  ${f.hit}% to hit`, x + 12, y + 46);
    ctx.font = '15px Georgia, serif';
    ctx.fillStyle = f.lethal ? '#7fd08a' : INK;
    ctx.fillText(`Damage ${f.dmgMin}–${f.dmgMax} · crit ${f.crit}% (up to ${f.critMax})` +
      `${f.lethal ? ' · CERTAIN KILL' : f.likelyKill ? ' · likely kill' : ''}`, x + 12, y + 70);
    ctx.fillStyle = DIM;
    ctx.font = '13.5px Georgia, serif';
    ctx.fillText(f.notes.length ? `Why: ${f.notes.join(', ')}` : 'Clean shot — no cover, no falloff.', x + 12, y + 92);
    return;
  }
  if (hoverUnit) {
    ctx.fillStyle = INK;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText(`${hoverUnit.name} · ${hoverUnit.className} — HP ${hoverUnit.hp}/${hoverUnit.maxHp}`, x + 12, y + 46);
    ctx.fillStyle = DIM;
    ctx.font = '13.5px Georgia, serif';
    wrapText(ctx, hoverUnit.side === 'enemy'
      ? `Intent: ${hoverUnit.intent}. ${hoverUnit.role}`
      : hoverUnit.role, x + 12, y + 68, w - 24, 17, 2);
    return;
  }
  if (G.hover) {
    const t = terrainAt(G.map, G.hover.x, G.hover.y);
    ctx.fillStyle = INK;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText(t.name, x + 12, y + 46);
    ctx.fillStyle = DIM;
    ctx.font = '13.5px Georgia, serif';
    wrapText(ctx, t.blurb, x + 12, y + 68, w - 24, 17, 2);
    return;
  }
  ctx.fillStyle = DIM;
  ctx.font = '13.5px Georgia, serif';
  wrapText(ctx, 'Hover a tile, unit or enemy: terrain, intent and exact hit/damage odds appear here before you commit.',
    x + 12, y + 46, w - 24, 17, 3);
}

function drawIntents(ctx, x, y, w, h) {
  panel(ctx, x, y, w, h);
  ctx.fillStyle = '#ffb59a';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('ENEMY INTENT — what the dead plan next', x + 12, y + 20);
  const enemies = G.units.filter((u) => !u.dead && u.side === 'enemy');
  ctx.font = '13.5px Georgia, serif';
  enemies.slice(0, 6).forEach((enemy, i) => {
    const ly = y + 40 + i * 16.5;
    ctx.fillStyle = enemy.color;
    ctx.fillText(`${enemy.glyph} ${enemy.name}`, x + 12, ly);
    ctx.fillStyle = DIM;
    ctx.fillText(enemy.intent, x + 168, ly);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(`${enemy.hp} HP`, x + w - 12, ly);
    ctx.textAlign = 'left';
  });
  if (!enemies.length) {
    ctx.fillStyle = '#7fd08a';
    ctx.fillText('The field is clear.', x + 12, y + 44);
  }
}

function drawBottom(ctx) {
  const y = 634, h = 154;
  // Combat log, left.
  panel(ctx, 24, y, 704, h);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('COMBAT LOG', 38, y + 22);
  const colors = {
    banner: GOLD, round: '#8fe3f2', turn: '#bdeef5', enemy: '#ffb59a',
    hit: '#b9f6ca', hurt: '#ff9a8a', miss: '#cfd8dc', heal: '#7fd08a',
    fire: '#ffab7a', poison: '#c5e88a', death: '#ffd9a0', objective: '#ffe9b8',
    move: '#a9c6de', info: DIM,
  };
  ctx.font = '13.5px Georgia, serif';
  const lines = G.log.slice(-7);
  lines.forEach((entry, i) => {
    ctx.fillStyle = colors[entry.kind] || DIM;
    const text = entry.text.length > 96 ? entry.text.slice(0, 95) + '…' : entry.text;
    ctx.fillText(text, 38, y + 44 + i * 16.5);
  });

  // Legend + controls, right.
  const x = LAYOUT.panelX, w = LAYOUT.panelW;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText('TERRAIN & CONTROLS', x + 14, y + 22);
  const legend = [
    ['#2e4a2c', 'Charwood — cover vs ranged'],
    ['#7a6a4d', 'High ground ▲ — +range/damage'],
    ['#33504e', 'Marsh — costs 2 to enter'],
    ['#4d2417', 'Ember bed — burns if you linger'],
    ['#5c4d2c', 'Shrine — heals whoever holds it'],
    ['#3a363d', 'Wall — blocks sight & movement'],
  ];
  ctx.font = '13px Georgia, serif';
  legend.forEach(([color, label], i) => {
    const lx = x + 14 + (i % 2) * 258;
    const ly = y + 38 + Math.floor(i / 2) * 21;
    ctx.fillStyle = color;
    ctx.fillRect(lx, ly - 11, 16, 14);
    ctx.strokeStyle = PANEL_EDGE;
    ctx.strokeRect(lx, ly - 11, 16, 14);
    ctx.fillStyle = INK;
    ctx.fillText(label, lx + 22, ly);
  });
  ctx.fillStyle = DIM;
  ctx.font = '13px Georgia, serif';
  wrapText(ctx,
    'Mouse: click blue tile to move · click bracketed enemy to attack · right-click cancels. ' +
    'Keys: arrows/WASD cursor · Enter confirm · 1 attack · 2 ability · 3 wait · E end turn · U undo · T threat · H help · P pause · M mute · R restart.',
    x + 14, y + 112, w - 28, 16, 3);
}

export function drawHud(ctx) {
  G.buttons = [];
  drawHeader(ctx);
  drawInitiative(ctx);
  const x = LAYOUT.panelX, w = LAYOUT.panelW;
  drawUnitCard(ctx, x, 108, w);
  drawActions(ctx, x, 286, w);
  drawForecast(ctx, x, 388, w);
  drawIntents(ctx, x, 490, w, 130);
  drawBottom(ctx);

  // Battle banner across the board, fading.
  if (G.banner && G.screen === 'battle') {
    const alpha = Math.max(0, Math.min(1, (G.banner.life - G.banner.t) / 0.7, G.banner.t / 0.25));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(18,12,8,0.82)';
    const bw = 620;
    rounded(ctx, 24 + (704 - bw) / 2, 300, bw, 92, 12);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 30px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(G.banner.title, 376, 342);
    ctx.fillStyle = INK;
    ctx.font = 'italic 16px Georgia, serif';
    ctx.fillText(G.banner.sub, 376, 370);
    ctx.restore();
  }
}

// ---- overlay screens ----------------------------------------------------

function dimScreen(ctx, alpha = 0.72) {
  ctx.fillStyle = `rgba(12,8,6,${alpha})`;
  ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
}

export function drawTitle(ctx) {
  dimScreen(ctx, 0.88);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,190,90,0.22)';
  ctx.beginPath(); ctx.arc(640, 150, 74, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffcf7a';
  ctx.fillRect(622, 116, 36, 46);
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(612, 104, 56, 13);
  ctx.fillRect(612, 162, 56, 11);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 68px Georgia, serif';
  ctx.fillText('EMBER LANTERNS', 640, 252);
  ctx.fillStyle = INK;
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText('A turn-based tactics campaign in three battles', 640, 286);
  ctx.fillStyle = DIM;
  ctx.font = '16px Georgia, serif';
  wrapText(ctx,
    'Four lantern-keepers hold the road north against the dead. Every unit — yours and theirs — ' +
    'acts in one shared initiative order. Use charwood cover, high ground and the shrine; ' +
    'watch the red threat tiles and each enemy\'s telegraphed intent; choose a boon after every victory.',
    640 - 430, 322, 860, 22, 3);

  // The party, standing in a row.
  const party = G.party.length ? G.party : [];
  party.forEach((unit, i) => {
    const px = 640 + (i - 1.5) * 190;
    drawUnitShape(ctx, unit, px, 452, 1.7);
    ctx.fillStyle = INK;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(unit.name, px, 512);
    ctx.fillStyle = DIM;
    ctx.font = '14px Georgia, serif';
    ctx.fillText(unit.className, px, 533);
  });

  drawButton(ctx, 'start', 490, 566, 300, 54, '▶  Begin the campaign', { accent: true });
  drawButton(ctx, 'help', 490, 632, 300, 42, 'How to play [H]', {});
  ctx.fillStyle = DIM;
  ctx.font = '14px Georgia, serif';
  ctx.fillText('Battle I The Ashen Ford  ·  Battle II The Sunken Chapel  ·  Battle III The Ember Throne', 640, 712);
  ctx.fillText('Mouse + keyboard · 2 AP per activation: move, attack and ability in any order', 640, 736);
}

export function drawBoonChoice(ctx) {
  dimScreen(ctx, 0.86);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('VICTORY — CHOOSE A BOON', 640, 128);
  ctx.fillStyle = INK;
  ctx.font = 'italic 18px Georgia, serif';
  const next = CAMPAIGN[G.battleIndex + 1];
  ctx.fillText(`The party rests, relights its lanterns, and marches on to ${next ? next.title : ''}. Pick one:`, 640, 162);

  G.boonChoices.forEach((boon, i) => {
    const x = 150 + i * 340, y = 210, w = 300, h = 300;
    const hovered = G.mouse && G.mouse.px >= x && G.mouse.px <= x + w && G.mouse.py >= y && G.mouse.py <= y + h;
    panel(ctx, x, y, w, h, hovered ? 'rgba(64,44,24,0.97)' : PANEL);
    ctx.strokeStyle = hovered ? GOLD : PANEL_EDGE;
    ctx.lineWidth = hovered ? 3 : 1.6;
    rounded(ctx, x, y, w, h, 9);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.font = '54px Georgia, serif';
    ctx.fillText(boon.icon, x + w / 2, y + 84);
    ctx.fillStyle = INK;
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText(boon.title, x + w / 2, y + 132);
    ctx.fillStyle = DIM;
    ctx.font = '16px Georgia, serif';
    ctx.textAlign = 'center';
    wrapText(ctx, boon.text, x + 28, y + 168, w - 56, 21, 4);
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(`Press ${i + 1} or click`, x + w / 2, y + h - 24);
    G.buttons.push({ id: 'boon' + i, x, y, w, h, enabled: true });
  });

  // Party condition summary, on its own dark strip so the dimmed HUD
  // behind it cannot bleed through the text.
  panel(ctx, 220, 538, 840, 72, 'rgba(24,17,12,0.95)');
  ctx.fillStyle = INK;
  ctx.font = '16px Georgia, serif';
  const summary = G.party.map((u) => `${u.name} ${Math.max(0, u.hp)}/${u.maxHp} HP`).join('   ·   ');
  ctx.fillText(summary, 640, 566);
  ctx.fillStyle = DIM;
  ctx.font = '14px Georgia, serif';
  ctx.fillText('Wounds carry over (the party recovers 50% on the march). A fallen keeper returns at 40%.', 640, 594);
}

export function drawEndScreen(ctx) {
  const won = G.screen === 'victory';
  dimScreen(ctx, 0.78);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? GOLD : '#ff9a8a';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText(won ? '☀ THE ROAD IS LIT' : '✝ THE LANTERNS GO OUT', 640, 210);
  ctx.fillStyle = INK;
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText(won
    ? 'The Ember Revenant is ash, and the ford, chapel and throne road burn bright again.'
    : 'Every keeper has fallen. The dead keep the road — this time.', 640, 252);
  G.party.forEach((unit, i) => {
    const px = 640 + (i - 1.5) * 190;
    ctx.save();
    if (unit.dead) ctx.globalAlpha = 0.35;
    drawUnitShape(ctx, unit, px, 360, 1.6);
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText(unit.name, px, 416);
    ctx.fillStyle = DIM;
    ctx.font = '14px Georgia, serif';
    ctx.fillText(unit.dead ? 'fallen' : `${unit.hp}/${unit.maxHp} HP`, px, 437);
  });
  ctx.fillStyle = INK;
  ctx.font = '18px Georgia, serif';
  ctx.fillText(`Enemies destroyed: ${G.stats.kills}   ·   Damage dealt: ${G.stats.damageDealt}   ·   Activations: ${G.stats.activations}`, 640, 500);
  drawButton(ctx, 'restart', 490, 540, 300, 54, '↻  Play again [R]', { accent: true });
}

export function drawHelp(ctx) {
  dimScreen(ctx, 0.8);
  const x = 190, y = 70, w = 900, h = 660;
  panel(ctx, x, y, w, h, 'rgba(30,22,16,0.98)');
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 32px Georgia, serif';
  ctx.fillText('HOW TO PLAY — EMBER LANTERNS', x + 36, y + 52);
  const lines = [
    ['Goal', 'Win three linked battles. Destroy every enemy on each map; if all four keepers fall, the campaign ends.'],
    ['Turn order', 'One shared initiative track (top): fastest units act first, friend and foe interleaved. Kill an enemy before its slot and it never acts.'],
    ['Your activation', '2 AP. Move up to your Move (blue tiles, terrain costs apply), attack once (red brackets), use your ability once — in any order. Undo rewinds a move before you act.'],
    ['Forecast', 'Hover an enemy in range: exact hit %, damage range and why (cover, high ground, range falloff). The log repeats the roll after.'],
    ['Terrain', 'Charwood: cover vs ranged. High ground ▲: +1 range, +2 damage. Marsh costs 2. Ember beds burn lingerers. Shrines heal. Walls block sight.'],
    ['Threat & intent', 'Red wash = tiles enemies can strike next activation (T toggles). The icon over each enemy and the intent list telegraph its plan.'],
    ['Keepers', 'Mara the Warden guards and taunts. Ilya the Ranger pierces lines. Sef the Pyromancer burns clumps. Noa the Tidecaller heals and shoves.'],
    ['Boons', 'After each victory choose 1 of 3 permanent boons. Wounds carry over; fallen keepers return at 40% HP.'],
    ['Controls', 'Mouse click to move/attack, right-click cancels. Arrows/WASD + Enter, 1 attack, 2 ability, 3 wait, E end, U undo, T threat, P pause, M mute, R restart.'],
  ];
  let ly = y + 92;
  for (const [head, body] of lines) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText(head, x + 36, ly);
    ctx.fillStyle = INK;
    ctx.font = '15px Georgia, serif';
    const used = wrapText(ctx, body, x + 190, ly, w - 226, 20, 3);
    ly += Math.max(1, used) * 20 + 14;
  }
  drawButton(ctx, 'close-help', 540, y + h - 66, 200, 44, 'Close [H]', { accent: true });
}

export function drawPause(ctx) {
  dimScreen(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('❚❚ PAUSED', 640, 340);
  ctx.fillStyle = INK;
  ctx.font = '18px Georgia, serif';
  ctx.fillText('The lanterns hold their breath.', 640, 378);
  drawButton(ctx, 'resume', 520, 410, 240, 50, '▶ Resume [P]', { accent: true });
  drawButton(ctx, 'restart', 520, 474, 240, 44, '↻ Restart campaign [R]', {});
}
