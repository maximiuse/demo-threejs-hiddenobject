import { Kit, pair, plain, jobs } from '../kit.js';
import { torso, bust, jacketSmooth } from '../bodies.js';
import { plate, poly2, line2, box2, circ2, smoothstep, hypot, cmax, surfacePoint, box, cyl, union, sub, plane, inter } from '../sdf.js';

const { abs, max, min } = Math;
const sym = (pts) => { const f = poly2(pts); return (u, v) => f(abs(u), v); };
const symL = (pts) => { const f = line2(pts); return (u, v) => f(abs(u), v); };

export default function build() {
  const k = new Kit('chest', { ru: 'Грудные импланты', en: 'Chest Implants', explode: [0, 0, 0] });
  const cb = { min: [-1.9, 3.8, 0.2], max: [1.9, 7.7, 2.4], res: 0.022 };
  const half = { ...cb, min: [0, 3.8, 0.2] };

  // ---------- clavicle brackets ----------
  const clav = pair(k, k.root, 'chest_clavicle', { kind: 'component', implant: true, ru: 'Ключичный кронштейн', en: 'Clavicle Bracket', explode: [0.9, 1.3, 2.6] });
  const cp = [[0.27, 7.1], [0.38, 7.27], [0.62, 7.3], [1.08, 7.42], [1.7, 7.5], [1.7, 7.28], [1.12, 7.2], [0.8, 7.14], [0.62, 7.0], [0.37, 6.98]];
  k.sdfPair(...clav, plate(bust, { shape: cp, h: [-0.02, 0.09], ch: 0.035, grooves: [{ line: [[0.72, 7.2], [1.7, 7.4]], w: 0.012, d: 0.03 }] }), 'steel', half);
  clav.forEach((n, i) => k.screws(n, `chest_clavicle_${i ? 'R' : 'L'}`, bust, [[i ? -0.47 : 0.47, 7.14], [i ? -1.4 : 1.4, 7.37]], { h: 0.09, r: 0.07 }));

  // ---------- power node + sternum plates ----------
  const core = k.node(k.root, 'chest_core', { kind: 'component', implant: true, ru: 'Центральный блок питания', en: 'Core Power Node & Neural Sternum Plate', explode: [0, 0.2, 3.4] });
  const cs = (id, meta) => pair(k, core, id, meta);
  const upper = cs('chest_pec_upper', { ru: 'Верхняя грудная пластина', en: 'Upper Pectoral Plate', explode: [0.85, 0.55, 0.2] });
  const up = [[0.15, 5.97], [0.5, 5.97], [0.65, 5.88], [0.87, 5.75], [1.72, 5.75], [1.76, 6.55], [1.5, 6.86], [1.0, 6.93], [0.66, 6.85], [0.4, 6.76], [0.17, 6.53], [0.17, 6.4], [0.23, 6.36], [0.23, 6.08], [0.17, 6.04]];
  k.sdfPair(...upper, plate(torso, { shape: up, h: [0.0, 0.14], ch: 0.035, grooves: [{ line: [[0.3, 6.05], [0.3, 6.38], [0.52, 6.62], [1.76, 6.72]], w: 0.01, d: 0.025 }] }), 'gun', half);
  const lower = cs('chest_pec_lower', { ru: 'Нижняя грудная пластина', en: 'Lower Pectoral Plate', explode: [0.95, -0.2, 0.6] });
  k.sdfPair(...lower, plate(torso, { shape: [[0.27, 5.93], [0.49, 5.93], [0.645, 5.83], [0.87, 5.7], [1.7, 5.7], [1.66, 5.12], [0.87, 5.24], [0.6, 5.36], [0.28, 5.5]], h: [0.03, 0.165], ch: 0.05 }), 'steel', half);
  k.sdfPair(...lower, plate(torso, { shape: [[0.14, 5.92], [1.72, 5.92], [1.62, 4.82], [0.87, 4.9], [0.47, 5.09], [0.15, 5.32]], h: [-0.02, 0.09], ch: 0.04, grooves: [{ shape: poly2([[0.27, 5.3], [0.43, 5.4], [0.54, 5.27], [0.38, 5.15]]), d: 0.07 }] }), 'black', half);
  for (let i = 0; i < 3; i++) k.sdfPair(...lower, plate(torso, { shape: (u, v) => line2([[0.31 + i * 0.03, 5.29 - i * 0.045], [0.44 + i * 0.03, 5.37 - i * 0.045]])(u, v) - 0.01, h: [0.0, 0.07], ch: 0.004 }), 'gun', { ...half, res: 0.018 });
  const node = k.node(core, 'chest_led_node', { ru: 'Энергоячейка', en: 'Power Cell', explode: [0, 0.35, 0.9] });
  k.sdf(node, plate(torso, { shape: box2([0, 6.08], [0.125, 0.31], 0.02), h: [-0.05, 0.19], ch: 0.03, holes: [box2([0, 6.08], [0.05, 0.21], 0.03)] }), 'brass', { ...cb, res: 0.017 });
  k.sdf(node, plate(torso, { shape: box2([0, 6.08], [0.045, 0.2], 0.03), h: [-0.05, 0.15], ch: 0.01 }), 'ledAmber', { ...cb, res: 0.017, color: plain });
  const stern = k.node(core, 'chest_sternum', { ru: 'Нейро-грудина', en: 'Neural Sternum', explode: [0, -0.65, 0.3] });
  k.sdf(stern, plate(torso, { shape: sym([[0, 5.78], [0.1, 5.78], [0.11, 5.3], [0.4, 5.02], [0.52, 4.86], [0.58, 4.77], [0.52, 4.71], [0.34, 4.42], [0, 4.42]]), h: [-0.03, 0.13], ch: 0.035, grooves: [{ shape: (u, v) => symL([[0.46, 4.86], [0.3, 4.64], [0, 4.64]])(u, v) - 0.014, d: 0.04 }, { shape: (u, v) => box2([0.12, 5.0], [0.045, 0.155], 0.04)(abs(u), v), d: 0.06 }] }), 'gun', cb);
  k.sdf(stern, plate(torso, { shape: (u, v) => box2([0.12, 5.0], [0.033, 0.14], 0.03)(abs(u), v), h: [0.02, 0.115], ch: 0.01 }), 'ledAmber', { ...cb, res: 0.017, color: plain });
  const reactor = k.node(core, 'chest_reactor', { ru: 'Реактор', en: 'Reactor Ring', explode: [0, 0, -0.9] }), rp = [0, 5.75, 0.55], Z = [0, 0, 1];
  k.lathe(reactor, rp, Z, [[0, -0.35], [0.5, -0.35], [0.62, -0.25], [0.62, -0.1], [0.55, -0.05], [0.55, 0.05], [0.62, 0.1], [0.62, 0.25], [0.52, 0.32], [0.46, 0.32], [0.44, 0.18], [0.3, 0.18]], 'gun', 48);
  k.lathe(reactor, rp, Z, [[0.3, 0.16], [0.44, 0.16]].reverse(), 'ledAmber', 48);
  k.lathe(reactor, rp, Z, [[0.31, 0.12], [0.31, 0.28], [0.26, 0.34], [0.14, 0.34], [0.1, 0.24], [0, 0.24]], 'brass', 40);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.3; k.screw(reactor, `chest_reactor_s${i + 1}`, [Math.cos(a) * 0.575, rp[1] + Math.sin(a) * 0.575, rp[2] + 0.24], Z, 0.05, 'steel', 0.4); }
  const corner = cs('chest_corner', { ru: 'Нижняя накладка', en: 'Lower Tab', explode: [0.9, -0.95, 0.3] });
  k.sdfPair(...corner, plate(torso, { shape: [[0.5, 4.48], [0.64, 4.7], [1.3, 4.72], [1.3, 4.05], [0.86, 4.08], [0.66, 4.24]], h: [0.02, 0.12], ch: 0.035, grooves: [{ line: [[0.72, 4.6], [0.72, 4.48]], w: 0.016, d: 0.04 }] }), 'gun', half);
  upper.forEach((n, i) => k.screws(n, `chest_pec_upper_${i ? 'R' : 'L'}`, torso, [[i ? -0.45 : 0.45, 6.66], [i ? -1.5 : 1.5, 6.6]], { h: 0.145, r: 0.07 }));
  corner.forEach((n, i) => k.screws(n, `chest_corner_${i ? 'R' : 'L'}`, torso, [[i ? -1.12 : 1.12, 4.3]], { h: 0.125, r: 0.05 }));

  // ---------- outer armour on the harness ----------
  const armor = pair(k, k.root, 'chest_armor', { kind: 'component', implant: true, ru: 'Защитные бронепанели', en: 'Outer Carbon-Fiber Armor Panels', explode: [1.9, -0.3, 3.0] });
  const ab = { min: [1.0, 4.8, 0.4], max: [2.9, 6.9, 2.7], res: 0.024 }, asub = (id, m) => armor.map((a, i) => k.node(a, `${id}_${i ? 'R' : 'L'}`, { ...m, explode: [m.explode[0] * (i ? -1 : 1), m.explode[1], m.explode[2]] }));
  const back = asub('chest_armor_base', { ru: 'Карбоновая подложка', en: 'Carbon Backing', explode: [0, 0, 0] });
  k.sdfPair(...back, plate(jacketSmooth, { shape: [[2.16, 6.66], [1.62, 6.7], [1.46, 6.62], [1.38, 6.14], [1.14, 5.98], [1.16, 5.5], [1.95, 5.0], [2.44, 5.26], [2.3, 6.1]], h: [-0.02, 0.09], ch: 0.03 }), 'carbon', ab);
  const face = asub('chest_armor_face', { ru: 'Стальная лицевая плита', en: 'Steel Face Plate', explode: [0.35, 0, 0.8] });
  k.sdfPair(...face, plate(jacketSmooth, { shape: [[2.1, 6.58], [1.66, 6.62], [1.54, 6.55], [1.46, 6.08], [1.23, 5.93], [1.25, 5.56], [1.95, 5.12], [2.34, 5.32], [2.21, 6.1]], h: [0.09, 0.19], ch: 0.045, grooves: [{ line: [[1.6, 6.62], [1.62, 6.18], [1.36, 5.96]], w: 0.01, d: 0.025 }] }), 'gun', ab);
  const clip = asub('chest_armor_clip', { ru: 'Замок лямки', en: 'Strap Latch', explode: [0.35, 0.5, 1.0] });
  k.sdfPair(...clip, plate(jacketSmooth, { shape: [[1.98, 6.66], [1.68, 6.7], [1.64, 6.4], [1.74, 6.3], [1.92, 6.28], [2.0, 6.38]], h: [0.15, 0.26], ch: 0.03, grooves: [{ shape: box2([1.82, 6.56], [0.1, 0.03]), d: 0.05 }] }), 'steel', ab);
  face.forEach((n, i) => k.screws(n, `chest_armor_face_${i ? 'R' : 'L'}`, jacketSmooth, [[i ? -1.47 : 1.47, 5.66], [i ? -2.12 : 2.12, 5.36]], { h: 0.195, r: 0.065 }));

  // ---------- spine plate on the back ----------
  const spine = k.node(k.root, 'chest_spine', { kind: 'component', implant: true, ru: 'Спинной интерфейс', en: 'Dorsal Interface Plate', explode: [0, 0.4, -3.4] });
  const bo = { axis: 'z', side: -1, from: 0 }, bb = { min: [-2.7, 6.3, -2.6], max: [2.7, 8.4, 0], res: 0.024 };
  const center = k.node(spine, 'chest_spine_hub', { ru: 'Хаб', en: 'Spine Hub', explode: [0, 0.35, -0.7] });
  k.sdf(center, plate(jacketSmooth, { ...bo, shape: sym([[0, 8.0], [0.42, 8.0], [0.68, 7.66], [0.42, 7.28], [0.3, 7.14], [0.3, 6.78], [0.18, 6.62], [0, 6.62]]), h: [0.02, 0.13], ch: 0.04, grooves: [{ shape: (u, v) => abs(sym([[0, 7.88], [0.34, 7.88], [0.52, 7.66], [0.3, 7.36], [0, 7.36]])(u, v)) - 0.012, d: 0.035 }] }), 'gun', bb);
  k.sdf(center, plate(jacketSmooth, { ...bo, shape: box2([0, 6.98], [0.14, 0.24], 0.04), h: [0.1, 0.24], ch: 0.04, grooves: [{ shape: box2([0, 6.9], [0.07, 0.1], 0.02), d: 0.05 }] }), 'steel', bb);
  const hp = jobs.mode === 'collect' ? { p: [0, 0, 0], n: [0, 1, 0] } : surfacePoint(jacketSmooth, 0, 7.55, 'z', -1, 0.1);
  k.lathe(center, hp.p, hp.n, [[0.27, -0.05], [0.27, 0.07], [0.24, 0.11], [0.19, 0.11], [0.18, 0.06], [0.14, 0.06], [0.13, 0.13], [0.07, 0.14], [0.06, 0.08], [0, 0.08]], 'steel', 40);
  const wing = pair(k, spine, 'chest_spine_wing', { ru: 'Лопаточная пластина', en: 'Scapular Plate', explode: [0.9, 0, 0] });
  k.sdfPair(...wing, plate(jacketSmooth, { ...bo, shape: [[0.7, 7.64], [1.36, 7.62], [1.55, 7.26], [1.0, 6.68], [0.35, 6.92], [0.35, 7.12], [0.47, 7.28]], h: [0, 0.1], ch: 0.035, grooves: [{ line: [[0.62, 7.45], [0.86, 7.2], [1.3, 7.1]], w: 0.01, d: 0.025 }] }), 'steel', { ...bb, min: [0, 6.3, -2.6] });
  wing.forEach((n, i) => k.screws(n, `chest_spine_wing_${i ? 'R' : 'L'}`, jacketSmooth, [[1.27, 7.52], [1.02, 6.84], [0.5, 7.02]].map(([u, v]) => [i ? -u : u, v]), { side: -1, h: 0.105, r: 0.055 }));
  const latch = pair(k, spine, 'chest_spine_latch', { ru: 'Задний замок', en: 'Rear Strap Latch', explode: [1.2, 0.5, -0.3] });
  k.sdfPair(...latch, plate(jacketSmooth, { ...bo, shape: [[2.28, 7.72], [1.55, 7.82], [1.42, 7.42], [1.66, 7.08], [2.16, 7.22]], h: [0.06, 0.18], ch: 0.04, grooves: [{ shape: box2([1.9, 7.62], [0.26, 0.03]), d: 0.05 }] }), 'steel', { ...bb, min: [0, 6.3, -2.6] });

  // ---------- pectoral chassis (inside the torso) ----------
  const chassis = k.node(k.root, 'chest_chassis', { kind: 'component', implant: true, ru: 'Грудное шасси', en: 'Pectoral Core Chassis', explode: [0, 0, -2.2] });
  const hexes = (u, v) => min(sym([[0.95, 6.7], [1.35, 6.45], [1.35, 5.9], [0.95, 5.65], [0.62, 5.9], [0.62, 6.45]])(u, v), sym([[1.0, 5.4], [1.6, 5.15], [1.6, 4.5], [1.05, 4.3], [0.6, 4.6], [0.6, 5.15]])(u, v));
  const shell = (x, y, z) => {
    const c = max(y - 7.35 + 0.25 * abs(x), 3.5 - y, hypot(max(0, 2.6 - abs(x)), 0) > 2 ? -9 : 1.12 - hypot(y - 6.3, z + 0.35), z > 0 ? 0.62 - hypot(x, y - 5.75) : -9, z > 0 ? 0.5 - max(abs(x) - 0.1, 0) - (y > 6.6 ? 0 : 9) : -9); if (c > 0.4) return c;
    const d = torso(x, y, z) + 0.2; let o = cmax(d, c, 0.05);
    o = max(o, -d - 0.13);
    if (z < 0) o = max(o, -cmax(hexes(x, y), -d - 0.05, 0));                                   // pockets in the back plate
    else o = max(o, -poly2([[0.75, 5.3], [1.6, 5.0], [1.5, 4.1], [0.8, 4.2]])(abs(x), y));      // front windows
    return o;
  };
  k.sdf(chassis, shell, 'gun', { min: [-2.7, 3.3, -2.1], max: [2.7, 7.5, 2.1], res: 0.034, keep: 0.0025 });
  for (const s of [1, -1]) k.screws(chassis, `chest_chassis_${s > 0 ? 'L' : 'R'}`, (x, y, z) => torso(x, y, z) + 0.2, [[0.98 * s, 6.18], [1.1 * s, 4.86], [0.3 * s, 6.9]], { side: -1, h: 0.0, r: 0.08 });

  // ---------- dampeners ----------
  const damp = k.node(k.root, 'chest_dampers', { kind: 'component', implant: true, ru: 'Внутренние сервоприводы', en: 'Internal Dampeners & Micro-Hydraulics', explode: [0, -2.9, 0.2] });
  const column = k.node(damp, 'chest_dampers_column', { ru: 'Силовая колонна', en: 'Load Column', explode: [0, 0, -0.7] });
  let col = box([0, 3.2, -0.55], [0.34, 0.8, 0.28], 0.08);
  const seg = (y, w) => box([0, y, -0.55], [w, 0.17, 0.3], 0.07), rod = cyl([0, 2.2, -0.55], 0.17, 2.0, 'y', 0.02);
  const vertebra = union(rod, seg(2.05, 0.36), seg(1.6, 0.34), seg(1.15, 0.32), seg(0.7, 0.3));
  k.sdf(column, vertebra, 'gun', { min: [-0.7, 0, -1.2], max: [0.7, 4.4, 0.2], res: 0.03 });
  k.sdf(column, sub(col, (x, y, z) => max(box2([0, 3.2], [0.17, 0.5], 0.04)(x, y), -z - 0.33)), 'brass', { min: [-0.7, 2, -1.2], max: [0.7, 4.4, 0.2], res: 0.03 });
  for (const s of [1, -1]) {
    const d = k.node(damp, `chest_damper_${s > 0 ? 'L' : 'R'}`, { ru: 'Гидроцилиндр', en: 'Hydraulic Damper', explode: [0.75 * s, 0, 0.35] }), a = [0.72 * s, 3.9, 0.15], b = [0.42 * s, 0.7, 0.15], dir = [b[0] - a[0], b[1] - a[1], 0];
    k.lathe(d, a, dir, [[0, -0.02], [0.1, 0], [0.1, 0.2], [0.2, 0.22], [0.23, 0.27], [0.23, 1.15], [0.2, 1.2]], 'brass', 36);
    k.lathe(d, a, dir, [[0.2, 1.18], [0.22, 1.22], [0.22, 1.7], [0.24, 1.72], [0.24, 1.82], [0.2, 1.86], [0.2, 2.1], [0.14, 2.16], [0.1, 2.16]], 'steel', 36);
    k.lathe(d, a, dir, [[0.1, 2.1], [0.1, 2.95]], 'chromeRod', 28);
    k.lathe(d, a, dir, [[0, 2.9], [0.15, 2.9], [0.17, 2.94], [0.17, 3.12], [0.12, 3.18], [0, 3.18]], 'gun', 28);
    k.lathe(d, [a[0], a[1] + 0.02, a[2] - 0.16], [0, 0, 1], [[0, 0], [0.16, 0], [0.16, 0.32], [0, 0.32]], 'gun', 28);
  }

  // ---------- cable harness ----------
  const cab = k.node(k.root, 'chest_cables', { kind: 'component', implant: true, ru: 'Био-механические коннекторы', en: 'Subdermal Cable Harnesses & Conduits', explode: [0, -2.4, 1.9] });
  for (const s of [1, -1]) {
    const n = k.node(cab, `chest_cables_${s > 0 ? 'L' : 'R'}`, { ru: 'Жгут', en: 'Harness', explode: [0.7 * s, 0, 0] });
    [['rubber', 0.075], ['copper', 0.055], ['rubber', 0.09], ['copper', 0.045], ['rubber', 0.06]].forEach(([m, r], i) => { const x = (0.85 + i * 0.15) * s, z = 0.55 - 0.1 * (i % 2); k.tube(n, [[x * 0.9, 5.2, z + 0.25], [x * 1.05, 4.4, z + 0.35], [x * 1.1, 3.4, z + 0.1 * i], [x * 0.95, 2.2, z], [x * 0.92, 0.8, z - 0.1]], r, m); });
    k.sdf(n, (x, y, z) => { const o = box([1.13 * s, 2.85, 0.68], [0.42, 0.09, 0.22], 0.05)(x, y, z); return max(o, -box([1.13 * s, 2.85, 0.68], [0.36, 0.2, 0.17], 0.04)(x, y, z)); }, 'brass', { min: [s > 0 ? 0.5 : -1.8, 2.6, 0.2], max: [s > 0 ? 1.8 : -0.5, 3.1, 1.1], res: 0.022 });
  }
  const leds = pair(k, k.root, 'chest_led', { kind: 'component', implant: true, ru: 'Световоды корпуса', en: 'LED Light Guides', explode: [2.0, -2.6, 0.9] });
  const mod = box([1.75, 2.0, 0.2], [0.13, 0.26, 0.34], 0.06);
  k.sdfPair(...leds, sub(mod, box([1.88, 2.0, 0.2], [0.05, 0.05, 0.24], 0.03)), 'gun', { min: [1.4, 1.5, -0.4], max: [2.1, 2.5, 0.8], res: 0.02 });
  k.sdfPair(...leds, box([1.85, 2.0, 0.2], [0.015, 0.035, 0.22], 0.012), 'ledAmber', { min: [1.7, 1.8, -0.2], max: [2, 2.2, 0.6], res: 0.014, color: plain });
  leds.forEach((n, i) => { const s = i ? -1 : 1; for (const z of [0.05, 0.35]) k.tube(n, [[1.75 * s, 2.24, z], [1.72 * s, 2.8, z], [1.5 * s, 3.5, z + 0.1], [1.3 * s, 4.2, z + 0.2]], 0.04, 'rubber'); });
  return k.root;
}
