// Scene graph helpers shared by all part builders.
import * as THREE from 'three';
import { mesh, plain, wear, flipX } from './mesher.js';
import { cyl, sub, union, poly2, surfacePoint, smoothstep } from './sdf.js';

const mats = new Map();
const mat = (name) => { if (!mats.has(name)) { const m = new THREE.MeshStandardMaterial({ vertexColors: true }); m.name = name; mats.set(name, m); } return mats.get(name); };
const Y = new THREE.Vector3(0, 1, 0);
const v3 = (a) => new THREE.Vector3(...a);
export const RES = Number(process.env.RES || 1); // >1 = faster draft bake

/**
 * Heavy geometry goes through a job list. Builders run twice: worker threads replay them in
 * 'collect' mode and compute single jobs by index, the main thread replays them with the results.
 */
export const jobs = { mode: 'collect', list: [], results: [], next: 0 };
const empty = new THREE.BufferGeometry();
empty.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); empty.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0], 3));
empty.setIndex([0, 0, 0]);
export const job = (label, fn) => {
  if (jobs.mode === 'collect') { jobs.list.push({ label, fn }); return empty; }
  const r = jobs.results[jobs.next++], g = new THREE.BufferGeometry();
  for (const a of ['position', 'normal', 'color']) g.setAttribute(a, new THREE.BufferAttribute(r[a], 3));
  g.setIndex(new THREE.BufferAttribute(r.index, 1));
  return g;
};

/** Shrinks a leaf geometry to 16 bit positions and normals, 8 bit colours. */
const quantCache = new Map();
function quantize(geo) {
  if (quantCache.has(geo)) return quantCache.get(geo);
  geo.computeBoundingBox();
  const c = geo.boundingBox.getCenter(new THREE.Vector3()), h = geo.boundingBox.getSize(new THREE.Vector3()), s = Math.max(h.x, h.y, h.z) / 2 || 1;
  const p = geo.attributes.position, n = geo.attributes.normal, k = geo.attributes.color, g = new THREE.BufferGeometry();
  const pa = new Int16Array(p.count * 3), na = new Int16Array(p.count * 3), ka = new Uint8Array(p.count * 3);
  for (let i = 0; i < p.count; i++) for (let a = 0; a < 3; a++) {
    pa[i * 3 + a] = Math.round(((p.getComponent(i, a) - c.getComponent(a)) / s) * 32767);
    na[i * 3 + a] = Math.round(n.getComponent(i, a) * 32767);
    ka[i * 3 + a] = k ? Math.round(Math.min(1, k.getComponent(i, a) / 1.6) * 255) : 159; // colours are stored / 1.6
  }
  g.setAttribute('position', new THREE.BufferAttribute(pa, 3, true));
  g.setAttribute('normal', new THREE.BufferAttribute(na, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(ka, 3, true));
  const ix = geo.index ? geo.index.array : Uint32Array.from({ length: p.count }, (_, i) => i);
  g.setIndex(new THREE.BufferAttribute(p.count < 65535 ? new Uint16Array(ix) : new Uint32Array(ix), 1));
  const r = { g, c, s }; quantCache.set(geo, r); return r;
}

let screwGeo;
const screwGeometry = () => (screwGeo ??= job('screw', () => mesh(
  union(sub(cyl([0, 0.3, 0], 1, 0.3, 'y', 0.18), (x, y, z) => Math.max(poly2([0, 1, 2, 3, 4, 5].map((i) => [Math.cos((i * Math.PI) / 3) * 0.55, Math.sin((i * Math.PI) / 3) * 0.55]))(x, z), 0.2 - y)),
    cyl([0, -1.6, 0], 0.5, 1.7, 'y', 0.12)),
  { min: [-1.2, -3.5, -1.2], max: [1.2, 0.8, 1.2], res: 0.09, keep: 0.02 })));

export const resetKit = () => { screwGeo = undefined; quantCache.clear(); };

export class Kit {
  mirror = false; // while true everything is authored on the +x side and built on the -x side
  constructor(id, meta) { this.root = this.node(null, id, { kind: 'group', ...meta }); }
  /** kind: group | component | part | rig. explode: offset in the parent frame at full disassembly. */
  node(parent, id, { kind = 'part', explode = [0, 0, 0], pos, rot, quat, ...meta } = {}) {
    if (this.mirror) { explode = [-explode[0], explode[1], explode[2]]; if (pos) pos = [-pos[0], pos[1], pos[2]]; }
    const o = new THREE.Group();
    o.name = id; o.userData = { id, kind, explode, ...meta };
    if (pos) o.position.set(...pos);
    if (rot) o.rotation.set(...rot);
    if (quat) o.quaternion.copy(quat);
    parent?.add(o);
    return o;
  }
  geo(parent, geometry, material) {
    if (this.mirror) geometry = flipX(geometry);
    const { g, c, s } = quantize(geometry), m = new THREE.Mesh(g, mat(material));
    m.position.copy(c); m.scale.setScalar(s); m.userData.mat = material;
    parent.add(m); return m;
  }
  sdf(parent, f, material, opt) { return this.geo(parent, job(parent.name, () => mesh(f, { ...opt, res: (opt.res || 0.03) * RES })), material); }
  /** Same SDF mesh on both sides of x = 0: returns nothing, fills node [left, right]. */
  sdfPair(right, left, f, material, opt) { const g = job(right.name, () => mesh(f, { ...opt, res: (opt.res || 0.03) * RES })); this.geo(right, g, material); this.geo(left, flipX(g), material); }
  screw(parent, id, p, n, r = 0.06, material = 'steel', out = 0.9) {
    const q = this.mirror ? [-n[0], n[1], n[2]] : n;
    const o = this.node(parent, id, { explode: n.map((c) => c * out), pos: p, quat: new THREE.Quaternion().setFromUnitVectors(Y, v3(q).normalize()), screw: true });
    const { g, c, s } = quantize(screwGeometry()), m = new THREE.Mesh(g, mat(material));
    m.position.copy(c).multiplyScalar(r); m.scale.setScalar(s * r); o.add(m); return o;
  }
  /** Screws seated on a conforming plate, one per [u, v]. */
  screws(parent, id, body, list, { axis = 'z', side = 1, h = 0.08, r = 0.06, material, out } = {}) {
    if (jobs.mode === 'collect') return void screwGeometry();
    list.forEach(([u, v], i) => { const s = surfacePoint(body, u, v, axis, side, h - r * 0.35); this.screw(parent, `${id}_s${i + 1}`, s.p, s.n, r, material, out); });
  }
  tube(parent, pts, r, material, { closed = false, seg, radial = 8, tension = 0.5 } = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(v3), closed, 'centripetal', tension);
    const g = new THREE.TubeGeometry(c, seg ?? Math.max(8, Math.ceil(c.getLength() / 0.12)), r, radial, closed);
    return this.geo(parent, g, material);
  }
  /** Turned part: profile [[radius, height], ...] revolved around dir, starting at p. Corners stay crisp. */
  lathe(parent, p, dir, profile, material, seg = 32) {
    const pos = [], nor = [], idx = [];
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, h0] = profile[i], [r1, h1] = profile[i + 1], l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, nh = -(r1 - r0) / l, b = pos.length / 3;
      for (let s = 0; s <= seg; s++) { const a = (s / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); pos.push(r0 * c, h0, r0 * q, r1 * c, h1, r1 * q); nor.push(nr * c, nh, nr * q, nr * c, nh, nr * q); }
      for (let s = 0; s < seg; s++) { const a = b + s * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, v3(dir).normalize())); g.translate(...p);
    return this.geo(parent, g, material);
  }
}

/** Two mirrored nodes; the first is the +x side. */
export const pair = (kit, parent, id, meta) => {
  const e = meta.explode || [0, 0, 0];
  return [['L', 1, 'левая', 'L'], ['R', -1, 'правая', 'R']].map(([s, k]) => kit.node(parent, `${id}_${s}`, { ...meta, explode: [e[0] * k, e[1], e[2]] }));
};
export { mesh, plain, wear, flipX, smoothstep };

/** Rotation that points local -Y from a to b and keeps local +Z as close to `front` as possible. */
export const aim = (a, b, front = [0, 0, 1]) => {
  const y = v3(a).sub(v3(b)).normalize(), x = new THREE.Vector3().crossVectors(y, v3(front)).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};
/** Wraps a local SDF so that it can be evaluated in the parent frame. */
export const placed = (f, pos, quat) => {
  const m = new THREE.Matrix4().compose(v3(pos), quat, new THREE.Vector3(1, 1, 1)).invert().elements;
  return (x, y, z) => f(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
};
