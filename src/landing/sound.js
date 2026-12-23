// Small synthesised soundscape, off until the visitor asks for it.
let ctx, out;
export function toggleSound() {
  if (!ctx) {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 220; low.connect(out);
    for (const [f, g] of [[41.2, 0.32], [41.6, 0.28], [61.9, 0.14], [82.7, 0.09]]) { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; a.gain.value = g; o.connect(a).connect(low); o.start(); }
    const lfo = ctx.createOscillator(), k = ctx.createGain(); lfo.frequency.value = 0.07; k.gain.value = 110; lfo.connect(k).connect(low.frequency); lfo.start();
    const b = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), a = ctx.createGain(); n.buffer = b; n.loop = true; hp.type = 'bandpass'; hp.frequency.value = 5200; hp.Q.value = 0.4; a.gain.value = 0.035; n.connect(hp).connect(a).connect(out); n.start(); // rain
  }
  const on = out.gain.value < 0.05; ctx.resume(); out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(on ? 0.3 : 0, ctx.currentTime, 0.4); toggleSound.on = on; return on;
}
export function blip(f = 880, t = 0.06, type = 'square') { if (!toggleSound.on) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(f * 0.6, ctx.currentTime + t); g.gain.setValueAtTime(0.05, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0005, ctx.currentTime + t); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + t); }
