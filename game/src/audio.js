// All sound is synthesized with WebAudio: a puttering prop engine (sawtooth +
// sub oscillator through a low-pass), wind noise that grows with airspeed, and
// little one-shot chimes / thuds for rings, cargo, warnings and landings.

let ctx = null, engineOsc = null, engineSub = null, engineGain = null;
let windSrc = null, windGain = null, master = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 620; filter.Q.value = 2;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
  engineSub = ctx.createOscillator(); engineSub.type = 'square'; engineSub.frequency.value = 28;
  const subGain = ctx.createGain(); subGain.gain.value = 0.55;
  engineOsc.connect(filter); engineSub.connect(subGain); subGain.connect(filter);
  filter.connect(engineGain); engineGain.connect(master);
  engineOsc.start(); engineSub.start();

  // Looping white-noise buffer for wind.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; data[i] = last * 3.2; }
  windSrc = ctx.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
  windSrc.start();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.8;
}
export const isMuted = () => muted;

// Called every frame with throttle 0..1, speed m/s, and whether the engine runs.
export function updateEngine(throttle, speed, running) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = running ? 42 + throttle * 88 : 0;
  engineOsc.frequency.setTargetAtTime(Math.max(1, rpm), t, 0.08);
  engineSub.frequency.setTargetAtTime(Math.max(1, rpm / 2), t, 0.08);
  engineGain.gain.setTargetAtTime(running ? 0.028 + throttle * 0.075 : 0, t, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.16, Math.max(0, (speed - 18) / 260)), t, 0.15);
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  ring() { tone(880, 0.35, 'sine', 0.16); setTimeout(() => tone(1318, 0.45, 'sine', 0.14), 90); },
  cargo() { tone(520, 0.3, 'triangle', 0.15, 780); },
  splash() { tone(300, 0.4, 'sine', 0.12, 90); },
  warn() { tone(196, 0.22, 'square', 0.05); },
  click() { tone(660, 0.07, 'triangle', 0.08); },
  gear() { tone(140, 0.25, 'triangle', 0.12, 90); },
  thud(hard) { tone(hard ? 70 : 95, 0.5, 'sine', hard ? 0.3 : 0.16, 40); },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.15), i * 140)); },
  radio() { tone(1180, 0.06, 'square', 0.035); setTimeout(() => tone(1180, 0.06, 'square', 0.035), 110); },
};
