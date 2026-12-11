// Короткие синтезированные звуки через WebAudio (без файлов).
import { store } from './storage.js';

let ctx = null;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// iOS разрешает звук только после первого касания.
export function unlockAudio() {
  const c = ensure();
  if (!c) return;
  const buf = c.createBuffer(1, 1, 22050);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.connect(c.destination);
  src.start(0);
}

function tone(freq, { at = 0, dur = 0.12, type = 'sine', gain = 0.12, slide = 0 } = {}) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime + at;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const sounds = {
  pick: () => tone(660, { dur: 0.06, type: 'triangle', gain: 0.06 }),
  place: () => tone(520, { dur: 0.09, type: 'triangle', gain: 0.1, slide: 1.3 }),
  draw: () => tone(380, { dur: 0.07, type: 'triangle', gain: 0.06, slide: 1.5 }),
  error: () => {
    tone(220, { dur: 0.16, type: 'square', gain: 0.05, slide: 0.7 });
    tone(180, { at: 0.08, dur: 0.18, type: 'square', gain: 0.04, slide: 0.7 });
  },
  complete: () => [660, 830, 990].forEach((f, i) => tone(f, { at: i * 0.07, dur: 0.18, type: 'sine', gain: 0.1 })),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.11, dur: 0.3, type: 'triangle', gain: 0.1 })),
  hint: () => tone(880, { dur: 0.15, type: 'sine', gain: 0.06, slide: 1.2 }),
};

export function play(name) {
  if (!store.settings.sound) return;
  try {
    sounds[name]?.();
  } catch {
    /* звук не критичен */
  }
}
