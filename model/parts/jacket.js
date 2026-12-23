import * as THREE from 'three';
import { Kit, pair, job, jobs, plain, wear } from '../kit.js';
import { jacket, jacketSmooth, torso } from '../bodies.js';
import { armhole, collarR, opening, vestCut, cuffPlane, sleeve, sleeveSmooth } from '../garment.js';
import { plate, poly2, line2, box2, circ2, smoothstep, noise, clamp, hypot, cmax, smax, surfacePoint, plane3, inter, mix } from '../sdf.js';

const { abs, max, min } = Math;
const cloth = wear(0.25, 0.7);

export default function build() {
  const k = new Kit('jacket', { ru: 'Куртка', en: 'Jacket', explode: [0, 0, 0] });
  const box = { min: [-3.4, -0.1, -2.6], max: [3.4, 8.6, 2.6] };

  // ---------- vest ----------
  const vest = k.node(k.root, 'jacket_vest', { kind: 'component', layer: 'cloth', ru: 'Кожаный жилет', en: 'Leather Vest', explode: [0, 0, -5] });
  const seamsF = [line2([[2.75, 4.7], [1.75, 4.5], [1.4, 4.12], [0.9, 3.95]]), line2([[2.2, 3.55], [1.78, 3.05], [1.66, 1.6], [1.62, 0.75]]), line2([[2.6, 3.85], [2.2, 3.55]]), line2([[2.75, 7.2], [1.5, 7.55]])];
  const seamsB = [line2([[1.0, 6.66], [1.12, 5.3], [1.95, 4.85], [2.7, 5.4]]), line2([[1.95, 4.85], [1.62, 3.6], [1.45, 0.75]]), line2([[0.98, 6.7], [2.7, 7.3]])];
  const pocket = line2([[2.32, 2.95], [2.45, 1.35]]);
  const seam = (x, y, z) => { const a = abs(x); let d = 9; for (const s of z > 0 ? seamsF : seamsB) d = min(d, s(a, y)); return d; };
  const vestF = (x, y, z) => {
    const c = max(vestCut(x, y, z), 0.7 - y); if (c > 0.5) return c;
    let d = jacket(x, y, z); if (abs(d) > 0.4) return max(d, c);
    const rim = smoothstep(0.13, 0.09, -vestCut(x, y, z)) * 0.03, s = seam(x, y, z), p = z > 0 ? pocket(abs(x), y) : 9;
    const o = d - rim + 0.035 * smoothstep(0.03, 0.0, s) - 0.018 * smoothstep(0.1, 0.05, s) + 0.05 * smoothstep(0.035, 0.015, p) - 0.03 * smoothstep(0.17, 0.13, p);
    return smax(max(o, -d - 0.07), c, 0.04);
  };
  k.sdf(vest, vestF, 'leather', { ...box, res: 0.032, color: cloth, keep: 0.0025 });
  const carbon = k.node(k.root, 'jacket_carbon', { kind: 'component', layer: 'cloth', ru: 'Карбоновая вставка', en: 'Carbon Weave Panel', explode: [0.7, 0, 2.4] });
  const panel = poly2([[0.98, 7.3], [1.5, 7.52], [2.6, 7.2], [2.62, 5.4], [2.62, 4.75], [1.8, 4.57], [1.46, 4.2], [0.98, 4.04]]);
  k.sdf(carbon, (x, y, z) => { const c = max(vestCut(x, y, z) + 0.13, panel(x, y), 0.2 - z); if (c > 0.4) return c; const d = jacket(x, y, z); return max(d - 0.04, -d - 0.06, c); }, 'carbon', { min: [0.8, 3.9, 0], max: [2.9, 7.7, 2.6], res: 0.032 });
  k.sdf(vest, (x, y, z) => { const c = max(vestCut(x, y, z) + 0.13, line2([[-1.3, 8.0], [1.3, 8.0]])(x, y) - 0.5, z + 0.3, 7.6 - y); if (c > 0.4) return c; const d = jacket(x, y, z); return max(d - 0.018, -d - 0.02, c); }, 'carbon', { min: [-1.9, 7.4, -2.2], max: [1.9, 8.7, 0], res: 0.035 });

  // ---------- hem ----------
  const hem = k.node(vest, 'jacket_hem', { ru: 'Эластичный пояс', en: 'Ribbed Hem', explode: [0, -0.9, 0] });
  k.sdf(hem, (x, y, z) => {
    const c = max(abs(y - 0.38) - 0.36, z > 0 ? -opening(x, y) : -9); if (c > 0.4) return c;
    const flat = abs(x) < 1.42, a = Math.atan2(z / 1.9, x / 2.5), d = jacketSmooth(x, 1.2, z) + (flat ? 0 : 0.014 * Math.cos(a * 150)), b = 0.05 * Math.pow(abs(y - 0.38) / 0.36, 4);
    return smax(max(d + b - 0.03, -d - 0.09), c, 0.05);
  }, 'leatherDark', { min: [-3, -0.1, -2.6], max: [3, 0.9, 2.6], res: 0.03, color: cloth });

  // ---------- collar ----------
  const collar = k.node(vest, 'jacket_collar', { ru: 'Воротник', en: 'Stand Collar', explode: [0, 0.8, 0] });
  k.sdf(collar, (x, y, z) => {
    const c = max(y - 8.72 + 0.46 * z + 0.16 * smoothstep(0.6, 1.3, z), z > 0.3 ? 1.02 - abs(x) : -9, z - 1.42 + 0.25 * max(0, 7.8 - y), 6.9 - y); if (c > 0.4) return c;
    const flare = 1 + 0.02 * (y - 8.2), r = (collarR(x / flare, (z - 0.1) / flare + 0.1) - 1.02) * 1.25, d = abs(r + 0.02 * noise(x * 2, y * 2, z * 2)) - 0.05;
    const e = -c, bead = 0.02 * smoothstep(0.13, 0.09, e) - 0.015 * smoothstep(0.02, 0.0, abs(e - 0.14));
    return smax(max(d - bead, -jacket(x, y, z) - 0.05), c, 0.05);
  }, 'leather', { min: [-1.8, 6.8, -1.6], max: [1.8, 9.5, 1.7], res: 0.028, color: cloth });
  k.sdf(collar, (x, y, z) => { const c = max(hypot(max(abs(y - 7.75) - 0.1, 0), max(abs(z - 1.12) - 0.09, 0)) - 0.02, 1.0 - abs(x)); if (c > 0.3) return c; return max(c, abs((collarR(x, z) - 1.02) * 1.25) - 0.085); }, 'gun', { min: [-1.8, 7.5, 0.9], max: [1.8, 8, 1.4], res: 0.02 });

  // ---------- zip ----------
  const zip = k.node(vest, 'jacket_zip', { ru: 'Молния', en: 'Zipper', explode: [0, 0, 0.8] });
  const zipX = (y) => 0.9 + 0.3 * smoothstep(6.5, 7.9, y);
  k.geo(zip, job('zip', () => {
    const pos = [], nor = [], idx = [], bx = new THREE.BoxGeometry(0.075, 0.034, 0.05), m = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0);
    for (const s of [1, -1]) for (let y = 0.06; y < 7.2; y += 0.062) {
      const q = surfacePoint(jacketSmooth, s * zipX(y), y, 'z', 1, -0.0), N = new THREE.Vector3(...q.n), T = X.clone().addScaledVector(N, -N.x).normalize();
      const g = bx.clone().applyMatrix4(m.makeBasis(T, new THREE.Vector3().crossVectors(N, T), N).setPosition(...q.p)), b = pos.length / 3;
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.index.array.forEach((i) => idx.push(i + b));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(pos.map(() => 1), 3)); g.setIndex(idx); return g;
  }), 'steel');
  k.sdf(zip, (x, y, z) => { const a = abs(x), c = max(abs(a - zipX(y) - 0.045) - 0.05, y - 7.2, 0.02 - y, -z); if (c > 0.3) return c; const d = jacketSmooth(x, y, z); return max(d - 0.0, -d - 0.05, c); }, 'fabric', { min: [-1.4, 0, 0], max: [1.4, 7.4, 2.6], res: 0.035 });
  k.sdf(zip, (x, y, z) => { const c = min(cmax(box2([0.93, 0.03], [0.07, 0.09], 0.02)(x, y), abs(z - 1.86) - 0.06, 0.02), cmax(max(box2([0.93, -0.18], [0.05, 0.15], 0.03)(x, y), -box2([0.93, -0.2], [0.02, 0.06], 0.01)(x, y)), abs(z - 1.9) - 0.025, 0.01)); return c; }, 'steel', { min: [0.7, -0.5, 1.6], max: [1.2, 0.3, 2.1], res: 0.014 });

  // ---------- pocket lights ----------
  const slit = line2([[2.17, 3.58], [1.86, 3.22]]), slitD = (x, y) => slit(abs(x), y);
  const lamp = k.node(vest, 'jacket_led', { ru: 'Световые вставки', en: 'Accent Lights', explode: [0, 0, 1.0] }), lb = { min: [-2.5, 3, 0.5], max: [2.5, 3.8, 2.6], res: 0.02 };
  k.sdf(lamp, plate(jacketSmooth, { shape: (u, v) => slitD(u, v) - 0.075, h: [-0.06, 0.05], ch: 0.02, holes: [(u, v) => slitD(u, v) - 0.035] }), 'gun', lb);
  k.sdf(lamp, plate(jacketSmooth, { shape: (u, v) => slitD(u, v) - 0.032, h: [-0.06, 0.035], ch: 0.01 }), 'ledAmber', { ...lb, color: plain });

  // ---------- sleeve (right arm) ----------
  k.mirror = true;
  const sl = k.node(k.root, 'jacket_sleeve', { kind: 'component', layer: 'cloth', ru: 'Правый рукав', en: 'Right Sleeve', explode: [2.2, 0.5, 0] });
  const sb = { min: [2.0, 3.8, -1.8], max: [4.8, 8.2, 1.0], res: 0.032 };
  const inVest = (x, y, z) => max(jacket(x, y, z) + 0.06, -armhole(x, y, z));
  k.sdf(sl, (x, y, z) => { const c = max(cuffPlane(x, y, z), 1.9 - x); if (c > 0.4) return c; const d = sleeve(x, y, z), e = -c, cuff = 0.045 * smoothstep(0.5, 0.46, e), g = 0.03 * smoothstep(0.03, 0, abs(e - 0.5)); return smax(max(d - cuff + g, -d - 0.07, -inVest(x, y, z)), c, 0.05); }, 'leather', { ...sb, color: cloth });
  const cap = k.node(sl, 'jacket_sleeve_cap', { ru: 'Наплечная пластина', en: 'Shoulder Guard', explode: [1.0, 0.1, 0] });
  const capP = [[-1.22, 7.05], [-0.95, 7.42], [0.12, 7.42], [0.4, 7.05], [0.3, 6.1], [0.12, 5.68], [-0.95, 5.68], [-1.13, 6.1]];
  k.sdf(cap, plate(sleeveSmooth, { shape: capP, axis: 'x', from: 3.3, h: [0, 0.11], ch: 0.045, grooves: [{ line: [[-0.7, 7.45], [-0.66, 7.18], [-0.16, 7.18], [-0.12, 7.45]], w: 0.014, d: 0.04 }, { line: [[-1.02, 6.75], [-0.86, 6.2]], w: 0.012, d: 0.03 }, { line: [[0.2, 6.75], [0.04, 6.2]], w: 0.012, d: 0.03 }, { line: [[-0.72, 5.68], [-0.62, 5.85], [-0.2, 5.85], [-0.1, 5.68]], w: 0.012, d: 0.03 }] }), 'gun', { ...sb, res: 0.026 });
  const at = (u, v, h) => (jobs.mode === 'collect' ? { p: [0, 0, 0], n: [0, 1, 0] } : surfacePoint(sleeveSmooth, u, v, 'x', 1, h));
  for (const [u, v] of [[-1.03, 6.85], [0.21, 6.85]]) { const q = at(u, v, 0.09); k.lathe(cap, q.p, q.n, [[0.17, -0.1], [0.17, 0.03], [0.145, 0.055], [0.12, 0.055], [0.11, 0.02], [0.08, 0.02], [0.075, 0.06], [0.035, 0.065], [0.03, 0.03], [0, 0.03]], 'steel'); }
  const ledS = [[[-0.9, 6.12], [-0.76, 5.76]], [[0.08, 6.12], [-0.06, 5.76]]].map((l) => line2(l)), ls = (u, v) => min(ledS[0](u, v), ledS[1](u, v));
  k.sdf(cap, plate(sleeveSmooth, { shape: (u, v) => ls(u, v) - 0.065, axis: 'x', from: 3.3, h: [0.08, 0.14], ch: 0.02, holes: [(u, v) => ls(u, v) - 0.032] }), 'black', { ...sb, res: 0.02 });
  k.sdf(cap, plate(sleeveSmooth, { shape: (u, v) => ls(u, v) - 0.03, axis: 'x', from: 3.3, h: [0.08, 0.13], ch: 0.01 }), 'ledAmber', { ...sb, res: 0.02, color: plain });
  const badge = k.node(sl, 'jacket_sleeve_badge', { ru: 'Шильдик', en: 'ID Bracket', explode: [0.8, -0.3, 0] });
  k.sdf(badge, plate(sleeveSmooth, { shape: [[-1.25, 5.5], [-0.98, 5.42], [0.12, 5.42], [0.4, 5.5], [0.4, 4.88], [0.12, 4.98], [-0.98, 4.98], [-1.25, 4.88]], axis: 'x', from: 3.3, h: [0, 0.08], ch: 0.03, raise: [{ shape: [[-0.98, 5.2], [-0.86, 5.32], [0.0, 5.32], [0.12, 5.2], [0.0, 5.08], [-0.86, 5.08]], h: 0.05, ch: 0.03 }] }), 'steel', { ...sb, res: 0.024 });
  k.screws(badge, 'jacket_sleeve_badge', sleeveSmooth, [[-1.12, 5.36], [-1.12, 5.02], [0.27, 5.36], [0.27, 5.02]], { axis: 'x', h: 0.09, r: 0.045 });
  k.mirror = false;

  // ---------- harness ----------
  const harness = pair(k, k.root, 'jacket_harness', { kind: 'component', layer: 'cloth', ru: 'Разгрузочный ремень', en: 'Load Harness', explode: [1.5, 0.9, 1.7] });
  const sub = (id, meta) => harness.map((h, i) => k.node(h, `${id}_${i ? 'R' : 'L'}`, { ...meta, explode: [(meta.explode?.[0] ?? 0) * (i ? -1 : 1), meta.explode?.[1] ?? 0, meta.explode?.[2] ?? 0] }));
  const hb = { min: [1.2, 6.0, -2.3], max: [2.9, 8.7, 2.4], res: 0.026 };
  const run = (y, z) => 1.95 - (z > 0 ? 0.13 * smoothstep(7.6, 6.5, y) : 0.12 * smoothstep(7.9, 7.2, y));
  const band = (w, h0, h1, front, back, ch, r = 0.05) => (x, y, z) => { const end = z > -0.2 ? front : back, c = max(hypot(max(abs(x - run(y, z)) - w + r, 0), max(end - y + r, 0)) - r, 6 - y); if (c > 0.4) return c; const d = jacketSmooth(x, y, z); return max(cmax(d - h1, c, ch), h0 - d); };
  const pads = sub('jacket_harness_pad', { ru: 'Плечевая накладка', en: 'Shoulder Pad', explode: [0, 0.4, 0] });
  k.sdfPair(...pads, band(0.5, -0.02, 0.09, 7.28, 7.45, 0.035, 0.16), 'leatherDark', { ...hb, color: cloth });
  k.sdfPair(...pads, band(0.36, 0.05, 0.13, 7.52, 7.6, 0.02), 'webbing', hb);
  const strap = sub('jacket_harness_strap', { ru: 'Лямка', en: 'Webbing Strap', explode: [0.2, 0.9, 0.3] });
  k.sdfPair(...strap, band(0.23, 0.02, 0.12, 6.45, 9, 0.015), 'webbing', { ...hb, min: [1.2, 6.2, 0] , max: [2.9, 7.75, 2.4] });
  const buckle = sub('jacket_harness_buckle', { ru: 'Пряжки', en: 'Buckles', explode: [0.2, 0.9, 0.8] });
  const ringAt = (y0, w, h, t) => (u, v) => { const o = box2([run(v, 1), y0], [w, h], 0.03)(u, v); return max(o, -(o + t)); };
  k.sdfPair(...buckle, plate(jacketSmooth, { shape: ringAt(7.5, 0.34, 0.12, 0.055), h: [0.09, 0.17], ch: 0.02 }), 'brass', { ...hb, min: [1.3, 6.8, 0], res: 0.02 });
  k.sdfPair(...buckle, plate(jacketSmooth, { shape: ringAt(7.02, 0.3, 0.12, 0.05), h: [0.08, 0.16], ch: 0.02 }), 'gun', { ...hb, min: [1.3, 6.6, 0], res: 0.02 });
  const cut = plane3([2.0, 5.25, 1.8], [2.75, 4.15, 0.2], [2.4, 4.3, -1.3]);
  const girth = (w, h0, h1, lim) => (x, y, z) => { const c = max(abs(cut(x, y, z)) - w, 1.75 - x, lim ? lim(x, y, z) : -9, y - 5.4); if (c > 0.4) return c; const d = jacketSmooth(x, y, z); return max(cmax(d - h1, c, 0.015), h0 - d); };
  const side = sub('jacket_harness_side', { ru: 'Боковая стяжка', en: 'Side Cinch', explode: [0.7, -0.5, 0] }), gb = { min: [1.6, 3.4, -2.3], max: [3.2, 5.6, 2.5], res: 0.028 };
  k.sdfPair(...side, girth(0.22, -0.02, 0.07), 'webbing', gb);
  k.sdfPair(...side, girth(0.27, 0.03, 0.14, (x, y, z) => abs(z - 1.15) - 0.17), 'gun', gb);
  k.sdfPair(...side, girth(0.27, 0.03, 0.13, (x, y, z) => abs(z - 0.45) - 0.05), 'steel', gb);
  k.sdfPair(...side, plate(jacketSmooth, { shape: [[2.12, 4.12], [2.42, 4.2], [2.62, 3.95], [2.5, 3.62], [2.2, 3.68]], h: [0, 0.07], ch: 0.025, from: 0.3 }), 'gun', { ...gb, min: [1.9, 3.4, 0.2] });
  return k.root;
}
