// Sparse surface nets: SDF -> indexed mesh, then attribute aware simplification.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { grad, clamp, smoothstep, noise, hypot } from './sdf.js';
await MeshoptSimplifier.ready;

const B = 8, N = B + 1;

/** Default colouring: bright worn edges, dark cavities. Multiplied with the material colour. */
export const wear = (amount = 0.55, dirt = 0.6) => (f, x, y, z, n, res) => {
  const e = Math.max(res * 1.6, 0.03);
  const lap = (f(x + e, y, z) + f(x - e, y, z) + f(x, y + e, z) + f(x, y - e, z) + f(x, y, z + e) + f(x, y, z - e)) / (6 * e);
  let occ = 0;
  for (const h of [0.05, 0.12, 0.25]) occ += Math.max(0, h - f(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / h;
  const edge = smoothstep(0.06, 0.22, lap) * (0.65 + 0.35 * noise(x * 5, y * 5, z * 5));
  const v = clamp(1 - (occ / 3) * dirt * 1.4, 0.12, 1) * (1 - 0.1 * (noise(x * 1.7, y * 1.7, z * 1.7) + 0.4)) + edge * amount;
  return [v, v, v];
};
export const plain = () => [1, 1, 1];

export function mesh(f, { min, max, res = 0.03, color = wear(), keep = 0.0018, safety = 1.45, simplify = true } = {}) {
  const nb = [0, 1, 2].map((a) => Math.ceil((max[a] - min[a]) / (res * B)));
  const blocks = new Map(), key = (i, j, k) => (i * 4096 + j) * 4096 + k, half = res * B * 0.5, lim = half * 1.7321 * safety;
  // coarse pass keeps only the blocks that the surface can cross
  for (let i = 0; i < nb[0]; i++) for (let j = 0; j < nb[1]; j++) for (let k = 0; k < nb[2]; k++) {
    const x0 = min[0] + i * B * res, y0 = min[1] + j * B * res, z0 = min[2] + k * B * res;
    if (Math.abs(f(x0 + half, y0 + half, z0 + half)) > lim) continue;
    const val = new Float32Array(N * N * N); let neg = 0, q = 0;
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) for (let c = 0; c < N; c++) { const v = f(x0 + a * res, y0 + b * res, z0 + c * res); val[q++] = v; if (v < 0) neg++; }
    if (neg && neg < q) blocks.set(key(i, j, k), { i, j, k, val, id: new Int32Array(B * B * B).fill(-1) });
  }
  const P = [];
  const corner = (a, b, c) => (a * N + b) * N + c;
  const E = [[0,0,0,1,0,0],[0,1,0,1,1,0],[0,0,1,1,0,1],[0,1,1,1,1,1],[0,0,0,0,1,0],[1,0,0,1,1,0],[0,0,1,0,1,1],[1,0,1,1,1,1],[0,0,0,0,0,1],[1,0,0,1,0,1],[0,1,0,0,1,1],[1,1,0,1,1,1]];
  for (const bl of blocks.values()) for (let a = 0; a < B; a++) for (let b = 0; b < B; b++) for (let c = 0; c < B; c++) {
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const e of E) {
      const v0 = bl.val[corner(a + e[0], b + e[1], c + e[2])], v1 = bl.val[corner(a + e[3], b + e[4], c + e[5])];
      if (v0 < 0 === v1 < 0) continue;
      const t = v0 / (v0 - v1);
      sx += e[0] + (e[3] - e[0]) * t; sy += e[1] + (e[4] - e[1]) * t; sz += e[2] + (e[5] - e[2]) * t; m++;
    }
    if (!m) continue;
    bl.id[(a * B + b) * B + c] = P.length / 3;
    P.push(min[0] + (bl.i * B + a + sx / m) * res, min[1] + (bl.j * B + b + sy / m) * res, min[2] + (bl.k * B + c + sz / m) * res);
  }
  const vert = (i, j, k) => { const bl = blocks.get(key(Math.floor(i / B), Math.floor(j / B), Math.floor(k / B))); return bl ? bl.id[((i & 7) * B + (j & 7)) * B + (k & 7)] : -1; };
  const I = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (const bl of blocks.values()) for (let a = 0; a < B; a++) for (let b = 0; b < B; b++) for (let c = 0; c < B; c++) {
    const i = bl.i * B + a, j = bl.j * B + b, k = bl.k * B + c, v0 = bl.val[corner(a, b, c)] < 0;
    if (v0 !== bl.val[corner(a + 1, b, c)] < 0 && j && k) quad(vert(i, j, k), vert(i, j - 1, k), vert(i, j - 1, k - 1), vert(i, j, k - 1), !v0);
    if (v0 !== bl.val[corner(a, b + 1, c)] < 0 && i && k) quad(vert(i, j, k), vert(i, j, k - 1), vert(i - 1, j, k - 1), vert(i - 1, j, k), !v0);
    if (v0 !== bl.val[corner(a, b, c + 1)] < 0 && i && j) quad(vert(i, j, k), vert(i - 1, j, k), vert(i - 1, j - 1, k), vert(i, j - 1, k), !v0);
  }
  const n = P.length / 3;
  if (!n) throw new Error('empty mesh');
  const pos = new Float32Array(P), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const ox = x, oy = y, oz = z;
    for (let s = 0; s < 3; s++) {
      const d = f(x, y, z); if (Math.abs(d) < 1e-5) break;
      const g = grad(f, x, y, z, res * 0.25), l2 = Math.max(0.1, g[0] ** 2 + g[1] ** 2 + g[2] ** 2), k = clamp(d / l2, -res * 0.4, res * 0.4);
      x -= g[0] * k; y -= g[1] * k; z -= g[2] * k;
    }
    if (hypot(x - ox, y - oy, z - oz) > res) { x = ox; y = oy; z = oz; }
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    const g = grad(f, x, y, z, res * 0.45), l = hypot(...g) || 1, nn = [g[0] / l, g[1] / l, g[2] / l];
    nor.set(nn, v * 3);
    col.set(color(f, x, y, z, nn, res), v * 3);
  }
  let idx = new Uint32Array(I);
  if (simplify) {
    const at = new Float32Array(n * 6);
    for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) { at[v * 6 + c] = nor[v * 3 + c]; at[v * 6 + 3 + c] = col[v * 3 + c]; }
    [idx] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, at, 6, [0.05, 0.05, 0.05, 0.015, 0.015, 0.015], null, 60, keep, ['ErrorAbsolute']);
  }
  return compact(pos, nor, col, idx);
}

function compact(pos, nor, col, idx) {
  const map = new Int32Array(pos.length / 3).fill(-1); let c = 0;
  const out = new Uint32Array(idx.length), p = [], n = [], k = [];
  idx.forEach((v, i) => {
    if (map[v] < 0) { map[v] = c++; p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); n.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); k.push(col[v * 3], col[v * 3 + 1], col[v * 3 + 2]); }
    out[i] = map[v];
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3));
  g.setIndex(new THREE.BufferAttribute(out, 1));
  return g;
}

/** Mirror a geometry across x = 0. */
export function flipX(g) {
  const o = g.clone(), p = o.attributes.position, n = o.attributes.normal, i = o.index.array.slice();
  for (let v = 0; v < p.count; v++) { p.setX(v, -p.getX(v)); n.setX(v, -n.getX(v)); }
  for (let t = 0; t < i.length; t += 3) { const s = i[t + 1]; i[t + 1] = i[t + 2]; i[t + 2] = s; }
  o.setIndex(new THREE.BufferAttribute(i, 1));
  return o;
}
