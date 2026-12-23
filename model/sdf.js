// Signed distance toolkit. Every function is (x, y, z) => distance, negative inside.
// Model units: 1 unit = 100 px of the enlarged reference sheet, about 6.35 cm.

const { abs, max, min, sqrt, cos, sin, sign } = Math;
// Math.hypot is an order of magnitude slower than this in V8
export const hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c);
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- combinators ----------
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
/** Chamfered intersection: a 45 degree cut of size c on the shared edge. */
export const cmax = (a, b, c) => max(a, b, (a + b + c) * 0.70710678);

export const union = (...f) => (x, y, z) => { let d = 1e9; for (const g of f) { const e = g(x, y, z); if (e < d) d = e; } return d; };
export const sunion = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
export const inter = (...f) => (x, y, z) => { let d = -1e9; for (const g of f) { const e = g(x, y, z); if (e > d) d = e; } return d; };
export const sinter = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smax(d, f[i](x, y, z), k); return d; };
export const cinter = (c, a, b) => (x, y, z) => cmax(a(x, y, z), b(x, y, z), c);
export const sub = (a, b) => (x, y, z) => max(a(x, y, z), -b(x, y, z));
export const ssub = (k, a, b) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k);
export const offset = (f, r) => (x, y, z) => f(x, y, z) - r;
export const mirrorX = (f) => (x, y, z) => f(abs(x), y, z);

// ---------- primitives ----------
export const sphere = (c, r) => (x, y, z) => hypot(x - c[0], y - c[1], z - c[2]) - r;
export const ellipsoid = (c, r) => (x, y, z) => {
  const px = x - c[0], py = y - c[1], pz = z - c[2];
  const k0 = hypot(px / r[0], py / r[1], pz / r[2]);
  const k1 = hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
  return k1 < 1e-9 ? -min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
};
/** Capsule with a different radius at each end. */
export const capsule = (a, b, ra, rb = ra) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], bb = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const h = clamp((px * bx + py * by + pz * bz) / bb);
    return hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
  };
};
/** Smooth chain of capsules: pts = [[x, y, z, r], ...]. */
export const chain = (pts, k = 0.1) => sunion(k, ...pts.slice(1).map((p, i) => capsule(pts[i], p, pts[i][3], p[3])));
export const box = (c, h, r = 0) => (x, y, z) => {
  const qx = abs(x - c[0]) - h[0] + r, qy = abs(y - c[1]) - h[1] + r, qz = abs(z - c[2]) - h[2] + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
};
/** Capped cylinder along an axis ('x' | 'y' | 'z') with a chamfered rim. */
export const cyl = (c, r, h, axis = 'y', ch = 0) => {
  const f = (a, b, l) => cmax(hypot(a, b) - r, abs(l) - h, ch);
  if (axis === 'x') return (x, y, z) => f(y - c[1], z - c[2], x - c[0]);
  if (axis === 'z') return (x, y, z) => f(x - c[0], y - c[1], z - c[2]);
  return (x, y, z) => f(x - c[0], z - c[2], y - c[1]);
};
export const torus = (c, R, r, axis = 'y') => {
  const f = (a, b, l) => hypot(hypot(a, b) - R, l) - r;
  if (axis === 'x') return (x, y, z) => f(y - c[1], z - c[2], x - c[0]);
  if (axis === 'z') return (x, y, z) => f(x - c[0], y - c[1], z - c[2]);
  return (x, y, z) => f(x - c[0], z - c[2], y - c[1]);
};
export const plane = (p, n) => { const l = hypot(...n), a = n[0] / l, b = n[1] / l, c = n[2] / l, d = a * p[0] + b * p[1] + c * p[2]; return (x, y, z) => a * x + b * y + c * z - d; };
export const plane3 = (p, q, r) => {
  const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
  return plane(p, [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
};

// ---------- transforms ----------
/** Evaluate f in a frame rotated by euler angles (XYZ, degrees) around pivot c. */
export const rotated = (f, c, e) => {
  const [a, b, g] = e.map((v) => (v * Math.PI) / 180);
  const ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), cg = cos(g), sg = sin(g);
  const m = [cb * cg, -cb * sg, sb, ca * sg + sa * sb * cg, ca * cg - sa * sb * sg, -sa * cb, sa * sg - ca * sb * cg, sa * cg + ca * sb * sg, ca * cb];
  return (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    return f(m[0] * px + m[3] * py + m[6] * pz + c[0], m[1] * px + m[4] * py + m[7] * pz + c[1], m[2] * px + m[5] * py + m[8] * pz + c[2]);
  };
};

// ---------- 2D ----------
/** Exact signed distance to a polygon. r > 0 rounds the outside corners without growing it. */
export const poly2 = (pts, r = 0) => {
  let p = pts;
  const n = p.length;
  return (u, v) => {
    let d = 1e18, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ex = p[j][0] - p[i][0], ey = p[j][1] - p[i][1], wx = u - p[i][0], wy = v - p[i][1];
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
      const bx = wx - ex * t, by = wy - ey * t, q = bx * bx + by * by;
      if (q < d) d = q;
      const c1 = v >= p[i][1], c2 = v < p[j][1], c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * sqrt(d) - r;
  };
};
export const line2 = (pts) => (u, v) => {
  let d = 1e18;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], ex = b[0] - a[0], ey = b[1] - a[1], wx = u - a[0], wy = v - a[1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1));
    const q = (wx - ex * t) ** 2 + (wy - ey * t) ** 2;
    if (q < d) d = q;
  }
  return sqrt(d);
};
export const box2 = (c, h, r = 0) => (u, v) => { const a = abs(u - c[0]) - h[0] + r, b = abs(v - c[1]) - h[1] + r; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r; };
export const circ2 = (c, r) => (u, v) => hypot(u - c[0], v - c[1]) - r;

// ---------- calculus ----------
export const grad = (f, x, y, z, e = 0.004) => {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e), k = 1 / (4 * e);
  return [(a - b - c + d) * k, (-a - b + c + d) * k, (-a + b - c + d) * k];
};
/**
 * Rescales f to an even distance field and caches it in lazily filled bricks (cubic B-spline
 * lookup), so that dozens of plates can share one expensive body surface.
 */
export const normalized = (f, step = 0.04) => {
  const S = 13, C = 11, bricks = new Map(), raw = new Float32Array(S * S * S), w = 8 * step;
  const fill = (i, j, k) => {
    const x0 = i * w - 2 * step, y0 = j * w - 2 * step, z0 = k * w - 2 * step, out = new Float32Array(C * C * C);
    for (let a = 0, q = 0; a < S; a++) for (let b = 0; b < S; b++) for (let c = 0; c < S; c++) raw[q++] = f(x0 + a * step, y0 + b * step, z0 + c * step);
    for (let a = 1, q = 0; a <= C; a++) for (let b = 1; b <= C; b++) for (let c = 1; c <= C; c++) {
      const o = (a * S + b) * S + c, gx = raw[o + S * S] - raw[o - S * S], gy = raw[o + S] - raw[o - S], gz = raw[o + 1] - raw[o - 1];
      out[q++] = raw[o] / max(0.35, hypot(gx, gy, gz) / (2 * step));
    }
    return out;
  };
  return (x, y, z) => {
    const i = Math.floor(x / w), j = Math.floor(y / w), k = Math.floor(z / w), key = ((i + 512) * 1024 + j + 512) * 1024 + k + 512;
    let g = bricks.get(key); if (!g) { const d = f(x, y, z); if (abs(d) > 0.3) { const g = grad(f, x, y, z, step), q = d / max(0.35, hypot(g[0], g[1], g[2])); if (abs(q) > 0.5) return q; } } // far away: not worth a brick
    if (!g) bricks.set(key, (g = fill(i, j, k)));
    const px = (x - i * w) / step, py = (y - j * w) / step, pz = (z - k * w) / step;
    const a = min(7, px | 0), b = min(7, py | 0), c = min(7, pz | 0), u = px - a, v = py - b, t = pz - c;
    const u1 = 1 - u, v1 = 1 - v, t1 = 1 - t;
    const u0 = u1 * u1 * u1, u3 = u * u * u, uu = 3 * u3 - 6 * u * u + 4, u2 = 6 - u0 - uu - u3;
    const v0 = v1 * v1 * v1, v3 = v * v * v, vv = 3 * v3 - 6 * v * v + 4, v2 = 6 - v0 - vv - v3;
    const t0 = t1 * t1 * t1, t3 = t * t * t, tt = 3 * t3 - 6 * t * t + 4, t2 = 6 - t0 - tt - t3;
    let s = 0, o = (a * C + b) * C + c;
    for (let m = 0; m < 4; m++, o += C * C) {
      const wm = m === 0 ? u0 : m === 1 ? uu : m === 2 ? u2 : u3;
      const o1 = o + C, o2 = o1 + C, o3 = o2 + C;
      s += wm * (v0 * (t0 * g[o] + tt * g[o + 1] + t2 * g[o + 2] + t3 * g[o + 3]) + vv * (t0 * g[o1] + tt * g[o1 + 1] + t2 * g[o1 + 2] + t3 * g[o1 + 3])
        + v2 * (t0 * g[o2] + tt * g[o2 + 1] + t2 * g[o2 + 2] + t3 * g[o2 + 3]) + v3 * (t0 * g[o3] + tt * g[o3 + 1] + t2 * g[o3 + 2] + t3 * g[o3 + 3]));
    }
    return s / 216;
  };
};

// ---------- noise ----------
const hash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 1440662683) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export const noise = (x, y, z) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const u = f(x - i), v = f(y - j), w = f(z - k);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
};
export const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- conforming plates ----------
const UV = { z: (x, y, z) => [x, y, z], x: (x, y, z) => [z, y, x], y: (x, y, z) => [x, z, y] };
/**
 * Armour plate cut from a layer that follows the surface of `body`.
 *   shape   2D distance (u, v) or polygon points, drawn in the projection plane
 *   axis    'z' front/back (u=x, v=y) | 'x' side (u=z, v=y) | 'y' top (u=x, v=z)
 *   side    +1 / -1: which half space is kept, `from` moves the dividing plane; 0 keeps both
 *   h       [bottom, top] of the layer above the body
 *   ch      chamfer of the outer edge
 *   grooves [{ line | shape, w, d }] cut from the top by depth d
 *   raise   [{ shape, h, ch }] steps added on top
 *   holes   [2D distance] cut through
 */
export const plate = (body, { shape, axis = 'z', side = 1, from = 0, h = [0, 0.08], ch = 0.03, grooves = [], raise = [], holes = [] }) => {
  const s2 = Array.isArray(shape) ? poly2(shape) : shape;
  const uv = UV[axis];
  const gr = grooves.map((g) => { const l = g.line ? line2(g.line) : null; const s = g.shape && (Array.isArray(g.shape) ? poly2(g.shape) : g.shape); return { f: l ? (u, v) => l(u, v) - g.w : s, d: g.d ?? 0.03, ch: g.ch ?? 0.012 }; });
  const ra = raise.map((r) => ({ f: Array.isArray(r.shape) ? poly2(r.shape) : r.shape, h: r.h, ch: r.ch ?? ch }));
  const ho = holes.map((q) => (Array.isArray(q) ? poly2(q) : q));
  return (x, y, z) => {
    const [u, v, w] = uv(x, y, z);
    const o = s2(u, v), half = side ? from - w * side : -9;
    if (o > 0.6 || half > 0.6) return max(o, half);
    const b = body(x, y, z);
    let d = cmax(b - h[1], o, ch);
    for (const r of ra) d = min(d, cmax(b - h[1] - r.h, r.f(u, v), r.ch));
    for (const g of gr) d = max(d, -cmax(g.f(u, v), h[1] - g.d - b, 0));
    for (const q of ho) d = cmax(d, -q(u, v), ch * 0.5);
    return max(d, h[0] - b, half);
  };
};
/** Walk along the projection axis from outside and return the point + normal where body = h. */
export const surfacePoint = (body, u, v, axis = 'z', side = 1, h = 0, start = axis === 'y' ? 14 : 6) => {
  const at = (w) => (axis === 'z' ? [u, v, w] : axis === 'x' ? [w, v, u] : [u, w, v]);
  let w = start * side;
  for (let i = 0; i < 400; i++) { const d = body(...at(w)) - h; if (abs(d) < 1e-4) break; w -= side * d * 0.7; if (w * side < -start) break; }
  if (abs(body(...at(w)) - h) > 0.01) throw new Error(`no surface under (${u}, ${v}) along ${axis}`);
  const p = at(w), g = grad(body, ...p, 0.01), l = hypot(...g);
  return { p, n: g.map((c) => c / l) };
};
