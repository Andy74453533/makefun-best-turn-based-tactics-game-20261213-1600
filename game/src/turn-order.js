// turn-order.js — initiative: who acts, in what order, and when.
//
// Ember Lanterns does not use "your whole team, then their whole team".
// Every unit rolls into one shared initiative track by speed, so a fast
// skitter can slip between your ranger and your healer — and killing an
// enemy before its slot in the track is a real, visible reward. The
// track at the top of the screen is this list, drawn left to right.

export function buildInitiative(units, rng) {
  const living = units.filter((u) => !u.dead);
  // Speed decides, a small die breaks the symmetry so rounds differ.
  const scored = living.map((u) => ({
    unit: u,
    score: u.speed * 10 + Math.floor(rng() * 9),
  }));
  scored.sort((a, b) => b.score - a.score || a.unit.id - b.unit.id);
  return scored.map((s) => s.unit);
}

export function nextLivingIndex(order, fromIndex) {
  for (let i = fromIndex; i < order.length; i++) {
    if (!order[i].dead) return i;
  }
  return -1;
}

export function roundIsOver(order, index) {
  return nextLivingIndex(order, index) === -1;
}

export function livingSide(units, side) {
  return units.filter((u) => !u.dead && u.side === side);
}

export function battleOutcome(units) {
  if (livingSide(units, 'enemy').length === 0) return 'won';
  if (livingSide(units, 'player').length === 0) return 'lost';
  return null;
}

// What the enemy intends to do, in words, for the intent panel. The AI
// refreshes this after every activation so the player can plan around
// telegraphed threats instead of guessing.
export function intentLabel(unit) {
  if (unit.dead) return '—';
  return unit.intent || 'waiting';
}

export function speedTier(unit) {
  if (unit.speed >= 8) return 'swift';
  if (unit.speed >= 6) return 'steady';
  if (unit.speed >= 4) return 'slow';
  return 'ponderous';
}
