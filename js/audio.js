// 합성 효과음 (WebAudio) — 외부 파일 없이 동작
let ctx = null; let master = null; let noiseBuf = null;
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ctx = null; }
}
function noise(dur, { freq = 1200, q = 0.7, type = 'bandpass', gain = 0.5, attack = 0.002, decay = dur, delay = 0, vol } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * (vol ?? 1), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + attack + decay + 0.05);
}
function tone(freq, dur, { type = 'sine', gain = 0.3, slide = 0, delay = 0, attack = 0.005 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
export const sfx = {
  // far: 멀리서 들리는 총성 (숨는 사람 입장)
  shot(far = false) {
    const v = far ? 0.6 : 1;
    noise(far ? 0.5 : 0.35, { freq: far ? 700 : 1800, q: 0.5, gain: 0.9 * v, type: 'lowpass' });
    tone(far ? 90 : 120, 0.35, { type: 'triangle', gain: 0.55 * v, slide: -60 });
    noise(1.1, { freq: 400, q: 0.4, gain: 0.18 * v, type: 'lowpass', delay: 0.05, attack: 0.05 }); // 메아리
  },
  bolt() { tone(900, 0.05, { type: 'square', gain: 0.08 }); noise(0.06, { freq: 3000, gain: 0.25, delay: 0.18 }); tone(700, 0.05, { type: 'square', gain: 0.08, delay: 0.45 }); noise(0.05, { freq: 2600, gain: 0.25, delay: 0.55 }); },
  wood() { noise(0.25, { freq: 900, q: 1.2, gain: 0.7 }); noise(0.12, { freq: 3500, q: 2, gain: 0.35, delay: 0.02 }); tone(180, 0.15, { type: 'triangle', gain: 0.2, slide: -80 }); },
  sand() { noise(0.45, { freq: 500, q: 0.6, gain: 0.55, type: 'lowpass' }); noise(0.6, { freq: 5000, q: 0.5, gain: 0.08, delay: 0.05 }); },
  metal() { tone(620, 0.6, { type: 'triangle', gain: 0.22, slide: -40 }); tone(1340, 0.4, { gain: 0.12 }); noise(0.1, { freq: 4000, q: 3, gain: 0.3 }); },
  boom() {
    noise(1.6, { freq: 220, q: 0.4, gain: 1, type: 'lowpass', attack: 0.004 });
    tone(70, 0.9, { type: 'sine', gain: 0.7, slide: -40 });
    noise(0.35, { freq: 2200, q: 0.5, gain: 0.5 });
    noise(1.4, { freq: 600, q: 0.3, gain: 0.25, type: 'lowpass', delay: 0.15, attack: 0.1 });
  },
  dirt() { noise(0.2, { freq: 600, q: 0.8, gain: 0.35, type: 'lowpass' }); },
  hit(head) {
    tone(head ? 1500 : 1000, 0.08, { type: 'square', gain: 0.18 });
    tone(head ? 2200 : 1400, 0.12, { type: 'square', gain: 0.12, delay: 0.06 });
    noise(0.15, { freq: 300, q: 0.7, gain: 0.5, type: 'lowpass' });
  },
  hurt() { tone(220, 0.25, { type: 'sawtooth', gain: 0.12, slide: -100 }); noise(0.2, { freq: 400, gain: 0.4, type: 'lowpass' }); },
  heal() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'sine', gain: 0.18, delay: i * 0.08 })); },
  whoosh() { noise(0.35, { freq: 2500, q: 0.6, gain: 0.25, attack: 0.15, decay: 0.25 }); },
  tick() { tone(1000, 0.05, { type: 'square', gain: 0.06 }); },
  go() { tone(660, 0.12, { type: 'square', gain: 0.12 }); tone(990, 0.25, { type: 'square', gain: 0.12, delay: 0.12 }); },
  swap() { tone(440, 0.15, { gain: 0.2, slide: 200 }); tone(660, 0.2, { gain: 0.2, slide: 200, delay: 0.12 }); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.2, delay: i * 0.12 })); },
  lose() { [392, 349, 311, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', gain: 0.2, delay: i * 0.18 })); },
  shimmer() { for (let i = 0; i < 6; i++) tone(1200 + Math.random() * 1600, 0.3, { gain: 0.04, delay: i * 0.05 }); },
  step() { noise(0.05, { freq: 700, q: 1, gain: 0.08, type: 'lowpass' }); },
};
