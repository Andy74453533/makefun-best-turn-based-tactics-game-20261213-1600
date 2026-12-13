// main.js — boot, the frame loop, and layering the renderers.
//
// Ember Lanterns: a three-battle turn-based tactics campaign. Four
// lantern-keepers (Warden, Ranger, Pyromancer, Tidecaller) fight the
// dead on grid maps where terrain, initiative order and telegraphed
// enemy intent decide who is still standing. Static files only: no
// build step, no network, no assets — every sprite is drawn, every
// sound synthesized.

import { G, newCampaign, updateGame } from './game-state.js';
import { drawBoard } from './render-board.js';
import { drawUnits, drawEffects } from './render-units.js';
import {
  drawHud, drawTitle, drawBoonChoice, drawEndScreen, drawHelp, drawPause,
} from './render-hud.js';
import { installInput } from './input-controls.js';
import { applyScreenshotScene } from './screenshot-scenes.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 20261213;

// Build a campaign behind the title screen so the party can stand in a
// row on it; pressing Begin starts a fresh one from the same seed.
newCampaign(seed);
G.screen = 'title';
G.banner = null;
G.log = [];

const shot = params.get('shot');
if (shot) applyScreenshotScene(shot);

installInput(canvas);

function render() {
  // Backdrop: a dark hall, warmer toward the lantern glow at top.
  const gradient = ctx.createLinearGradient(0, 0, 0, 800);
  gradient.addColorStop(0, '#2b1f16');
  gradient.addColorStop(0.55, '#201812');
  gradient.addColorStop(1, '#17110d');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1280, 800);

  // Board + units shake together on heavy hits; the HUD stays steady.
  ctx.save();
  if (G.shake > 0.1) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }
  drawBoard(ctx);
  drawUnits(ctx);
  drawEffects(ctx);
  ctx.restore();

  drawHud(ctx);

  if (G.screen === 'title') drawTitle(ctx);
  else if (G.screen === 'boon') drawBoonChoice(ctx);
  else if (G.screen === 'victory' || G.screen === 'defeat') drawEndScreen(ctx);
  if (G.help) drawHelp(ctx);
  else if (G.paused && G.screen === 'battle') drawPause(ctx);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!G.paused) updateGame(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
