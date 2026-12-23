import * as THREE from 'three';
import { Kit, plain, wear, aim, placed } from '../kit.js';
import { SHOULDER, ELBOW, WRIST } from '../bodies.js';
import { smin, smax, chain, ellipsoid, capsule, sunion, normalized, noise, smoothstep, clamp, mix, hypot, plate, poly2, line2, box2, box, cmax, union } from '../sdf.js';
import { FINGERS, chainOf } from '../hand.js';
import { skinTone } from './head.js';

const S = [2.88, 6.7, -0.44], E = [4.12, 3.05, -0.5], W = [5.1, -0.22, 0.82];
export const HANDQ = aim(W, [5.12, -2.4, 1.42], [0.35, 0, 1]);
const P = (a, b, t, o = [0, 0, 0]) => a.map((v, i) => mix(v, b[i], t) + o[i]);

const armRaw = sunion(0.28,
  chain([[...S, 0.72], [...P(S, E, 0.45), 0.7], [...P(S, E, 0.85), 0.6], [...E, 0.575], [...P(E, W, 0.22, [0.02, 0, 0.02]), 0.6], [...P(E, W, 0.55), 0.5], [...P(E, W, 0.88), 0.35], [...W, 0.32]], 0.35),
  ellipsoid(P(S, E, 0.52, [-0.05, 0, 0.26]), [0.5, 0.95, 0.46]), ellipsoid(P(S, E, 0.5, [0.0, 0, -0.3]), [0.52, 1.1, 0.42]),
  ellipsoid(P(E, W, 0.18, [0.16, 0.1, 0.18]), [0.42, 0.95, 0.42]), ellipsoid(P(E, W, 0.25, [-0.2, 0, -0.02]), [0.36, 0.95, 0.42]));
const olecranon = ellipsoid([E[0] + 0.12, E[1] - 0.05, E[2] - 0.45], [0.2, 0.26, 0.16]);

const chains = FINGERS.map((f) => ({ f, ...chainOf(f) }));
export const handLocal = (x, y, z) => {
  // palm from four metacarpals plus the thumb pad
  let d = capsule([0, 0.1, 0], [0, -0.35, 0.02], 0.3, 0.32)(x, y, z);
  for (const m of META) d = smin(d, m(x, y, z), 0.2);
  d = smin(d, THENAR(x, y, z), 0.25);
  let g = 9; for (const c of FING) g = Math.min(g, c(x, y, z));
  return smin(d, g, 0.09);
};
const META = FINGERS.filter((f) => !f.thumb).map((f) => capsule([-0.03, -0.25, f.root[2] * 0.45], [f.root[0] - 0.07, f.root[1] + 0.02, f.root[2]], 0.24, 0.185));
const THENAR = ellipsoid([-0.17, -0.62, 0.36], [0.23, 0.5, 0.26]);
const FING = chains.map(({ f, pts }) => {
  const parts = [0, 1, 2].map((i) => capsule(pts[i], pts[i + 1], f.r[i] * 1.0, f.r[Math.min(2, i + 1)] * (i === 2 ? 0.86 : 0.98)));
  const knuckle = [1, 2].map((i) => ellipsoid(pts[i], [f.r[i] * 1.1, f.r[i] * 1.0, f.r[i] * 1.08]));
  return sunion(0.05, ...parts, ...knuckle);
});
const handW = placed(handLocal, W, HANDQ);
export const armSkinRaw = (x, y, z) => { const a = armRaw(x, y, z); let d = y < 1.2 ? smin(a, handW(x, y, z), 0.22) : a; if (y > 2 && y < 4) d = smin(d, olecranon(x, y, z), 0.2); return d - 0.012 * noise(x * 2.5, y * 1.5, z * 2.5) * smoothstep(-0.4, 0.4, y); };

const tone = (f, x, y, z, n) => {
  let c = skinTone.slice(); const red = 0.4 * smoothstep(0.75, 0.2, hypot(x - 4.25, y - 3.0, z + 1.0)) + 0.35 * smoothstep(-1.4, -2.2, y);
  c = c.map((v, i) => mix(v, [0.6, 0.25, 0.18][i], red));
  let occ = 0; for (const h of [0.04, 0.12, 0.28]) occ += Math.max(0, h - f(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / h;
  const ao = 1 - 0.55 * clamp(occ / 2), m = 1 + 0.07 * noise(x * 4, y * 4, z * 4) + 0.05 * noise(x * 12, y * 5, z * 12);
  return [c[0] * m * mix(1, ao, 0.7), c[1] * m * ao, c[2] * m * ao];
};

export default function build() {
  const k = new Kit('armR', { ru: 'Правая рука', en: 'Right Arm', explode: [-2.6, 0, 0] });
  k.mirror = true;
  const skin = k.node(k.root, 'armR_skin', { kind: 'component', layer: 'skin', ru: 'Живая рука', en: 'Organic Arm', explode: [0, 0, 0] });
  const cut = (x, y, z) => y - 5.9;
  k.sdf(skin, (x, y, z) => { const c = cut(x, y, z); return c > 0.4 ? c : Math.max(armSkinRaw(x, y, z), c); }, 'skin', { min: [2.4, 0.4, -1.6], max: [6.2, 6.1, 1.8], res: 0.034, color: tone, keep: 0.0015 });
  k.sdf(skin, (x, y, z) => { return y > 0.8 ? y - 0.5 : armSkinRaw(x, y, z); }, 'skin', { min: [3.6, -3.7, -0.8], max: [6.2, 0.4, 3], res: 0.021, color: tone, keep: 0.0012 });
  // nails
  chains.forEach(({ f, pts, frames }) => {
    const c = new THREE.Vector3(f.r[2] * 0.78, -f.len[2] * 0.78, 0).applyQuaternion(frames[2]).add(new THREE.Vector3(...pts[2])), q = HANDQ.clone().multiply(frames[2]), w = c.clone().applyQuaternion(HANDQ).add(new THREE.Vector3(...W)).toArray();
    k.sdf(skin, placed(ellipsoid([0, 0, 0], [0.03, 0.12, f.r[2] * 0.66]), w, q), 'skin', { min: w.map((v) => v - 0.2), max: w.map((v) => v + 0.2), res: 0.014, color: () => [0.72, 0.46, 0.36] });
  });

  // ---------- hand implants, authored in the hand frame ----------
  const rig = k.node(k.root, 'armR_hand', { kind: 'rig', pos: W });
  const mq = HANDQ.clone(); rig.quaternion.set(mq.x, -mq.y, -mq.z, mq.w); // mirrored rotation
  const guard = k.node(rig, 'armR_guards', { kind: 'component', implant: true, ru: 'Накладки пальцев', en: 'Finger Guards', explode: [1.3, -0.5, 0.2] });
  const hand = normalized(handLocal, 0.03);
  chains.filter((c) => !c.f.thumb).forEach(({ f, pts, frames }, n) => {
    const node = k.node(guard, `armR_guard_${f.id}`, { ru: f.ru, en: f.en, explode: [0.15, -0.25, (1.5 - n) * 0.35] });
    const seg = (i, lift, w, a, b, ch) => placed((x, y, z) => { const L = f.len[i], R = f.r[i] * 1.06, d = Math.max(hypot(x, z) - R, 0) + Math.min(hypot(x, z) - R, 0); return cmax(Math.max(d - lift, -d - 0.03, 0.02 - x), Math.max(Math.abs(z) - R * w, y + L * a, -L * b - y), ch); }, pts[i], frames[i]);
    const mn = [-1.6, -3.4, -1.2], mx = [0.9, -1.0, 1.2];
    k.sdf(node, union(seg(0, 0.07, 0.95, -0.12, 0.86, 0.03), seg(1, 0.06, 0.95, 0.1, 0.84, 0.03), seg(2, 0.055, 0.95, 0.12, 0.8, 0.03)), 'gun', { min: mn, max: mx, res: 0.02 });
    k.sdf(node, union(seg(0, 0.1, 0.5, -0.16, 0.28, 0.03), seg(1, 0.085, 0.45, 0.2, 0.7, 0.02), seg(2, 0.075, 0.4, 0.24, 0.62, 0.02)), 'black', { min: mn, max: mx, res: 0.02 });
    k.sdf(node, union(seg(0, 0.05, 0.75, 0.84, 1.08, 0.02), seg(1, 0.045, 0.75, 0.82, 1.1, 0.02)), 'brass', { min: mn, max: mx, res: 0.02 });
  });
  const led = k.node(rig, 'armR_led', { kind: 'component', implant: true, ru: 'Световоды кисти', en: 'Hand Light Guides', explode: [1.0, 0.6, 0.2] });
  const L = (pts) => line2(pts), glow = [L([[0.44, -1.02], [0.46, -1.24]]), L([[0.15, -1.08], [0.16, -1.3]]), L([[-0.14, -1.05], [-0.16, -1.26]]), L([[-0.39, -0.98], [-0.43, -1.16]]), L([[0.2, -0.62], [-0.14, -0.7]])];
  const wire = [L([[0.36, -0.3], [0.2, -0.62]]), L([[-0.14, -0.7], [-0.36, -0.42]]), L([[0.03, -0.66], [0.03, -0.86]])], hb = { min: [-0.1, -1.6, -0.8], max: [0.7, 0, 0.8], res: 0.013 };
  const D = (a) => (u, v) => Math.min(...a.map((g) => g(u, v)));
  k.sdf(led, plate(hand, { shape: (u, v) => D(glow)(u, v) - 0.02, axis: 'x', h: [-0.03, 0.022], ch: 0.008 }), 'ledAmber', { ...hb, color: plain });
  k.sdf(led, plate(hand, { shape: (u, v) => D(wire)(u, v) - 0.012, axis: 'x', h: [-0.03, 0.01], ch: 0.004 }), 'black', { ...hb, res: 0.011 });
  k.sdf(led, plate(hand, { shape: (u, v) => Math.min(box2([0.38, -0.26], [0.03, 0.06])(u, v), box2([-0.38, -0.38], [0.03, 0.06])(u, v), box2([0.03, -0.9], [0.025, 0.05])(u, v)), axis: 'x', h: [-0.03, 0.03], ch: 0.01 }), 'gun', hb);
  k.mirror = false;
  return k.root;
}
