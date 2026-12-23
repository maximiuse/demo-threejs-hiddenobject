import * as THREE from 'three';
import { Kit, plain, aim, jobs } from '../kit.js';
import { SHOULDER, ELBOW, WRIST } from '../bodies.js';
import { smin, smax, cmax, ellipsoid, sunion, normalized, smoothstep, hypot, plate, poly2, line2, box2, circ2, box, cyl, torus, union, sub, inter, capsule, chain, surfacePoint, rotated, plane, mix } from '../sdf.js';
import { FINGERS, chainOf } from '../hand.js';

const { abs, max, min, pow } = Math;
const interp = (t) => (y) => { let i = 0; while (i < t.length - 2 && y < t[i + 1][0]) i++; const a = t[i], b = t[i + 1], k = smoothstep(a[0], b[0], y) ; return a.slice(1).map((v, j) => mix(v, b[j + 1], a[0] > b[0] ? 1 - smoothstep(b[0], a[0], y) : k)); };
/** Tapered super-elliptic tube along Y: rows of [y, half width x, half depth z, centre x, centre z]. */
const limb = (rows, n = 2.5) => { const at = interp(rows); return normalized((x, y, z) => { const [a, b, cx, cz] = at(y); return (pow(pow(abs(x - cx) / a, n) + pow(abs(z - cz) / b, n), 1 / n) - 1) * min(a, b); }); };
const sym = (p) => { const f = poly2(p); return (u, v) => f(abs(u), v); };
const X = [1, 0, 0], Z = [0, 0, 1], DN = [0, -1, 0];
const sp = (f, u, v, a, s, h) => (jobs.mode === 'collect' ? { p: [0, 0, 0], n: [0, 1, 0] } : surfacePoint(f, u, v, a, s, h, 3));

export default function build() {
  const k = new Kit('armL', { ru: 'Кибернетическая рука', en: 'Cybernetic Arm', explode: [3.0, 0, 0] });
  const uQ = aim(SHOULDER, ELBOW), fQ = aim(ELBOW, WRIST), hQ = aim(WRIST, [5.05, -2.4, 1.35], [-0.1, 0, 1]);
  const LU = hypot(...ELBOW.map((v, i) => v - SHOULDER[i])), LF = hypot(...WRIST.map((v, i) => v - ELBOW[i]));
  const upper = k.node(k.root, 'armL_upper', { kind: 'rig', pos: SHOULDER, quat: uQ });
  const fore = k.node(upper, 'armL_fore', { kind: 'rig', pos: [0, -LU, 0], quat: uQ.clone().invert().multiply(fQ), explode: [0.1, -1.7, 0] });
  const hand = k.node(fore, 'armL_hand', { kind: 'rig', pos: [0, -LF, 0], quat: fQ.clone().invert().multiply(hQ), explode: [0, -1.9, 0] });

  // =============== shoulder ===============
  const sh = k.node(upper, 'armL_shoulder', { kind: 'component', implant: true, ru: 'Плечевой сустав', en: 'Shoulder Actuator & Joint Assembly', explode: [0.3, 1.5, 0] });
  const paul = normalized(sunion(0.4, ellipsoid([0.02, -0.12, 0], [0.86, 0.98, 1.0]), ellipsoid([0.2, -0.75, 0], [0.62, 1.0, 0.78])));
  const pb = { min: [-1.1, -2.0, -1.3], max: [1.2, 1.2, 1.3], res: 0.026 };
  const split = [[-0.2, 0.66], [0.1, 0.2], [0.32, -0.2], [0.52, -0.75], [0.6, -1.2]];
  const cap = k.node(sh, 'armL_shoulder_cap', { ru: 'Внешний кожух плеча', en: 'Outer Cap', explode: [1.3, 0.55, 0] });
  k.sdf(cap, plate(paul, { shape: [[-0.55, 1.2], ...split.map(([u, v]) => [u + 0.014, v]), [0.72, -1.42], [1.4, -1.42], [1.4, 1.2]], side: 0, h: [-0.09, 0.03], ch: 0.035  }), 'gun', pb);
  k.sdf(cap, plate(paul, { shape: box2([0, 0.02], [0.17, 0.2], 0.03), axis: 'x', h: [0, 0.055], ch: 0.025, grooves: [{ shape: box2([0, 0.02], [0.11, 0.14], 0.02), d: 0.03 }] }), 'steel', pb);
  k.sdf(cap, plate(paul, { shape: (u, v) => abs(box2([0, -0.72], [0.24, 0.42], 0.05)(u, v)) - 0.013, axis: 'x', h: [0, 0.04], ch: 0.008 }), 'black', pb);
  k.sdf(cap, plate(paul, { shape: box2([0.2, 0], [0.22, 0.2], 0.03), axis: 'y', h: [0, 0.05], ch: 0.02 }), 'steel', pb);
  for (const s of [1, -1]) {
    const n = k.node(sh, `armL_shoulder_plate_${s > 0 ? 'F' : 'B'}`, { ru: s > 0 ? 'Передняя пластина' : 'Задняя пластина', en: s > 0 ? 'Front Plate' : 'Rear Plate', explode: [-0.1, 0, 1.2 * s] });
    k.sdf(n, plate(paul, { shape: [[-0.86, 0.5], [-0.62, 0.62], [-0.3, 0.55], ...split.slice(1), [0.72, -1.42], [0.72, -1.72], [0.4, -1.55], [0.02, -1.02], [-0.45, -0.66], [-0.72, -0.25], [-0.9, 0.1]], side: s, h: [-0.06, 0.065], ch: 0.04 }), 'steel', pb);
    k.screws(n, `armL_shoulder_plate_${s > 0 ? 'F' : 'B'}`, paul, [[-0.62, 0.36], [0.1, -0.72]], { side: s, h: 0.07, r: 0.065 });
    const d = k.node(sh, `armL_shoulder_disc_${s > 0 ? 'F' : 'B'}`, { ru: 'Поворотный диск', en: 'Pivot Disc', explode: [0, 0, 1.75 * s] }), q = sp(paul, 0.06, 0.24, 'z', s, 0.0);
    k.lathe(d, q.p, q.n, [[0.26, -0.2], [0.26, 0.08], [0.235, 0.11], [0.2, 0.11], [0.19, 0.07], [0.165, 0.07]], 'gun', 40);
    k.lathe(d, q.p, q.n, [[0.165, 0.05], [0.16, 0.12], [0.12, 0.13], [0.11, 0.08], [0.085, 0.08]], 'brass', 40);
    k.lathe(d, q.p, q.n, [[0.085, 0.06], [0.08, 0.14], [0.03, 0.15], [0, 0.12]], 'steel', 32);
    k.sdf(cap, plate(paul, { shape: [[0.52, -1.1], [0.6, -1.0], [0.68, -1.3], [0.62, -1.36]], side: s, h: [-0.02, 0.045], ch: 0.01 }), 'ledCyan', { ...pb, min: [0.3, -1.6, s > 0 ? 0 : -1.2], max: [0.9, -0.8, s > 0 ? 1.2 : 0], res: 0.018, color: plain });
  }
  const ring = k.node(sh, 'armL_shoulder_ring', { ru: 'Монтажное кольцо', en: 'Mounting Ring', explode: [-1.6, 0.3, 0] }), RO = [-0.62, 0.02, 0];
  k.lathe(ring, RO, X, [[0.6, -0.16], [0.78, -0.16], [0.82, -0.12], [0.82, 0.1], [0.78, 0.14], [0.66, 0.14], [0.64, 0.06], [0.58, 0.06], [0.58, -0.16], [0.6, -0.16]], 'steel', 56);
  k.lathe(ring, RO, X, [[0, -0.1], [0.56, -0.1], [0.56, 0.04], [0.42, 0.04], [0.4, 0.12], [0, 0.12]], 'gun', 48);
  for (const [u, id] of [[1, 'T'], [-1, 'B']]) {
    const b = k.node(ring, `armL_shoulder_bracket_${id}`, { ru: 'Кронштейн', en: 'Mount Bracket', explode: [-0.4, 0.7 * u, 0.3] });
    k.sdf(b, (x, y, z) => cmax(max(poly2([[-1.45, 0.72 * u], [-1.3, 0.56 * u], [-0.85, 0.62 * u], [-0.5, 0.66 * u], [-0.5, 0.88 * u], [-0.9, 0.86 * u], [-1.32, 0.9 * u]].slice()[u > 0 ? 'slice' : 'reverse']())(x, y), -circ2([-1.3, 0.73 * u], 0.055)(x, y)), abs(z) - 0.14, 0.03), 'steel', { min: [-1.7, -1.1, -0.4], max: [-0.3, 1.1, 0.4], res: 0.024 });
  }
  const joint = k.node(sh, 'armL_shoulder_ball', { ru: 'Привод плеча', en: 'Shoulder Drive', explode: [0, -0.5, 0] });
  k.sdf(joint, union(ellipsoid([0, -0.05, 0], [0.62, 0.62, 0.62]), cyl([0, -0.75, 0], 0.4, 0.5, 'y', 0.05), torus([0, -0.7, 0], 0.4, 0.05), torus([0, -0.9, 0], 0.4, 0.05), torus([0, -1.1, 0], 0.4, 0.05)), 'black', { min: [-0.8, -1.4, -0.8], max: [0.8, 0.8, 0.8], res: 0.03 });

  // =============== upper arm ===============
  const U = limb([[-0.9, 0.6, 0.6, -0.06, 0], [-1.7, 0.69, 0.7, -0.05, 0], [-2.5, 0.66, 0.68, -0.03, 0], [-3.2, 0.54, 0.56, 0, 0], [-3.7, 0.46, 0.48, 0, 0]]);
  const ub = { min: [-1, -4.1, -1], max: [1, -0.7, 1], res: 0.025 };
  const bic = k.node(upper, 'armL_bicep', { kind: 'component', implant: true, ru: 'Привод бицепса', en: 'Bicep Mechanical Framework', explode: [0, -0.35, 0.3] });
  const bf = k.node(bic, 'armL_bicep_frame', { ru: 'Несущий каркас', en: 'Load Frame' });
  k.sdf(bf, union(cyl([0, -2.3, -0.05], 0.2, 1.5, 'y', 0.04), box([0, -1.25, 0], [0.42, 0.1, 0.42], 0.06), box([0, -3.35, 0], [0.4, 0.12, 0.36], 0.06), box([0, -2.3, -0.02], [0.3, 0.09, 0.3], 0.05)), 'gun', { ...ub, res: 0.03 });
  for (const [x, z] of [[0.28, 0.2], [-0.28, 0.2], [0.28, -0.24], [-0.28, -0.24]]) k.lathe(bf, [x, -1.0, z], DN, [[0, 0], [0.075, 0], [0.075, 2.5], [0, 2.5]], 'chromeRod', 20);
  const bs = k.node(bic, 'armL_bicep_shell', { ru: 'Кожух бицепса', en: 'Bicep Shell', explode: [-0.35, 0, 1.5] });
  const front = [[-1.2, -1.22], [-0.42, -1.12], [0.28, -1.12], [0.4, -1.25], [0.46, -2.4], [0.38, -3.05], [0.2, -3.3], [-0.42, -3.3], [-1.2, -2.95]];
  k.sdf(bs, plate(U, { shape: front, from: -0.12, h: [-0.12, 0.0], ch: 0.045, grooves: [{ shape: (u, v) => abs(poly2([[-0.42, -1.05], [-0.1, -1.05], [-0.1, -1.5], [-0.17, -1.6], [-0.35, -1.6], [-0.42, -1.5]])(u, v)) - 0.02, d: 0.05 }, { shape: (u, v) => abs(poly2([[-0.36, -2.78], [-0.06, -2.78], [0.02, -3.18], [-0.32, -3.18]])(u, v)) - 0.02, d: 0.05 }] }), 'black', ub);
  k.sdf(bs, plate(U, { shape: [[-1.2, -2.98], [-0.42, -3.33], [0.21, -3.33], [0.4, -3.08], [0.44, -3.16], [0.26, -3.48], [-0.44, -3.48], [-1.2, -3.14]], from: -0.12, h: [-0.12, 0.03], ch: 0.03 }), 'steel', ub);
  k.sdf(bs, plate(U, { shape: box2([-0.17, -2.98], [0.11, 0.13], 0.02), h: [-0.03, 0.02], ch: 0.015 }), 'gun', ub);

  // =============== outer shells of the upper arm (rear + side) ===============
  const us = k.node(upper, 'armL_triceps', { kind: 'component', implant: true, ru: 'Внешний кожух плеча', en: 'Outer Shell & Chrome Armor: Triceps', explode: [0.35, -0.25, -2.1] });
  const back = [[-1.2, -1.3], [-0.62, -1.08], [0.62, -1.08], [1.2, -1.3], [1.2, -3.0], [0.62, -3.45], [0.34, -3.0], [0.3, -2.5], [0.18, -2.3], [-0.18, -2.3], [-0.3, -2.5], [-0.34, -3.0], [-0.62, -3.45], [-1.2, -3.0]];
  const usA = k.node(us, 'armL_triceps_shell', { ru: 'Оболочка трицепса', en: 'Triceps Shell' });
  k.sdf(usA, plate(U, { shape: back, side: -1, from: -0.14, h: [-0.09, 0.05], ch: 0.045, grooves: [{ shape: (u, v) => abs(sym([[0, -1.0], [0.22, -1.0], [0.2, -1.95], [0.12, -2.08], [0, -2.08]])(u, v)) - 0.014, d: 0.04 }, { shape: (u, v) => abs(box2([0, -1.68], [0.11, 0.2], 0.04)(u, v)) - 0.018, d: 0.04 }, { line: [[0.95, -1.2], [0.6, -2.2], [0.75, -3.2]], w: 0.012, d: 0.03 }] }), 'steel', ub);
  k.screws(usA, 'armL_triceps_shell', U, [[0.12, -1.24], [-0.45, -2.1], [0.45, -2.6]], { side: -1, h: 0.055, r: 0.045 });
  const usB = k.node(us, 'armL_triceps_link', { ru: 'Локтевая тяга', en: 'Elbow Link', explode: [0, -0.5, -0.6] });
  k.sdf(usB, plate(U, { shape: sym([[0, -2.55], [0.2, -2.55], [0.27, -3.1], [0.27, -3.62], [0.18, -3.75], [0, -3.75]]), side: -1, from: -0.1, h: [-0.12, 0.06], ch: 0.045 }), 'steel', ub);
  k.sdf(usB, plate(U, { shape: (u, v) => max(poly2([[0, -2.98], [0.1, -3.16], [-0.1, -3.16]])(u, v), -poly2([[0, -3.03], [0.055, -3.135], [-0.055, -3.135]])(u, v)), side: -1, h: [0.05, 0.07], ch: 0.004 }), 'paintRed', { ...ub, res: 0.014, color: plain });

  // =============== elbow ===============
  const el = k.node(upper, 'armL_elbow', { kind: 'component', implant: true, ru: 'Локтевой шарнир', en: 'Elbow Rotary Hinge Unit', explode: [0, -1.05, 0] });
  const EO = [0, -LU, 0], hub = k.node(el, 'armL_elbow_hub', { ru: 'Поворотный блок', en: 'Rotary Block', pos: EO });
  k.sdf(hub, union(cyl([0, 0, 0], 0.33, 0.5, 'x', 0.04), box([0, 0.3, -0.02], [0.2, 0.4, 0.24], 0.06), sub(cyl([0, 0.02, -0.04], 0.46, 0.27, 'x', 0.06), box([0, -0.1, 0.5], [0.5, 0.5, 0.35], 0.05))), 'steel', { min: [-0.8, -0.7, -0.8], max: [0.8, 1, 0.8], res: 0.025 });
  k.sdf(hub, union(torus([0.36, 0, 0], 0.33, 0.035, 'x'), torus([-0.36, 0, 0], 0.33, 0.035, 'x'), box([0, 0.12, -0.5], [0.12, 0.06, 0.03], 0.02)), 'brass', { min: [-0.6, -0.5, -0.7], max: [0.6, 0.5, 0.5], res: 0.02 });
  for (const s of [1, -1]) {
    const d = k.node(el, `armL_elbow_disc_${s > 0 ? 'O' : 'I'}`, { ru: 'Диск шарнира', en: 'Hinge Disc', explode: [1.15 * s, 0, 0], pos: EO });
    k.lathe(d, [0.5 * s, 0, 0], [s, 0, 0], [[0.28, -0.02], [0.36, 0], [0.38, 0.03], [0.38, 0.13], [0.35, 0.17], [0.3, 0.17], [0.29, 0.13], [0.26, 0.13]], 'steel', 44);
    k.lathe(d, [0.5 * s, 0, 0], [s, 0, 0], [[0.26, 0.1], [0.25, 0.19], [0.2, 0.2], [0.19, 0.14], [0.15, 0.14]], 'gun', 40);
    k.lathe(d, [0.5 * s, 0, 0], [s, 0, 0], [[0.15, 0.12], [0.14, 0.21], [0.09, 0.22], [0.08, 0.16], [0, 0.16]], 'brass', 36);
  }

  // =============== forearm ===============
  const F = limb([[0.1, 0.44, 0.46, 0, 0], [-0.45, 0.58, 0.58, 0.02, 0], [-1.1, 0.64, 0.62, 0.02, 0], [-2.1, 0.5, 0.5, 0, 0], [-3.0, 0.4, 0.4, 0, 0], [-3.5, 0.38, 0.38, 0, 0]]);
  const fb = { min: [-0.9, -3.6, -0.9], max: [0.9, 0.3, 0.9], res: 0.025 };
  const ff = k.node(fore, 'armL_forearm', { kind: 'component', implant: true, ru: 'Предплечье и поршни', en: 'Forearm Structural Frame & Hydraulic Pistons', explode: [0, -0.3, 0.2] });
  const fr = k.node(ff, 'armL_forearm_frame', { ru: 'Каркас предплечья', en: 'Structural Frame' });
  k.sdf(fr, union(cyl([0, -1.9, -0.12], 0.15, 1.5, 'y', 0.03), box([0, -0.62, 0.0], [0.3, 0.28, 0.32], 0.08), box([0, -1.35, -0.1], [0.36, 0.07, 0.3], 0.04), box([0, -2.4, -0.1], [0.3, 0.06, 0.26], 0.04), box([0, -3.2, -0.02], [0.24, 0.08, 0.24], 0.04)), 'gun', fb);
  k.sdf(fr, plate(F, { shape: [[-0.2, -0.32], [0.17, -0.32], [0.2, -1.0], [0.26, -1.24], [0.1, -1.4], [-0.12, -1.36], [-0.22, -1.1]], h: [-0.16, -0.02], ch: 0.035, grooves: [{ line: [[-0.2, -0.66], [0.2, -0.66]], w: 0.012, d: 0.04 }, { shape: (u, v) => min(...[-0.1, -0.03, 0.04, 0.11].map((c) => box2([c, -0.5], [0.014, 0.06])(u, v))), d: 0.03 }] }), 'black', fb);
  k.sdf(fr, plate(F, { shape: box2([0.01, -0.88], [0.12, 0.13], 0.01), h: [-0.05, -0.012], ch: 0.01, holes: [(u, v) => abs(poly2([[0.01, -0.79], [0.09, -0.95], [-0.07, -0.95]])(u, v)) - 0.008] }), 'paintRed', { ...fb, res: 0.014, color: plain });
  k.sdf(fr, union(box([0.36, -0.36, 0.06], [0.06, 0.32, 0.2], 0.05), box([-0.36, -0.36, 0.06], [0.06, 0.32, 0.2], 0.05)), 'brass', fb);
  for (const [i, x, z, r] of [[1, 0.02, 0.24, 0.115], [2, 0.2, -0.05, 0.12], [3, -0.2, -0.08, 0.1]]) {
    const p = k.node(ff, `armL_piston_${i}`, { ru: 'Гидропоршень', en: 'Hydraulic Piston', explode: [(x - 0.05) * 3.4, -0.2, 0.75 + z] }), a = [x, -1.28, z];
    k.lathe(p, a, DN, [[0, 0], [r * 0.8, 0], [r, 0.05], [r, 0.18], [r * 0.85, 0.2]], 'steel', 28);
    k.lathe(p, a, DN, [[r * 0.85, 0.19], [r * 1.12, 0.22], [r * 1.12, 0.34], [r * 0.95, 0.36], [r * 1.05, 0.4], [r * 1.05, 0.5], [r * 0.9, 0.53]], 'brass', 28);
    k.lathe(p, a, DN, [[r * 0.9, 0.52], [r * 0.9, 1.12], [r * 0.7, 1.15]], 'gun', 28);
    k.lathe(p, a, DN, [[r * 0.75, 1.1], [r * 1.08, 1.13], [r * 1.08, 1.21], [r * 0.5, 1.24]], 'brass', 28);
    k.lathe(p, a, DN, [[r * 0.5, 1.2], [r * 0.5, 1.95], [0, 1.95]], 'chromeRod', 20);
  }

  const os = k.node(fore, 'armL_shells', { kind: 'component', implant: true, ru: 'Внешние защитные кожухи', en: 'Outer Shell & Chrome Armor Panels', explode: [0.1, -0.35, -0.2] });
  const openR = [[0.24, 0.3], [0.17, -0.1], [0.23, -0.62], [0.24, -1.0], [0.33, -1.3], [0.3, -2.0], [0.2, -2.85], [0.12, -3.02]], openL = [[-0.12, -3.02], [-0.24, -2.5], [-0.3, -1.9], [-0.18, -1.35], [-0.24, -1.0], [-0.24, -0.6], [-0.2, -0.1], [-0.27, 0.3]];
  const s1 = k.node(os, 'armL_shell_outer', { ru: 'Наружная панель', en: 'Lateral Panel', explode: [1.75, 0, 0.35] });
  const lat = poly2([...openR, [0.12, -3.36], [1.2, -3.36], [1.2, 0.3]]);
  const latP = plate(F, { shape: lat, side: 0, h: [-0.06, 0.05], ch: 0.04 }), SG = line2([[0.62, -0.5], [0.12, -1.15], [0.1, -2.2], [-0.12, -2.6], [-0.12, -3.4]]);
  k.sdf(s1, (x, y, z) => { const d = latP(x, y, z), g = max(SG(z, y) - 0.012, 0.02 - F(x, y, z)); return smax(max(d, -g), y + 0.02 + 0.28 * smoothstep(0.32, 0.12, abs(z)), 0.03); }, 'steel', { ...fb, min: [0, -3.6, -0.9] });
  k.screws(s1, 'armL_shell_outer', F, [[0.36, -0.42], [0.42, -1.55], [0.22, -3.2]], { h: 0.055, r: 0.05 });
  const s2 = k.node(os, 'armL_shell_inner', { ru: 'Внутренняя панель', en: 'Medial Panel', explode: [-1.75, 0, 0.35] });
  const med = poly2([[-1.2, 0.3], [-1.2, -3.36], [-0.12, -3.36], ...openL]);
  const medP = plate(F, { shape: med, side: 0, h: [-0.06, 0.04], ch: 0.04 });
  k.sdf(s2, (x, y, z) => smax(medP(x, y, z), y + 0.02 + 0.28 * smoothstep(0.32, 0.12, abs(z)), 0.03), 'gun', { ...fb, max: [0, 0.3, 0.9] });
  const s3 = k.node(os, 'armL_shell_rear', { ru: 'Задняя панель', en: 'Dorsal Panel', explode: [0, 0.1, -1.7] });
  k.sdf(s3, plate(F, { shape: sym([[0, -0.36], [0.14, -0.3], [0.42, 0.0], [0.5, -0.1], [0.36, -0.7], [0.2, -1.05], [0.24, -3.1], [0.16, -3.3], [0, -3.3]]), side: -1, from: -0.05, h: [0.045, 0.12], ch: 0.04, grooves: [{ line: [[-0.4, -1.08], [0.4, -1.08]], w: 0.012, d: 0.04 }, { shape: box2([0.05, -1.95], [0.085, 0.5], 0.08), d: 0.09 }] }), 'steel', fb);
  k.sdf(s3, plate(F, { shape: capsule2([0.05, -1.55], [0.05, -2.35], 0.045), side: -1, h: [0.0, 0.085], ch: 0.02 }), 'copper', { ...fb, res: 0.02 });
  k.sdf(s3, plate(F, { shape: (u, v) => max(poly2([[0, -0.52], [0.12, -0.74], [-0.12, -0.74]])(u, v), -box2([0, -0.655], [0.012, 0.045])(u, v)), side: -1, h: [0.11, 0.13], ch: 0.005 }), 'paintAmber', { ...fb, res: 0.014, color: plain });
  k.sdf(s3, plate(F, { shape: box2([-0.12, -2.98], [0.05, 0.09]), side: -1, h: [0.11, 0.125], ch: 0.004 }), 'paintRed', { ...fb, res: 0.014, color: plain });

  // =============== wrist ===============
  const wr = k.node(fore, 'armL_wrist', { kind: 'component', implant: true, ru: 'Запястный механизм', en: 'Wrist Servo Ring & Rotary Core', explode: [0, -0.95, 0] });
  const band = (y0, y1, r) => [[r - 0.05, y0], [r, y0], [r + 0.03, y0 + 0.03], [r + 0.03, y1 - 0.03], [r, y1], [r - 0.05, y1], [r - 0.06, y0 + 0.02], [r - 0.05, y0]];
  const wr1 = k.node(wr, 'armL_wrist_ring', { ru: 'Сервокольцо', en: 'Servo Ring', explode: [0, 0.25, 0] });
  k.lathe(wr1, [0, -3.2, 0], DN, band(0, 0.26, 0.42), 'steel', 48);
  for (const a of [0.5, 2.1, 3.7, 5.3]) k.screw(wr1, `armL_wrist_ring_s${a * 10}`, [Math.cos(a) * 0.45, -3.33, Math.sin(a) * 0.45], [Math.cos(a), 0, Math.sin(a)], 0.045, 'gun', 0.5);
  const wc = k.node(wr, 'armL_wrist_core', { ru: 'Роторное ядро', en: 'Rotary Core', explode: [0, -0.3, 0] });
  k.sdf(wc, union(cyl([0, -LF + 0.05, 0], 0.2, 0.33, 'z', 0.03), cyl([0, -3.4, 0], 0.2, 0.18, 'y', 0.03)), 'gun', { min: [-0.5, -4, -0.6], max: [0.5, -3, 0.6], res: 0.022 });
  k.sdf(wc, (x, y, z) => { const a = Math.atan2(y + LF - 0.05, x), r = hypot(x, y + LF - 0.05); return min(cmax(r - 0.235 - 0.012 * Math.sign(Math.sin(a * 18)), abs(abs(z) - 0.2) - 0.05, 0.01), cmax(r - 0.15, abs(z) - 0.4, 0.02)); }, 'brass', { min: [-0.4, -4.1, -0.5], max: [0.4, -3.2, 0.5], res: 0.018 });

  // =============== hand ===============
  const pm = k.node(hand, 'armL_palm', { kind: 'component', implant: true, ru: 'Кисть и пястный блок', en: 'Palm Housing', explode: [0, -0.35, 0] });
  const palmF = normalized(sunion(0.16, ...FINGERS.filter((f) => !f.thumb).map((f) => capsule([0, -0.3, f.root[2] * 0.6], [f.root[0] - 0.05, f.root[1] + 0.06, f.root[2]], 0.22, 0.19)), ellipsoid([-0.12, -0.62, 0.34], [0.22, 0.44, 0.24])), 0.03);
  const hb = { min: [-0.6, -1.9, -1], max: [0.6, 0.1, 1.1], res: 0.02 };
  k.sdf(pm, palmF, 'black', hb);
  const dz = k.node(pm, 'armL_palm_dorsal', { ru: 'Тыльная пластина', en: 'Dorsal Plate', explode: [1.0, 0, 0] });
  k.sdf(dz, plate(palmF, { shape: [[-0.42, -0.12], [0.42, -0.12], [0.6, -0.5], [0.62, -1.0], [0.44, -1.18], [0.12, -1.24], [-0.3, -1.16], [-0.6, -0.98], [-0.6, -0.5]], axis: 'x', h: [0, 0.07], ch: 0.035, grooves: [{ line: [[0.3, -0.1], [0.24, -0.5], [0.42, -0.8], [0.4, -1.2]], w: 0.012, d: 0.035 }, { line: [[-0.36, -0.1], [-0.3, -0.7], [-0.44, -1.1]], w: 0.012, d: 0.035 }] }), 'steel', hb);
  k.screws(dz, 'armL_palm_dorsal', palmF, [[0.02, -0.34], [0.42, -0.62], [-0.44, -0.62]], { axis: 'x', h: 0.075, r: 0.042 });
  k.sdf(dz, plate(palmF, { shape: (u, v) => min(...[0, 1, 2, 3].map((i) => box2([-0.05, -0.62 - i * 0.12], [0.035, 0.025])(u, v))), axis: 'x', h: [0.05, 0.085], ch: 0.005 }), 'ledAmber', { ...hb, res: 0.013, color: plain });
  const pz = k.node(pm, 'armL_palm_inner', { ru: 'Ладонная пластина', en: 'Palmar Plate', explode: [-1.0, 0, 0] });
  k.sdf(pz, plate(palmF, { shape: [[-0.4, -0.18], [0.3, -0.18], [0.24, -0.9], [0.5, -1.25], [0.1, -1.34], [-0.45, -1.2]], axis: 'x', side: -1, h: [0, 0.05], ch: 0.03 }), 'gun', hb);
  const fingers = k.node(hand, 'armL_fingers', { kind: 'component', implant: true, ru: 'Механические пальцы', en: 'Articulated Cyber-Fingers & Micro-Servos', explode: [0, -0.8, 0] });
  FINGERS.forEach((f, n) => {
    const c = chainOf(f); let parent = fingers;
    c.quats.forEach((q, i) => {
      const L = f.len[i], R = f.r[i], j = k.node(parent, `armL_${f.id}_${i + 1}`, { ru: i ? `${f.ru}, фаланга ${i + 1}` : f.ru, en: i ? `${f.en}, phalanx ${i + 1}` : f.en, pos: i ? [0, -f.len[i - 1], 0] : f.root, quat: q, explode: i ? [0, -0.28, 0] : f.thumb ? [0, -0.1, 0.6] : [0, -0.25, (1.5 - n) * 0.3] });
      const b = { min: [-R * 1.6, -L * 1.4, -R * 1.6], max: [R * 1.7, R * 1.6, R * 1.6], res: 0.016 };
      const tip = i === 2, r2 = f.r[Math.min(2, i + 1)] * (tip ? 0.72 : 0.92);
      const body = limbSeg(R * 0.98, r2, -R * 0.62, tip ? -L - r2 * 0.35 : -L + f.r[i + 1] * 0.72, tip);
      k.sdf(j, body, i === 1 ? 'black' : 'gun', b);
      k.sdf(j, (x, y, z) => cmax(max(body(x, y, z) - 0.035, 0.03 - x), max(abs(z) - R * 0.6, y + L * 0.3 + R * 0.2, -L * (tip ? 0.88 : 0.74) - y), 0.02), 'steel', b);
      k.sdf(j, union(cyl([0, 0, 0], R * 0.78, R * 0.92, 'z', 0.02), box([R * 0.5, -R * 0.15, 0], [R * 0.5, R * 0.62, R * 0.42], 0.035)), 'brass', b);
      if (!i && !f.thumb) k.sdf(j, box([R * 0.55, R * 1.35, 0], [0.025, R * 1.1, 0.022], 0.012), 'brass', { min: [-0.1, 0, -0.1], max: [0.3, 0.5, 0.1], res: 0.014 });
      parent = j;
    });
  });

  // =============== cables ===============
  const cu = k.node(upper, 'armL_cables', { kind: 'component', implant: true, ru: 'Кабельные жгуты и гидравлика', en: 'Cable Bundles, Fibers & Hydraulics', explode: [0.75, -0.1, 1.9] });
  const ca = k.node(cu, 'armL_cables_shoulder', { ru: 'Плечевой жгут', en: 'Shoulder Loom', explode: [-0.5, 0.4, 0] });
  k.tube(ca, [[-1.0, 0.2, 0.72], [-0.7, 0.12, 0.98], [-0.42, -0.35, 1.0], [-0.22, -0.95, 0.72], [-0.2, -1.35, 0.45]], 0.055, 'copper');
  k.tube(ca, [[-1.02, -0.18, 0.7], [-0.72, -0.22, 0.95], [-0.38, -0.6, 0.94], [-0.08, -1.05, 0.7], [0.0, -1.5, 0.45]], 0.055, 'copper');
  k.tube(ca, [[-0.98, -0.62, 0.62], [-0.65, -0.62, 0.84], [-0.2, -0.78, 0.86], [0.2, -1.1, 0.74], [0.38, -1.6, 0.55]], 0.055, 'copper');
  const cb = k.node(cu, 'armL_cables_upper', { ru: 'Жгут плеча', en: 'Upper Arm Loom' });
  [[0.5, 0.42, 'copper', 0.05], [0.58, 0.3, 'copper', 0.045], [0.5, 0.54, 'rubber', 0.04]].forEach(([x, z, m, r]) => k.tube(cb, [[x - 0.12, -1.35, z * 0.9], [x + 0.06, -1.9, z], [x + 0.05, -2.6, z], [x - 0.02, -3.2, z], [x * 0.45, -3.75, z * 0.95], [x * 0.4, -4.2, z * 0.8]], r, m));
  for (let i = 0; i < 5; i++) k.tube(cb, [[-0.2 + i * 0.1, -2.05, -0.42], [-0.21 + i * 0.105, -2.4, -0.55], [-0.2 + i * 0.1, -2.9, -0.45]], 0.045, 'copper');
  k.lathe(cb, [0.6, -2.4, 0.38], DN, [[0.1, 0], [0.13, 0.01], [0.13, 0.1], [0.1, 0.11]], 'brass', 24);
  const cf = k.node(fore, 'armL_cables_fore', { kind: 'component', implant: true, ru: 'Кабели предплечья', en: 'Forearm Fibers', explode: [-0.4, -0.2, 2.1] });
  [[-0.16, 'copper', 0.04], [-0.06, 'copper', 0.036], [0.13, 'copper', 0.04], [0.2, 'rubber', 0.036]].forEach(([x, m, r]) => k.tube(cf, [[x * 0.9, -1.2, 0.36], [x * 1.45, -1.7, 0.4], [x * 1.1, -2.4, 0.36], [x * 0.7, -2.95, 0.3], [x * 0.6, -3.45, 0.24], [x * 0.7, -3.85, 0.2]], r, m));
  return k.root;
}
function capsule2(a, b, r) { const l = line2([a, b]); return (u, v) => l(u, v) - r; }
/** Finger segment: chamfered tapered prism, rounded nose for the tip. */
function limbSeg(r0, r1, y0, y1, tip) {
  return (x, y, z) => {
    const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))), r = r0 + (r1 - r0) * t * (tip ? t : 1), q = cmax(Math.abs(x) - r * 0.95, Math.abs(z) - r * 0.95, r * 0.55), e = Math.max(y - y0, y1 - y);
    return tip ? smax(q, y1 - y, 0.18) > y - y0 ? smax(q, y1 - y, 0.18) : y - y0 : cmax(q, e, 0.03);
  };
}
