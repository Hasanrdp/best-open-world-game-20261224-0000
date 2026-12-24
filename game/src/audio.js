// Procedural sound: wind, footsteps in the grass, page chimes, the lagoon bell.
// No audio files — a few oscillators and filtered noise, started on first input.

let ctx = null, windGain = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.02 * white) / 1.02; data[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 480; filter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0.05;
    src.connect(filter).connect(windGain).connect(ctx.destination);
    src.start();
  } catch { ctx = null; }
}

export function setWind(amount) {
  if (ctx && windGain) windGain.gain.setTargetAtTime(0.03 + Math.min(0.16, amount), ctx.currentTime, 0.4);
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

export const sfx = {
  step: () => tone(90 + Math.random() * 40, 0.07, 'triangle', 0.025),
  splash: () => tone(300 + Math.random() * 200, 0.16, 'sine', 0.05, 0, 140),
  mote: () => { tone(1318, 0.18, 'sine', 0.07); tone(1760, 0.24, 'sine', 0.05, 0.06); },
  page: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.1, i * 0.11)),
  discover: () => { tone(392, 0.4, 'triangle', 0.09); tone(587, 0.55, 'triangle', 0.09, 0.14); },
  talk: () => tone(660 + Math.random() * 120, 0.09, 'square', 0.02),
  board: () => tone(220, 0.22, 'triangle', 0.08, 0, 440),
  bell: () => { tone(196, 2.4, 'sine', 0.16); tone(294, 1.8, 'sine', 0.07); tone(392, 1.2, 'sine', 0.04); },
  fanfare: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.65, 'triangle', 0.11, i * 0.16)),
  gust: () => tone(180, 0.7, 'sawtooth', 0.03, 0, 520),
};
