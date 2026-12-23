import * as THREE from 'three';
import { Kit, plain, pair, job, jobs } from '../kit.js';
import { bustRaw, headRaw, skullForm, EYE, EYE_R, eyeOpening } from '../bodies.js';
import { normalized, plate, plane, sub, inter, union, cyl, torus, offset, poly2, line2, circ2, box2, surfacePoint, smoothstep, noise, clamp, mix, rng, sphere, grad, cmax, box, smax, capsule, hypot } from '../sdf.js';

const head = normalized(headRaw);
export const skinTone = [0.56, 0.3, 0.195];
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

// scalp lifts off along this plane: high on the forehead, low at the back
const scalpCut = plane([0, 11.42, 0], [0, 1, -0.42]);
// ---------- hair masks ----------
const hairSide = poly2([[1.75, 12.2], [1.66, 11.86], [1.2, 11.78], [0.86, 11.6], [0.74, 11.2], [0.6, 10.9], [0.5, 10.45], [0.32, 10.45], [0.3, 10.85], [-0.05, 10.95], [-0.36, 10.75], [-0.44, 10.1], [-0.62, 9.62], [-1.6, 9.5], [-1.6, 13], [1.0, 13]]);
const hairAt = (x, y, z) => { const mid = smoothstep(0.75, 0.25, Math.abs(x)); return hairSide(z - 0.05 + 0.04 * noise(x * 6, y * 6, z * 6), y - mid * 0.06 * (z > 1 ? 1 : 0)); };
const beardAt = (x, y, z) => { // 0..1 density of the goatee and moustache
  if (z < 0.6 || y > 10) return 0;
  const ax = Math.abs(x);
  const goatee = smoothstep(0.52, 0.32, hypot(ax / 1.05, (y - 9.1) / 0.95)) * smoothstep(9.42, 9.3, y);
  const patch = smoothstep(0.12, 0.05, ax) * smoothstep(9.44, 9.38, y) * smoothstep(9.1, 9.3, y);
  const mous = smoothstep(0.075, 0.02, Math.abs(y - (9.75 - ax * ax * 0.55))) * smoothstep(0.56, 0.4, ax) * smoothstep(0.0, 0.07, ax + 0.03);
  const side = smoothstep(0.1, 0.03, Math.abs(ax - 0.5 + (9.4 - y) * 0.12)) * smoothstep(9.7, 9.55, y) * smoothstep(9.0, 9.2, y);
  return clamp(Math.max(goatee, patch, mous, side));
};
const stubbleAt = (x, y, z) => smoothstep(9.85, 9.5, y) * smoothstep(8.45, 8.8, y) * smoothstep(-0.1, 0.4, z) * 0.55;
const lipAt = (x, y, z) => { const ax = Math.abs(x); if (z < 1.45) return 0; const top = 9.635 - 0.06 * Math.abs(ax - 0.1) - ax * ax * 0.45, bot = 9.375 + ax * ax * 0.8; return smoothstep(0, 0.025, top - y) * smoothstep(0, 0.03, y - bot) * smoothstep(0.43, 0.38, ax); };

const skinColor = (f, x, y, z, n) => {
  let c = skinTone.slice();
  const ax = Math.abs(x);
  const red = 0.5 * smoothstep(0.3, 0.0, hypot(ax, y - 10.08, (z - 1.95) * 0.7)) + 0.38 * smoothstep(0.42, 0.05, hypot(ax - 0.62, y - 10.12, (z - 1.45) * 0.6)) + 0.55 * smoothstep(1.08, 1.2, ax) * (y > 9.7 && y < 11 ? 1 : 0);
  c = mix3(c, [0.66, 0.27, 0.19], red);
  c = mix3(c, [0.4, 0.2, 0.15], 0.5 * smoothstep(0.3, 0.12, hypot((ax - 0.5) / 1.1, y - 10.55)) * (z > 1.1 ? 1 : 0)); // orbit
  const e = eyeOpening(x, y); if (z > 1.3 && e < 0.02) c = mix3(c, [0.36, 0.14, 0.11], 0.75 * smoothstep(0.02, 0.0, e));
  c = mix3(c, [0.52, 0.2, 0.17], 0.85 * lipAt(x, y, z));
  c = mix3(c, [0.3, 0.2, 0.14], stubbleAt(x, y, z) * (0.75 + 0.5 * noise(x * 30, y * 30, z * 30)) * (1 - lipAt(x, y, z)));
  c = mix3(c, [0.2, 0.125, 0.08], 0.72 * beardAt(x, y, z) * (1 - lipAt(x, y, z)));
  const br = browAt(x, y, z); c = mix3(c, [0.27, 0.16, 0.09], 0.55 * br);
  c = mix3(c, [0.24, 0.155, 0.09], 0.92 * smoothstep(0.03, -0.12, hairAt(x, y, z)));
  let occ = 0; for (const h of [0.05, 0.14, 0.3]) occ += Math.max(0, h - f(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / h;
  const ao = 1 - 0.55 * clamp(occ / 2), m = 1 + 0.07 * noise(x * 4, y * 4, z * 4) + 0.04 * noise(x * 14, y * 14, z * 14);
  return [c[0] * m * mix(1, ao, 0.75), c[1] * m * ao, c[2] * m * ao];
};
const browAt = (x, y, z) => { if (z < 0.9) return 0; const ax = Math.abs(x), l = line2([[0.17, 10.86], [0.42, 10.945], [0.68, 10.94], [0.88, 10.84]])(ax, y); return smoothstep(0.075, 0.02, l + 0.03 * smoothstep(0.5, 0.9, ax)); };

/** Hair as merged tapered triangular strands grown from random surface points. */
function strands(count, seed, bounds, accept, style) {
  const r = rng(seed), pos = [], nor = [], col = [], idx = [], S = 3; let made = 0, tries = 0;
  while (made < count && tries++ < count * 60) {
    // random ray from the head centre, uniform over the sphere
    const u = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - u * u), dir = [s * Math.cos(a), u, s * Math.sin(a)], o = bounds;
    let t = 3.2; for (let i = 0; i < 60; i++) { const d = headRaw(o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t); if (Math.abs(d) < 0.002) break; t -= d * 0.75; if (t < 0.2) break; }
    const p = [o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t], w = accept(...p);
    if (w <= 0 || r() > w) continue;
    const g = grad(headRaw, ...p, 0.05), gl = hypot(...g), n = g.map((v) => v / gl), st = style(p, n, r);
    if (!st) continue;
    made++;
    const N3 = new THREE.Vector3(...n), D = new THREE.Vector3(...st.dir).normalize(), P = new THREE.Vector3(...p).addScaledVector(N3, -0.02), side = new THREE.Vector3().crossVectors(D, N3).normalize(), base = pos.length / 3;
    if (side.lengthSq() < 0.1) side.set(1, 0, 0);
    const bend = new THREE.Vector3(...st.bend), up = new THREE.Vector3().crossVectors(side, D).normalize();
    const segs = 3;
    for (let k = 0; k <= segs; k++) {
      const q = k / segs, c = P.clone().addScaledVector(D, st.len * q).addScaledVector(bend, st.len * q * q), rad = st.rad * (1 - q * 0.85), sh = st.shade * mix(0.5, 1.15, q);
      for (let e = 0; e < S; e++) { const an = (e / S) * 6.2832, off = side.clone().multiplyScalar(Math.cos(an)).addScaledVector(up, Math.sin(an)), v = c.clone().addScaledVector(off, rad), nn = off.multiplyScalar(0.6).add(N3).normalize(); pos.push(v.x, v.y, v.z); nor.push(nn.x, nn.y, nn.z); col.push(st.col[0] * sh, st.col[1] * sh, st.col[2] * sh); }
      if (k) for (let e = 0; e < S; e++) { const a0 = base + (k - 1) * S + e, a1 = base + (k - 1) * S + ((e + 1) % S); idx.push(a0, a1, a0 + S, a1, a1 + S, a0 + S); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
const blond = [0.27, 0.175, 0.09], fair = [0.14, 0.088, 0.05];
const hairStyle = (p, n, r) => {
  const [x, y, z] = p, top = smoothstep(11.55, 12.15, y), j = () => (r() - 0.5);
  const front = smoothstep(0.6, 1.4, z) * top;
  const len = mix(0.13, 0.3, top) * (0.55 + 0.75 * r()) + front * 0.1 * (1 + noise(x * 4, 1, z * 4));
  const clump = noise(x * 5, 3, z * 5), cl2 = noise(x * 5, 9, z * 5);
  const lie = 0.32 + 0.25 * r(), back = -0.35 * smoothstep(-0.6, 0.6, z), dn = -n[1] + back * n[2]; // combed down, always along the skin
  const down = [-n[0] * dn + n[0] * lie + j() * 0.3, -1 - n[1] * dn + n[1] * lie + j() * 0.2, back - n[2] * dn + n[2] * lie + j() * 0.3];
  const upd = [n[0] * 0.55 + clump * 1.1 + j() * 0.5, n[1] * 0.7 + 0.35, n[2] * 0.3 + 0.55 + cl2 * 1.0 + j() * 0.5];
  return { dir: down.map((v, i) => mix(v, upd[i], top)), bend: [0, mix(-0.1, 0.05, top), 0.18 * top], len, rad: mix(0.009, 0.0135, top), col: mix3(fair, blond, clamp(0.25 + top * 0.75)), shade: (0.6 + 0.6 * r()) * (1 + 0.25 * clump) };
};

export default function build() {
  const k = new Kit('head', { ru: 'Голова', en: 'Head', explode: [0, 2.6, 0] });
  const skinN = normalized(bustRaw);

  // ---------- organic layer ----------
  const face = k.node(k.root, 'head_skin', { kind: 'component', layer: 'skin', ru: 'Лицо, шея и грудь', en: 'Face, Neck & Chest Dermis', explode: [0, 0, 0] });
    const faceSolid = (x, y, z) => { const c = Math.max(scalpCut(x, y, z), y < 7.6 ? (hypot(x / 2.05, (y - 7.6) / 1.95) - 1) * 1.9 : -9); return c > 0.4 ? c : Math.max(bustRaw(x, y, z), c); };
  const eyeHole = (x, y, z) => hypot(Math.abs(x) - EYE[0], y - EYE[1], z - EYE[2]) - EYE_R - 0.004;
  // hollow: implants live in the cavity
  const cavity = (x, y, z) => skinN(x, y, z) + 0.17 - 0.07 * smoothstep(8.2, 7.6, y);
  k.sdf(face, (x, y, z) => { let d = faceSolid(x, y, z); if (d > 0.3) return d; const q = Math.max(Math.min(z - 1.15, y - 9), Math.min(9.7 - y, y - 8.1)); if (d < -0.45 && q < -0.3) return Math.min(-d - 0.17, -q); d = Math.max(d, -eyeHole(x, y, z)); return Math.max(d, -Math.max(q > 0.3 ? 1 : cavity(x, y, z), q)); }, 'skin', { min: [-2.1, 5.6, -2.1], max: [2.1, 12.4, 2.5], res: 0.024, color: skinColor, keep: 0.0012 });
  k.geo(face, job('hair', () => strands(2300, 5, [0, 9.6, 0.7], (x, y, z) => beardAt(x, y, z) * (1 - lipAt(x, y, z)), (p, n, r) => ({ dir: [n[0] * 0.7 + (r() - 0.5) * 0.5, n[1] * 0.4 - 0.9, n[2] * 0.7], bend: [0, -0.15, 0], len: 0.05 + 0.07 * r(), rad: 0.007, col: [0.27, 0.165, 0.1], shade: 0.7 + 0.7 * r() }))), 'hair');
  k.geo(face, job('hair', () => strands(620, 8, [0, 10.4, 0.7], browAt, (p, n, r) => ({ dir: [n[0] * 0.35 + Math.sign(p[0]) * 0.9, 0.3 + (r() - 0.5) * 0.4, n[2] * 0.35], bend: [0, -0.1, 0], len: 0.1 + 0.06 * r(), rad: 0.007, col: [0.3, 0.18, 0.1], shade: 0.7 + 0.5 * r() }))), 'hair');
  k.geo(face, job('hair', () => strands(9000, 11, [0, 10.9, 0.2], (x, y, z) => (scalpCut(x, y, z) < 0 ? smoothstep(0.02, -0.1, hairAt(x, y, z)) * mix(0.35, 1, smoothstep(9.6, 10.5, y)) : 0), hairStyle)), 'hair');

  const eyes = k.node(k.root, 'head_eyes', { kind: 'component', layer: 'skin', ru: 'Глазные яблоки', en: 'Eyeballs', explode: [0, 0, 1.5] });
  for (const s of [1, -1]) {
    const c = [EYE[0] * s, EYE[1], EYE[2]], e = k.node(eyes, `head_eye_${s > 0 ? 'L' : 'R'}`, { pos: c, explode: [0.35 * s, 0, 0] });
    const g = new THREE.SphereGeometry(EYE_R, 48, 32); g.rotateX(Math.PI / 2);
    const p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), q = hypot(p.getX(i), p.getY(i)), a = Math.atan2(p.getY(i), p.getX(i));
      let cc = [0.72, 0.68, 0.64];
      if (z > 0 && q < 0.098) cc = q < 0.036 ? [0.005, 0.005, 0.005] : mix3(mix3([0.2, 0.24, 0.14], [0.17, 0.27, 0.27], smoothstep(0.045, 0.075, q)).map((v) => v * (0.8 + 0.45 * noise(a * 9, q * 20, 1))), [0.02, 0.03, 0.03], smoothstep(0.078, 0.096, q));
      else cc = mix3(cc, [0.6, 0.3, 0.25], 0.5 * smoothstep(0.15, 0.2, q));
      col.push(...cc);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    k.geo(e, g, 'eye');
  }

  const scalp = k.node(k.root, 'head_scalp', { kind: 'component', layer: 'skin', ru: 'Скальп с волосами', en: 'Scalp & Hair', explode: [0, 2.9, -0.3] });
  k.sdf(scalp, (x, y, z) => { const d = headRaw(x, y, z); return d > 0.4 ? d : Math.max(d, -d - 0.09, -scalpCut(x, y, z) + 0.004); }, 'skin', { min: [-1.4, 10.4, -1.5], max: [1.4, 12.7, 2], res: 0.03, color: skinColor });
  k.geo(scalp, job('hair', () => strands(9500, 21, [0, 10.9, 0.2], (x, y, z) => (scalpCut(x, y, z) >= 0 ? smoothstep(0.02, -0.1, hairAt(x, y, z)) : 0), hairStyle)), 'hair');

  // ---------- skull ----------
  const skullS = (x, y, z) => head(x, y, z) + 0.2, skullN = skullS;
  const skull = k.node(k.root, 'head_skull', { kind: 'component', layer: 'core', ru: 'Армированный череп', en: 'Reinforced Skull', explode: [0, 0, 0] });
  const seam = (x, y, z) => Math.min(Math.abs(x) + 0.0, Math.abs(z - 0.75 + 0.08 * Math.sin(x * 9))) - 0.012;
  k.sdf(skull, (x, y, z) => { const d = smax(skullForm(x, y, z) + 0.2, headRaw(x, y, z) + 0.2, 0.1); return d > 0.3 ? d : Math.max(d, 10.45 - y - 0.0, -Math.max(seam(x, y, z), -0.03 - d)); }, 'bone', { min: [-1.4, 10.2, -1.5], max: [1.4, 12.4, 2], res: 0.03 });

  // ---------- subdermal frame ----------
  const seat = (x, y, z) => Math.max(skullForm(x, y, z) + 0.2, head(x, y, z) + 0.2);
  const seatN = normalized(seat);
  const frame = k.node(k.root, 'head_frame', { kind: 'component', implant: true, ru: 'Поддерживающий каркас', en: 'Subdermal Frame', explode: [0, 1.55, 0.2] });
  const top = (pts) => poly2(pts);
  const band = union2(
    (u, v) => Math.max(Math.abs(Math.abs(u) - 0.3 - 0.0 * v) - 0.085, v - 1.25, 0.2 - v),                       // rails to the forehead
    (u, v) => Math.max(Math.abs(v - 0.13) - 0.1, Math.abs(u) - 1.2),                                              // ear to ear arch
    circ2([0, 0.13], 0.3),
    poly2([[-0.62, 1.12], [-0.46, 0.92], [0.46, 0.92], [0.62, 1.12], [0.52, 1.5], [0.32, 1.62], [-0.32, 1.62], [-0.52, 1.5]]),
    (u, v) => Math.abs(line2([[0.45, 1.2], [0.8, 0.85], [1.15, 0.3]])(Math.abs(u), v)) - 0.09);
  const window2 = poly2([[-0.27, 1.32], [0.27, 1.32], [0.22, 1.12], [-0.22, 1.12]]);
  k.sdf(frame, inter((x, y, z) => 0.06 - scalpCut(x, y, z), plate(seatN, { shape: (u, v) => Math.max(band(u, v), -window2(u, v)), axis: 'y', from: 11.0, h: [-0.01, 0.075], ch: 0.022, grooves: [{ shape: (u, v) => Math.min(Math.max(Math.abs(Math.abs(u) - 0.62) - 0.16, Math.abs(v - 0.13) - 0.035), circ2([0, 0.13], 0.2)(u, v)), d: 0.025 }, { shape: (u, v) => Math.max(Math.abs(Math.abs(u) - 0.3) - 0.028, Math.abs(v - 0.62) - 0.2), d: 0.025 }] })), 'steel', { min: [-1.35, 10.9, -0.4], max: [1.35, 12.3, 1.8], res: 0.02 });
  k.screws(frame, 'head_frame', seatN, [[-0.42, 1.42], [0.42, 1.42], [-0.5, 1.1], [0.5, 1.1], [0, 0.13], [0.72, 0.86], [-0.72, 0.86]], { axis: 'y', h: 0.085, r: 0.045, out: 0.8 });

  // ---------- cranial armour ----------
  const cran = k.node(k.root, 'head_cranial', { kind: 'component', implant: true, ru: 'Черепные пластины', en: 'Cranial Armor Plating', explode: [0, 0.9, -2.3] });
  const cOpt = { axis: 'z', side: -1, from: -0.02, h: [0.0, 0.08], ch: 0.025 };
  const cb = { min: [-1.3, 10.1, -1.5], max: [1.3, 12.3, 0.1], res: 0.022 };
  const cT = k.node(cran, 'head_cranial_top', { ru: 'Верхняя пластина', en: 'Upper Plate', explode: [0, 0.55, -0.2] });
  k.sdf(cT, plate(seatN, { ...cOpt, shape: [[-0.95, 12.3], [0.95, 12.3], [0.98, 11.6], [0.55, 11.48], [0.38, 11.2], [-0.38, 11.2], [-0.55, 11.48], [-0.98, 11.6]], grooves: [{ line: [[0, 12.3], [0, 11.2]], w: 0.012, d: 0.03 }, { line: [[-0.6, 12.3], [-0.55, 11.9], [0.55, 11.9], [0.6, 12.3]], w: 0.012, d: 0.03 }] }), 'steel', cb);
  k.screws(cT, 'head_cranial_top', seatN, [[-0.42, 11.62], [0.42, 11.62]], { axis: 'z', side: -1, h: 0.085, r: 0.045 });
  for (const s of [1, -1]) {
    const n = k.node(cran, `head_cranial_side_${s > 0 ? 'L' : 'R'}`, { ru: 'Боковая пластина', en: 'Side Plate', explode: [0.55 * s, -0.05, -0.1] });
    const m = (p) => p.map(([u, v]) => [u * s, v]);
    k.sdf(n, plate(seatN, { ...cOpt, shape: m([[0.02, 11.17], [0.4, 11.17], [0.57, 11.45], [1.0, 11.57], [1.3, 11.5], [1.3, 10.95], [0.85, 10.8], [0.7, 10.55], [0.02, 10.5]]), grooves: [{ line: m([[0.3, 10.5], [0.42, 10.85], [0.75, 11.05], [0.8, 11.5]]), w: 0.012, d: 0.03 }] }), 'steel', cb);
    k.screws(n, `head_cranial_side_${s > 0 ? 'L' : 'R'}`, seatN, m([[0.22, 10.95], [0.7, 11.3]]), { axis: 'z', side: -1, h: 0.085, r: 0.045 });
  }

  // ---------- temple processor ----------
  const tp = [[-0.74, 10.92], [-0.62, 11.2], [-0.2, 11.36], [0.5, 11.28], [0.8, 11.02], [0.62, 10.78], [0.42, 10.83], [0.02, 10.93], [-0.24, 10.76], [-0.36, 10.54], [-0.62, 10.56]];
  const temple = pair(k, k.root, 'head_temple', { kind: 'component', implant: true, ru: 'Височный процессор', en: 'Temple Neural Processor', explode: [1.9, 0.35, 0.1] });
  const tb = { min: [0.5, 10.3, -1.1], max: [1.5, 11.6, 1.1], res: 0.017 };
  const two = (id, meta) => temple.map((t, i) => k.node(t, `${id}_${i ? 'R' : 'L'}`, { ...meta, explode: [meta.explode[0] * (i ? -1 : 1), meta.explode[1], meta.explode[2]] }));
  const base = two('head_temple_board', { ru: 'Плата процессора', en: 'Processor Board', explode: [-0.35, 0, 0] });
  k.sdfPair(...base, plate(head, { shape: offset2(poly2(tp), -0.03), axis: 'x', h: [-0.12, 0.0], ch: 0.01 }), 'black', tb);
  const splitF = [[-0.1, 11.5], [-0.12, 11.12], [-0.05, 10.85], [-0.05, 10.3]];
  const front = [[1, 11.5], ...splitF, [1, 10.3]], tcov = two('head_temple_cover', { ru: 'Передний кожух', en: 'Front Cover', explode: [0.35, 0, 0.25] }), tcov2 = two('head_temple_rear', { ru: 'Задний кожух', en: 'Rear Cover', explode: [0.3, 0, -0.3] });
  const inPoly = poly2(tp), fr = poly2(front);
  k.sdfPair(...tcov, plate(head, { shape: (u, v) => Math.max(inPoly(u, v), fr(u, v) + 0.012), axis: 'x', h: [0.0, 0.07], ch: 0.022, grooves: [{ shape: circ2([0.58, 11.02], 0.115), d: 0.05 }, { shape: box2([0.16, 11.17], [0.17, 0.05]), d: 0.045 }, { line: [[0.05, 11.0], [0.35, 10.98], [0.42, 11.16]], w: 0.01, d: 0.03 }] }), 'gun', tb);
  k.sdfPair(...tcov2, plate(head, { shape: (u, v) => Math.max(inPoly(u, v), -fr(u, v) + 0.012), axis: 'x', h: [0.0, 0.07], ch: 0.022, grooves: [{ line: [[-0.62, 11.08], [-0.34, 10.98], [-0.24, 10.8]], w: 0.01, d: 0.03 }, { shape: box2([-0.52, 10.82], [0.03, 0.055]), d: 0.05 }] }), 'gun', tb);
  const led = two('head_temple_led', { ru: 'Индикаторы', en: 'Status Lens', explode: [0.8, 0, 0.1] });
  k.sdfPair(...led, plate(head, { shape: circ2([0.58, 11.02], 0.085), axis: 'x', h: [0.01, 0.08], ch: 0.02, holes: [circ2([0.58, 11.02], 0.045)] }), 'brass', { ...tb, res: 0.012 });
  k.sdfPair(...led, plate(head, { shape: circ2([0.58, 11.02], 0.042), axis: 'x', h: [0.01, 0.06], ch: 0.01 }), 'ledAmber', { ...tb, res: 0.012, color: plain });
  k.sdfPair(...led, plate(head, { shape: box2([-0.52, 10.82], [0.018, 0.04]), axis: 'x', h: [0.01, 0.045], ch: 0.006 }), 'ledCyan', { ...tb, res: 0.01, color: plain });
  k.sdfPair(...led, plate(head, { shape: box2([0.16, 11.17], [0.15, 0.03]), axis: 'x', h: [0.01, 0.045], ch: 0.006 }), 'glassTeal', { ...tb, res: 0.012, color: plain });

  // ---------- ear modules: cheek chip + neck port ----------
  const ports = pair(k, k.root, 'head_port', { kind: 'component', implant: true, ru: 'Порт сосцевидного отростка', en: 'Mastoid Data Port', explode: [1.5, -0.25, -0.2] });
  const chip = poly2([[0.36, 10.46], [0.56, 10.46], [0.6, 10.12], [0.42, 10.1], [0.38, 10.2]]);
  k.sdfPair(...ports, plate(head, { shape: chip, axis: 'x', h: [-0.06, 0.035], ch: 0.015, grooves: [{ shape: box2([0.46, 10.36], [0.05, 0.025]), d: 0.03 }, { shape: box2([0.48, 10.22], [0.05, 0.012]), d: 0.03 }] }), 'gun', { min: [0.5, 9.9, 0.1], max: [1.4, 10.7, 0.9], res: 0.013 });
  const ps = jobs.mode === 'collect' ? { p: [0, 0, 0], n: [0, 1, 0] } : surfacePoint(skinN, -0.36, 9.68, 'x', 1, 0);
  ports.forEach((n, i) => { const s = i ? -1 : 1, p = [ps.p[0] * s, ps.p[1], ps.p[2]], d = [ps.n[0] * s, ps.n[1], ps.n[2]];
    k.lathe(n, p, d, [[0.0, -0.12], [0.13, -0.12], [0.155, 0.03], [0.14, 0.06], [0.11, 0.065], [0.1, 0.04], [0.085, 0.04], [0.08, 0.075], [0.05, 0.08], [0.045, 0.03], [0, 0.03]], 'gun');
  });

  // ---------- jaw strips ----------
  const jaw = pair(k, k.root, 'head_jaw', { kind: 'component', implant: true, ru: 'Сенсорные шины', en: 'Jawline Sensor Strips', explode: [1.35, -0.75, 0.75] });
  const jawSeat = (x, y, z) => head(x, y, z) + 0.17;
  const jawPoly = poly2([[0.08, 10.0], [0.3, 10.06], [0.42, 9.94], [0.42, 9.62], [0.72, 9.38], [1.02, 9.28], [1.1, 9.16], [1.34, 9.14], [1.38, 8.96], [1.12, 8.88], [0.75, 9.05], [0.32, 9.32], [0.12, 9.5]]);
  const jb = { min: [0.1, 8.7, -0.1], max: [1.2, 10.2, 1.7], res: 0.018 };
  k.sdfPair(...jaw, plate(jawSeat, { shape: jawPoly, axis: 'x', from: 0.15, h: [0, 0.1], ch: 0.028, grooves: [{ shape: box2([1.24, 9.06], [0.07, 0.025]), d: 0.05 }, { line: [[0.2, 9.9], [0.28, 9.6], [0.6, 9.25]], w: 0.012, d: 0.03 }, { line: [[0.8, 9.24], [0.86, 9.1]], w: 0.012, d: 0.03 }] }), 'gun', jb);
  k.sdfPair(...jaw, plate(jawSeat, { shape: box2([1.24, 9.06], [0.055, 0.014]), axis: 'x', from: 0.15, h: [0.04, 0.085], ch: 0.004 }), 'ledAmber', { ...jb, res: 0.01, color: plain });
  jaw.forEach((n, i) => k.screws(n, `head_jaw_${i ? 'R' : 'L'}`, i ? (x, y, z) => jawSeat(-x, y, z) : jawSeat, [[0.24, 9.88], [0.36, 9.42]], { axis: 'x', side: i ? -1 : 1, h: 0.11, r: 0.045 }));

  // ---------- optical socket ----------
  const opt = k.node(k.root, 'head_optic', { kind: 'component', implant: true, ru: 'Оптический интерфейс', en: 'Optical Neural Socket & Port', explode: [-2.0, -0.35, 1.4] });
  const oc = [-EYE[0], EYE[1], EYE[2] - 0.25], Z = [0, 0, 1];
  const ob = k.node(opt, 'head_optic_body', { ru: 'Корпус сокета', en: 'Socket Body', pos: oc });
  k.lathe(ob, [0, 0, -0.5], Z, [[0, 0], [0.12, 0], [0.12, 0.12], [0.17, 0.14], [0.17, 0.22], [0.15, 0.23], [0.15, 0.27], [0.2, 0.29], [0.2, 0.36], [0.18, 0.37], [0.18, 0.4], [0.2, 0.41], [0.2, 0.5], [0.185, 0.52], [0.165, 0.52], [0.15, 0.46], [0, 0.46]], 'gun', 40);
  const lens = k.node(opt, 'head_optic_lens', { ru: 'Линза', en: 'Lens', pos: oc, explode: [0, 0, 0.45] });
  k.lathe(lens, [0, 0, -0.03], Z, [[0.145, 0], [0.145, 0.04], [0.12, 0.05], [0.11, 0.02]], 'brass', 40);
  k.lathe(lens, [0, 0, -0.03], Z, [[0.11, 0.0], [0.09, 0.02], [0.05, 0.032], [0, 0.036]], 'ledAmber', 40);
  const ring = k.node(opt, 'head_optic_ring', { ru: 'LED-кольцо', en: 'LED Ring', pos: oc, explode: [0, 0, 0.9] });
  const arc = []; for (let i = 0; i <= 30; i++) { const a = 0.5 + (i / 30) * 5.3; arc.push([Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.03]); }
  k.tube(ring, arc, 0.011, 'ledCyan', { seg: 60 });

  // ---------- LED light guides on the face ----------
  const guides = k.node(k.root, 'head_led', { kind: 'component', implant: true, ru: 'Световоды лица', en: 'LED Guides', explode: [0, 0.1, 1.15] });
  const lines = [ // [side view polyline (z, y)], from the temple to the cheek and forehead
    [[0.8, 10.86], [0.95, 10.72], [1.02, 10.42], [0.88, 10.2], [1.12, 9.94], [1.36, 10.02], [1.42, 10.28]],
    [[0.62, 10.28], [0.88, 10.2]], [[0.95, 10.72], [1.12, 10.98], [1.34, 11.1], [1.4, 11.18]], [[0.86, 11.72], [1.0, 11.6], [1.16, 11.52]],
  ];
  const leds = [[[1.12, 9.94], [1.22, 9.975], 'ledAmber'], [[1.42, 10.18], [1.42, 10.29], 'ledAmber'], [[1.12, 10.36], [1.26, 10.31], 'ledCyan'], [[1.35, 11.1], [1.41, 11.18], 'ledCyan'], [[1.03, 11.6], [1.14, 11.53], 'gun']];
  const onSkin = (pts, h, step = 0.05) => { if (jobs.mode === 'collect') return [[0, 0, 0], [0, 1, 0]]; const o = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], m = Math.max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = i > 1 ? 1 : 0; j <= m; j++) o.push(surfacePoint(head, mix(a[0], b[0], j / m), mix(a[1], b[1], j / m), 'x', 1, h).p); } return o; };
  for (const s of [1, -1]) {
    const m = (o) => o.map(([x, y, z]) => [x * s, y, z]);
    for (const l of lines) k.tube(guides, m(onSkin(l, 0.001)), 0.011, 'black', { radial: 6 });
    for (const [a, b, mt] of leds) k.tube(guides, m(onSkin([a, b], 0.008, 0.03)), 0.017, mt, { radial: 6 });
  }

  // ---------- neural wiring ----------
  const wires = k.node(k.root, 'head_wires', { kind: 'component', implant: true, ru: 'Микро-кабели и коннекторы', en: 'Neural Wiring & Connectors', explode: [2.1, 0.1, -1.6] });
  [['copper', 0.04], ['copper', 0.035], ['rubber', 0.045]].forEach(([mt, r], i) => {
    const y = 10.55 - i * 0.12, w = k.node(wires, `head_wire_${i + 1}`, { explode: [0.12 * (i - 1), 0, -0.12 * i] }), a = [0.62, y, -0.35], b = [0.6, y, -0.62];
    k.lathe(w, a, [0, 0, -1], [[0, 0], [0.05, 0], [0.055, 0.03], [0.055, 0.12], [0.042, 0.13], [0.042, 0.17], [0.055, 0.18], [0.055, 0.25], [0.035, 0.29]], 'brass', 20);
    k.tube(w, [b, [0.5 - i * 0.06, y - 0.12, -0.72], [0.4 - i * 0.08, 9.7, -0.6], [0.35 - i * 0.1, 9.0, -0.55], [0.4 - i * 0.12, 8.3, -0.6]], r, mt);
  });

  // ---------- throat implant ----------
  const throat = k.node(k.root, 'head_throat', { kind: 'component', implant: true, ru: 'Гортанный модуль', en: 'Laryngeal Vocoder', explode: [0, -0.35, 1.7] });
  const tO = { min: [-0.9, 6.9, 0], max: [0.9, 9.0, 1.9], res: 0.016 };
  const V = (u, v) => { const a = Math.abs(u); return poly2([[0, 7.1], [0.12, 7.1], [0.2, 7.3], [0.52, 8.2], [0.72, 8.62], [0.66, 8.78], [0.54, 8.62], [0.4, 8.1], [0.3, 7.98], [0, 7.98]])(a, v); };
  const inner = poly2([[-0.17, 7.96], [0.17, 7.96], [0.22, 7.82], [0.1, 7.3], [-0.1, 7.3], [-0.22, 7.82]]);
  k.sdf(throat, plate(skinN, { shape: V, axis: 'z', h: [-0.08, 0.07], ch: 0.025, holes: [offset2(inner, 0.012)], grooves: [{ shape: (u, v) => line2([[0.24, 7.55], [0.47, 8.2], [0.62, 8.58]])(Math.abs(u), v) - 0.022, d: 0.03 }] }), 'steel', tO);
  const core = k.node(throat, 'head_throat_core', { ru: 'Вокодер', en: 'Vocoder Core', explode: [0, 0, 0.5] });
  k.sdf(core, plate(skinN, { shape: inner, axis: 'z', h: [-0.08, 0.03], ch: 0.02, raise: [{ shape: poly2([[-0.12, 7.92], [0.12, 7.92], [0.15, 7.8], [0.1, 7.66], [-0.1, 7.66], [-0.15, 7.8]]), h: 0.05, ch: 0.02 }], grooves: [{ shape: box2([0, 7.55], [0.055, 0.025]), d: 0.03 }] }), 'black', tO);
  k.sdf(core, plate(skinN, { shape: box2([0, 7.42], [0.045, 0.07]), axis: 'z', h: [0.0, 0.06], ch: 0.012 }), 'steel', tO);
  return k.root;
}
function offset2(f, r) { return (u, v) => f(u, v) - r; }
function union2(...f) { return (u, v) => Math.min(...f.map((g) => g(u, v))); }
