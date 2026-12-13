// synth-audio.js — every sound is synthesized with WebAudio; no files.
//
// Short shaped oscillators and filtered noise: a bowstring snap, a staff
// whoosh, a shield clang, a heal chime, a low drum when the enemy phase
// of the track arrives. A quiet two-note lantern drone loops underneath
// at very low gain. M toggles mute; nothing plays before first input.

let ctx = null;
let master = null;
let muted = false;
let droneStarted = false;

export function audioMuted() { return muted; }
export function toggleMute() { muted = !muted; return muted; }

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.15, freq = 1200, delay = 0, q = 0.8 } = {}) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, { type: 'triangle', gain: 0.08 }); },
  step() { noise(0.05, { gain: 0.05, freq: 500 }); },
  move() { noise(0.16, { gain: 0.06, freq: 700 }); tone(220, 0.12, { type: 'triangle', gain: 0.05, slideTo: 180 }); },
  bow() { noise(0.12, { gain: 0.14, freq: 2400, q: 2 }); tone(880, 0.1, { type: 'triangle', gain: 0.06, slideTo: 440 }); },
  swing() { noise(0.14, { gain: 0.16, freq: 900, q: 1.4 }); },
  hit() { tone(140, 0.16, { type: 'square', gain: 0.12, slideTo: 70 }); noise(0.1, { gain: 0.12, freq: 600 }); },
  crit() { tone(1180, 0.18, { type: 'square', gain: 0.1, slideTo: 590 }); noise(0.16, { gain: 0.16, freq: 1600 }); },
  miss() { noise(0.18, { gain: 0.08, freq: 1800, q: 3 }); },
  fire() { noise(0.4, { gain: 0.18, freq: 800, q: 0.5 }); tone(180, 0.35, { type: 'sawtooth', gain: 0.06, slideTo: 60 }); },
  heal() { tone(523, 0.22, { type: 'sine', gain: 0.1 }); tone(784, 0.3, { type: 'sine', gain: 0.1, delay: 0.09 }); },
  shield() { tone(392, 0.25, { type: 'triangle', gain: 0.14 }); tone(587, 0.3, { type: 'triangle', gain: 0.1, delay: 0.07 }); },
  death() { tone(220, 0.5, { type: 'sawtooth', gain: 0.1, slideTo: 55 }); noise(0.4, { gain: 0.1, freq: 400 }); },
  enemyTurn() { tone(98, 0.35, { type: 'sine', gain: 0.22, slideTo: 73 }); },
  playerTurn() { tone(440, 0.14, { type: 'triangle', gain: 0.09 }); tone(659, 0.18, { type: 'triangle', gain: 0.08, delay: 0.08 }); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.12, delay: i * 0.13 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.11, delay: i * 0.16 })); },
  denied() { tone(160, 0.12, { type: 'square', gain: 0.07 }); },
};

export function startAmbience() {
  if (droneStarted || !ensureContext()) return;
  droneStarted = true;
  const g = ctx.createGain();
  g.gain.value = muted ? 0 : 0.016;
  g.connect(master);
  for (const freq of [110, 164.8]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.connect(g);
    osc.start();
  }
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.008;
  lfo.connect(lfoGain).connect(g.gain);
  lfo.start();
}
