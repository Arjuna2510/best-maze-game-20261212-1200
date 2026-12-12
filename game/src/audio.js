// Synthesized WebAudio cues — no audio files, no network. The context is created
// lazily on the first user gesture (browser autoplay rules) and M toggles mute.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, duration, type = 'sine', gain = 0.12, slideTo = null) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(env).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

const CUES = {
  step() { tone(150, 0, 0.05, 'triangle', 0.018); },
  chalk() { tone(900, 0, 0.08, 'square', 0.03, 500); },
  key() { tone(880, 0, 0.14, 'triangle', 0.14); tone(1318, 0.09, 0.2, 'triangle', 0.14); },
  gem() { tone(1568, 0, 0.12, 'sine', 0.1); tone(2093, 0.06, 0.16, 'sine', 0.08); },
  unlock() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.14)); },
  locked() { tone(196, 0, 0.16, 'square', 0.07); tone(147, 0.1, 0.2, 'square', 0.07); },
  hurt() { tone(330, 0, 0.25, 'sawtooth', 0.13, 110); },
  waypoint() { tone(1175, 0, 0.12, 'sine', 0.09); },
  clear() { [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.1, 0.26, 'triangle', 0.14)); },
  win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.13, 0.34, 'triangle', 0.15)); },
  gameover() { [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.17, 0.34, 'triangle', 0.13)); },
};

export function playCue(name) {
  if (muted) return;
  const cue = CUES[name];
  if (cue) cue();
}
