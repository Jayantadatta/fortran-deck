// Machine-room sounds, synthesized with Web Audio (no files): keypunch keys, the card reader, the line printer.
let ctx = null, master = null, noiseBuf = null;
let enabled = localStorage.getItem('deck:sound') !== 'off';
const listeners = new Set();

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.55;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
function ready() {
  if (!enabled) return false;
  if (!init()) return false;
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}
function noise(t, dur, freq, q, gain, type = 'bandpass') {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.02);
}
function tone(t, freq, dur, gain, type = 'sine', bend = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (bend) o.frequency.exponentialRampToValueAtTime(freq * bend, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}

let lastKey = 0;
export const sound = {
  get on() { return enabled; },
  set(on) { enabled = on; localStorage.setItem('deck:sound', on ? 'on' : 'off'); if (on) { ready(); this.click(); } listeners.forEach(f => f(on)); },
  onChange(f) { listeners.add(f); },
  unlock() { if (enabled) init() && ctx.state === 'suspended' && ctx.resume(); },
  // a mechanical keyboard key: sharp click on the way down, a low thock at the bottom, a softer clack on release.
  // Space and Enter are bigger keys (deeper, with a little stabilizer rattle); Backspace is a lighter tap.
  key(kind = 'char') {
    if (!ready()) return;
    const t = ctx.currentTime; if (t - lastKey < 0.018) return; lastKey = t;
    const L = 2.3;                                                  // overall key loudness
    const v = 0.93 + Math.random() * 0.14, big = kind === 'enter' || kind === 'space', back = kind === 'back';
    // press: soft switch click (rounded, not harsh)
    noise(t, 0.014, (big ? 3000 : 4200) * v, 1.1, (big ? 0.12 : 0.14) * L, 'highpass');
    // bottom-out thock: keycap hitting the plate
    const f0 = (big ? 115 : back ? 210 : 175) * v, at = t + 0.005;
    tone(at, f0, big ? 0.07 : 0.055, (big ? 0.16 : 0.11) * L, 'sine', 0.5);
    noise(at, big ? 0.045 : 0.035, 900 * v, 0.8, (big ? 0.2 : 0.15) * L, 'lowpass');
    // hollow plastic body of the case
    noise(at, 0.03, (big ? 1200 : 1700) * v, 5, (big ? 0.08 : 0.07) * L);
    if (big) noise(t + 0.022, 0.02, 2200 * v, 3, 0.05 * L);         // stabilizer rattle
    // release: keycap springing back, softer
    const up = t + (big ? 0.09 : 0.07) + Math.random() * 0.02;
    noise(up, 0.012, 3400 * v, 1.3, 0.06 * L, 'highpass');
    tone(up, (big ? 150 : 240) * v, 0.03, 0.035 * L, 'sine', 0.7);
  },
  click() { if (!ready()) return; const t = ctx.currentTime; noise(t, 0.03, 2600, 4, 0.22); tone(t, 520, 0.05, 0.05, 'triangle'); },
  // the card reader riffling through the deck: one tick per card
  reader(cards = 12) {
    if (!ready()) return;
    const t0 = ctx.currentTime, n = Math.min(cards, 40);
    noise(t0, 0.25 + n * 0.035, 500, 0.6, 0.06, 'lowpass');
    for (let i = 0; i < n; i++) noise(t0 + 0.04 + i * 0.035, 0.025, 4200 + Math.random() * 800, 5, 0.12);
  },
  // the line printer: a short hammer strike per printed line
  printLine() { if (!ready()) return; const t = ctx.currentTime; noise(t, 0.045, 1700, 1.4, 0.2); noise(t + 0.012, 0.03, 5200, 4, 0.08); },
  pass() {
    if (!ready()) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => { tone(t + i * 0.09, f, 0.5, 0.11, 'sine'); tone(t + i * 0.09, f * 2, 0.25, 0.025, 'triangle'); });
  },
  fail() { if (!ready()) return; const t = ctx.currentTime; tone(t, 196, 0.22, 0.14, 'triangle', 0.85); tone(t + 0.13, 146.8, 0.32, 0.13, 'triangle', 0.85); },
  error() { if (!ready()) return; const t = ctx.currentTime; tone(t, 120, 0.16, 0.14, 'sawtooth', 0.8); noise(t, 0.12, 300, 1, 0.08, 'lowpass'); },
  save() { if (!ready()) return; const t = ctx.currentTime; tone(t, 880, 0.08, 0.06, 'sine'); tone(t + 0.07, 1318.5, 0.12, 0.05, 'sine'); },
  whoosh() { if (!ready()) return; const t = ctx.currentTime; const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.22); const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.3); },
};
