// input-controls.js — mouse and keyboard, translated into game verbs.
//
// Mouse: hover previews (path, forecast, terrain), click a blue tile to
// move, click a bracketed enemy to attack, click a target tile in
// ability mode, right-click cancels targeting. Keyboard mirrors all of
// it: arrows/WASD move a cursor, Enter confirms the tile under it,
// 1/2/3 pick attack/ability/wait, E ends the turn, U undoes a move.

import {
  G, currentUnit, doMove, doAttack, doAbility, endActivation, undoMove,
  chooseBoon, newCampaign, abilityReady, addLog,
} from './game-state.js';
import { LAYOUT } from './render-board.js';
import { COLS, ROWS } from './terrain-and-maps.js';
import { unitAt } from './pathfinding.js';
import { ABILITIES } from './unit-classes.js';
import { sfx, toggleMute, startAmbience } from './synth-audio.js';

function toLogical(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (event.clientX - rect.left) * (LAYOUT.W / rect.width),
    py: (event.clientY - rect.top) * (LAYOUT.H / rect.height),
  };
}

function tileFromPoint(px, py) {
  const x = Math.floor((px - LAYOUT.boardX) / LAYOUT.tile);
  const y = Math.floor((py - LAYOUT.boardY) / LAYOUT.tile);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

function buttonAt(px, py) {
  // Later buttons were drawn on top, so search back to front.
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b;
  }
  return null;
}

export function handleButton(id) {
  const unit = currentUnit();
  switch (id) {
    case 'start':
      startAmbience();
      newCampaign(G.seed);
      break;
    case 'restart':
      startAmbience();
      G.paused = false;
      G.help = false;
      newCampaign(G.seed);
      break;
    case 'help':
      G.help = true;
      break;
    case 'close-help':
      G.help = false;
      break;
    case 'pause':
      if (G.screen === 'battle') G.paused = !G.paused;
      break;
    case 'resume':
      G.paused = false;
      break;
    case 'sound':
      addLog(toggleMute() ? 'Sound muted.' : 'Sound on.', 'info');
      break;
    case 'threat':
    case 'threat2':
      G.showThreat = !G.showThreat;
      addLog(G.showThreat ? 'Threat tiles shown.' : 'Threat tiles hidden.', 'info');
      break;
    case 'attack':
      if (unit && unit.side === 'player') { G.mode = 'attack'; sfx.select(); }
      break;
    case 'ability':
      if (unit && abilityReady(unit)) {
        const ability = ABILITIES[unit.ability];
        if (ability.target === 'self') doAbility(unit, null);
        else { G.mode = 'ability'; sfx.select(); }
      }
      break;
    case 'wait':
      if (unit && unit.side === 'player' && !G.anim) {
        addLog(`${unit.name} waits, lantern raised.`, 'turn');
        endActivation();
      }
      break;
    case 'end':
      if (unit && unit.side === 'player' && !G.anim) endActivation();
      break;
    case 'undo':
      undoMove();
      break;
    default:
      if (id.startsWith('boon')) chooseBoon(Number(id.slice(4)));
      break;
  }
}

// One tile, confirmed by click or Enter: the meaning depends on mode.
export function confirmTile(tile) {
  if (!tile || G.screen !== 'battle' || G.paused || G.help || G.anim) return;
  const unit = currentUnit();
  const occupant = unitAt(G.units, tile.x, tile.y);
  if (occupant) G.inspected = occupant;
  if (!unit || unit.side !== 'player') return;

  if (G.mode === 'ability') {
    if (doAbility(unit, tile)) return;
    sfx.denied();
    addLog('That target will not work for this ability — right-click to cancel.', 'info');
    return;
  }
  if (occupant && occupant.side === 'enemy' && !unit.attacked) {
    if (doAttack(unit, occupant)) return;
    sfx.denied();
    addLog(`${occupant.name} is out of ${unit.name}'s reach from here — move closer, or check line of sight.`, 'info');
    return;
  }
  if (occupant === unit) { sfx.select(); return; }
  if (occupant && occupant.side === 'player') { sfx.select(); return; }
  if (unit.ap >= 1 && doMove(unit, tile)) return;
  sfx.denied();
}

export function installInput(canvas) {
  G.mouse = null;
  canvas.addEventListener('mousemove', (event) => {
    const point = toLogical(canvas, event);
    G.mouse = point;
    const tile = tileFromPoint(point.px, point.py);
    G.hover = tile;
    if (tile) {
      G.cursor = tile;
      const occupant = unitAt(G.units, tile.x, tile.y);
      if (occupant && G.screen === 'battle') G.inspected = occupant;
    }
  });
  canvas.addEventListener('mouseleave', () => {
    G.hover = null;
    G.mouse = null;
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    G.mode = 'normal';
  });
  canvas.addEventListener('click', (event) => {
    startAmbience();
    const point = toLogical(canvas, event);
    const button = buttonAt(point.px, point.py);
    if (button) {
      if (button.enabled) { sfx.select(); handleButton(button.id); }
      else sfx.denied();
      return;
    }
    if (G.help || G.paused) return;
    confirmTile(tileFromPoint(point.px, point.py));
  });

  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
    startAmbience();

    if (k === 'h') { G.help = !G.help; return; }
    if (G.help) { if (k === 'escape') G.help = false; return; }
    if (k === 'm') { handleButton('sound'); return; }
    if (k === 'r' && G.screen !== 'title') { handleButton('restart'); return; }
    if (G.screen === 'title') {
      if (k === 'enter' || k === ' ') handleButton('start');
      return;
    }
    if (G.screen === 'boon') {
      if (['1', '2', '3'].includes(k)) chooseBoon(Number(k) - 1);
      return;
    }
    if (G.screen === 'victory' || G.screen === 'defeat') {
      if (k === 'enter' || k === 'r') handleButton('restart');
      return;
    }
    if (k === 'p' || k === 'escape') {
      if (G.mode !== 'normal' && k === 'escape') G.mode = 'normal';
      else handleButton('pause');
      return;
    }
    if (G.paused) return;

    const moves = {
      arrowup: [0, -1], w: [0, -1],
      arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0],
      arrowright: [1, 0], d: [1, 0],
    };
    if (moves[k]) {
      const [dx, dy] = moves[k];
      G.cursor = {
        x: Math.max(0, Math.min(COLS - 1, G.cursor.x + dx)),
        y: Math.max(0, Math.min(ROWS - 1, G.cursor.y + dy)),
      };
      G.hover = G.cursor;
      const occupant = unitAt(G.units, G.cursor.x, G.cursor.y);
      if (occupant) G.inspected = occupant;
      return;
    }
    if (k === 'enter' || k === ' ') { confirmTile(G.cursor); return; }
    if (k === '1') handleButton('attack');
    else if (k === '2') handleButton('ability');
    else if (k === '3') handleButton('wait');
    else if (k === 'e') handleButton('end');
    else if (k === 'u') handleButton('undo');
    else if (k === 't') handleButton('threat');
  });
}
