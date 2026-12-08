// Synthetische Sounds (WebAudio) – keine externen Dateien nötig
let ctx = null, master = null, noiseBuf = null, engine = null;
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}
function noise(dur, freq, vol, type = 'lowpass', q = 1) {
  if (!ctx) return;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); const t = ctx.currentTime;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
}
function tone(freq, dur, vol, type = 'sine', slide = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(); o.type = type; const g = ctx.createGain(); const t = ctx.currentTime;
  o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
export const sfx = {
  shot(cat, vol = 1) {
    if (cat === 'heavy' || cat === 'rifle') noise(0.18, 1800, 0.5 * vol);
    else if (cat === 'shotgun') noise(0.3, 1200, 0.7 * vol);
    else if (cat === 'sniper') noise(0.45, 900, 0.8 * vol);
    else if (cat === 'special') tone(900, 0.15, 0.15 * vol, 'sawtooth', -600);
    else if (cat === 'rocket' || cat === 'launch') noise(0.5, 600, 0.4 * vol, 'bandpass');
    else noise(0.12, 2500, 0.4 * vol);
  },
  explosion(vol = 1) { noise(1.4, 300, 1.0 * vol); tone(60, 0.8, 0.5 * vol, 'sine', -30); },
  punch() { noise(0.08, 500, 0.3); },
  coin() { tone(880, 0.1, 0.15, 'square'); setTimeout(() => tone(1320, 0.15, 0.15, 'square'), 90); },
  horn() { tone(400, 0.4, 0.2, 'square'); tone(500, 0.4, 0.15, 'square'); },
  ui() { tone(660, 0.06, 0.08, 'triangle'); },
  alarm() { tone(700, 0.3, 0.12, 'sawtooth', 300); },
  door() { noise(0.2, 400, 0.2); },
  engine(on, rpm = 0) {
    if (!ctx) return;
    if (on && !engine) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
      const g = ctx.createGain(); g.gain.value = 0.05; o.connect(f); f.connect(g); g.connect(master); o.start(); engine = { o, g, f };
    }
    if (!on && engine) { engine.o.stop(); engine = null; }
    if (engine) { engine.o.frequency.value = 40 + rpm * 110; engine.f.frequency.value = 300 + rpm * 900; }
  },
  setVolume(v) { if (master) master.gain.value = v; },
};
