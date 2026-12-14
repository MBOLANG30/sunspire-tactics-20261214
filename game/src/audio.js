// Sunspire Tactics — every sound is synthesized with WebAudio:
// no audio files, no network. A tiny plucked-string loop under the battle,
// and short effects for moves, strikes, heals and phase banners.

let ctx = null;
let muted = false;
let musicTimer = null;
let step = 0;

// A bright dawn scale for the loop: C major pentatonic, two bars.
const MELODY = [523, 587, 659, 784, 659, 587, 523, 440, 523, 587, 659, 880, 784, 659, 587, 523];
const BASS = [131, 0, 196, 0, 147, 0, 196, 0, 131, 0, 196, 0, 175, 0, 196, 0];

export function audioReady() { return !!ctx; }
export function isMuted() { return muted; }

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  musicTimer = setInterval(playStep, 300);
}

export function toggleMute() {
  muted = !muted;
  if (ctx) { if (muted) ctx.suspend(); else ctx.resume(); }
  return muted;
}

function tone(freq, seconds, type, gain, slideTo) {
  if (!ctx || muted || !freq) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

function noise(seconds, gain, filterFreq) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t);
}

function playStep() {
  if (!ctx || muted) return;
  tone(MELODY[step % MELODY.length], 0.28, 'triangle', 0.045);
  tone(BASS[step % BASS.length], 0.5, 'sine', 0.07);
  step++;
}

export const sfx = {
  select() { tone(880, 0.08, 'triangle', 0.06); },
  move() { noise(0.12, 0.05, 900); },
  confirm() { tone(659, 0.1, 'triangle', 0.07); tone(988, 0.14, 'triangle', 0.06); },
  cancel() { tone(392, 0.1, 'triangle', 0.05, 330); },
  strike() { noise(0.14, 0.16, 2600); tone(220, 0.12, 'square', 0.05, 110); },
  crit() { noise(0.22, 0.2, 3400); tone(1046, 0.2, 'square', 0.06, 523); },
  miss() { noise(0.16, 0.07, 5000); },
  fire() { noise(0.4, 0.18, 700); tone(160, 0.35, 'sawtooth', 0.05, 60); },
  heal() { tone(784, 0.18, 'sine', 0.07); tone(1175, 0.26, 'sine', 0.06); },
  death() { tone(330, 0.4, 'triangle', 0.09, 82); },
  banner() { tone(523, 0.16, 'triangle', 0.08); tone(784, 0.22, 'triangle', 0.08); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.09), i * 140)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.08), i * 170)); },
};
