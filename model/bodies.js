// Base surfaces. Every implant, garment and plate is laid over one of these.
import { sunion, smin, smax, ellipsoid, capsule, sphere, chain, mirrorX, rotated, normalized, noise, clamp, smoothstep, torus, hypot } from './sdf.js';

// ---------- head ----------
export const EYE = [0.5, 10.62, 1.36], EYE_R = 0.205;
const cranium = sunion(0.35,
  ellipsoid([0, 11.12, 0.28], [1.1, 1.24, 1.4]),
  ellipsoid([0, 10.75, -0.1], [1.06, 0.95, 1.0]),
  ellipsoid([0, 11.2, 0.95], [0.9, 0.85, 0.8]));
const face = sunion(0.3,
  ellipsoid([0, 10.25, 0.72], [0.95, 1.05, 0.95]),
  ellipsoid([0, 9.6, 0.78], [0.76, 0.75, 0.86]),
  mirrorX(chain([[0.82, 10.05, 0.12, 0.12], [0.76, 9.5, 0.3, 0.13], [0.52, 9.05, 0.95, 0.17], [0.2, 8.92, 1.38, 0.2]], 0.2)),
  ellipsoid([0, 8.98, 1.42], [0.34, 0.24, 0.28]));
const cheek = mirrorX(rotated(ellipsoid([0.68, 10.2, 1.12], [0.3, 0.17, 0.36]), [0.68, 10.2, 1.12], [0, 25, -12]));
const brow = mirrorX(chain([[0.14, 10.84, 1.62, 0.11], [0.45, 10.93, 1.56, 0.12], [0.8, 10.86, 1.24, 0.11]], 0.1));
const socket = mirrorX(ellipsoid([0.5, 10.6, 1.78], [0.27, 0.19, 0.3]));
const noseBridge = chain([[0, 10.78, 1.62, 0.1], [0, 10.45, 1.77, 0.105], [0, 10.16, 1.97, 0.12]], 0.1);
const noseTip = sunion(0.08, ellipsoid([0, 10.08, 2.0], [0.14, 0.12, 0.15]), mirrorX(ellipsoid([0.15, 10.02, 1.83], [0.105, 0.1, 0.15])), ellipsoid([0, 9.98, 1.88], [0.06, 0.08, 0.14]));
const noseSide = mirrorX(chain([[0.06, 10.5, 1.62, 0.12], [0.16, 10.12, 1.7, 0.13]], 0.1));
const nostril = mirrorX(rotated(ellipsoid([0.085, 9.945, 1.9], [0.045, 0.05, 0.085]), [0.085, 9.945, 1.9], [0, -18, 0]));
const muzzle = ellipsoid([0, 9.56, 1.35], [0.5, 0.42, 0.42]);
const upperLip = mirrorX(chain([[0, 9.575, 1.79, 0.052], [0.1, 9.59, 1.775, 0.055], [0.26, 9.562, 1.7, 0.042], [0.43, 9.55, 1.55, 0.022]], 0.04));
const lowerLip = mirrorX(chain([[0, 9.455, 1.765, 0.07], [0.18, 9.468, 1.73, 0.06], [0.41, 9.535, 1.56, 0.022]], 0.05));
const mouthLine = mirrorX(chain([[0, 9.518, 1.87, 0.02], [0.2, 9.526, 1.8, 0.018], [0.46, 9.55, 1.58, 0.016]], 0.02));
const chinFold = mirrorX(chain([[0, 9.27, 1.8, 0.07], [0.25, 9.3, 1.7, 0.05]], 0.05));
const naso = mirrorX(chain([[0.24, 10.02, 1.82, 0.04], [0.4, 9.75, 1.72, 0.035], [0.5, 9.52, 1.58, 0.025]], 0.05));
const templeDent = mirrorX(ellipsoid([1.2, 10.85, 1.0], [0.18, 0.42, 0.42]));
const cheekDent = mirrorX(ellipsoid([0.98, 9.72, 1.12], [0.25, 0.38, 0.42]));

const earShape = (() => {
  const c = [1.16, 10.36, 0.02], e = [0, -24, -8];
  const slab = ellipsoid(c, [0.075, 0.47, 0.3]), helix = (x, y, z) => { const v = (y - 10.42) / 0.4, w = (z - 0.02) / 0.27, r = hypot(v, w); return hypot((r - 1) * 0.3, x - 1.2) - 0.055; };
  const bowl = ellipsoid([1.27, 10.33, 0.08], [0.11, 0.2, 0.13]), groove = (x, y, z) => { const v = (y - 10.44) / 0.4, w = (z - 0.02) / 0.27, r = hypot(v, w); return hypot((r - 0.72) * 0.3, x - 1.25) - 0.04; };
  const anti = chain([[1.21, 10.62, 0.0, 0.035], [1.225, 10.42, -0.1, 0.045], [1.22, 10.2, -0.04, 0.045]], 0.06), tragus = ellipsoid([1.17, 10.31, 0.25], [0.06, 0.08, 0.05]), lobe = ellipsoid([1.15, 9.98, 0.1], [0.06, 0.13, 0.13]);
  return rotated((x, y, z) => {
    let d = smin(slab(x, y, z), helix(x, y, z) + Math.max(0, 10.12 - y) * 0.5, 0.05);
    d = smax(d, -groove(x, y, z), 0.05); d = smax(d, -bowl(x, y, z), 0.06);
    d = smin(d, anti(x, y, z), 0.05); d = smin(d, tragus(x, y, z), 0.05);
    return smin(d, lobe(x, y, z), 0.08);
  }, c, e);
})();
const ear = mirrorX(earShape);

const neckCore = (x, y, z) => { // oval column leaning forward
  const t = clamp((y - 7) / 3), zc = -0.28 + t * 0.35, a = 0.88 + (1 - t) * 0.08 + smoothstep(7.9, 7, y) * 0.35, b = 0.84 + smoothstep(7.9, 7, y) * 0.12;
  return Math.max((hypot(x / a, (z - zc) / b) - 1) * Math.min(a, b), y - 10.3, 6.4 - y);
};
const scm = mirrorX(chain([[0.82, 9.75, -0.18, 0.16], [0.62, 8.6, 0.32, 0.15], [0.18, 7.45, 0.72, 0.1]], 0.2));
const larynx = chain([[0, 8.7, 0.72, 0.13], [0, 8.42, 0.76, 0.16], [0, 8.0, 0.68, 0.13]], 0.1);

/** Almond shaped eyelid opening, signed distance in the front view. */
export const eyeOpening = (x, y) => {
  const u = (Math.abs(x) - 0.5) / 0.235, v = y - 10.615 - 0.012 * u, up = 0.062 * (1 - u * u) - 0.004 * u, lo = -0.056 * (1 - u * u * 0.9 - 0.1 * u);
  return Math.max(v - up, lo - v, (Math.abs(u) - 1) * 0.2);
};

export const skullForm = sunion(0.3, cranium, ellipsoid([0, 10.25, 0.72], [0.9, 1.0, 0.92]));

export const headRaw = (x, y, z) => {
  let d = smin(cranium(x, y, z), face(x, y, z), 0.35);
  if (d < 1.2) d = features(d, x, y, z);
  let n = neckCore(x, y, z); n = smin(n, scm(x, y, z), 0.18); n = smin(n, larynx(x, y, z), 0.16);
  return smin(d, n, 0.16);
};
function features(d, x, y, z) {
  d = smin(d, cheek(x, y, z), 0.28);
  d = smax(d, -templeDent(x, y, z), 0.3); d = smax(d, -cheekDent(x, y, z), 0.35);
  if (z > 0.9) {
    d = smin(d, brow(x, y, z), 0.2);
    d = smax(d, -socket(x, y, z), 0.22);
    d = smin(d, muzzle(x, y, z), 0.25);
    d = smin(d, noseSide(x, y, z), 0.16);
    d = smin(d, noseBridge(x, y, z), 0.12); d = smin(d, noseTip(x, y, z), 0.1);
    d = smax(d, -nostril(x, y, z), 0.05);
    d = smax(d, -naso(x, y, z), 0.12); d = smax(d, -chinFold(x, y, z), 0.14);
    d = smin(d, upperLip(x, y, z), 0.05); d = smin(d, lowerLip(x, y, z), 0.05);
    d = smax(d, -mouthLine(x, y, z), 0.045);
    // lids wrap the eyeball, then the opening is cut
    const ax = Math.abs(x), eb = hypot(ax - EYE[0], y - EYE[1], z - EYE[2]), open = eyeOpening(x, y);
    d = smin(d, eb - EYE_R - 0.04, 0.09);
    if (z > 1.3 && d < 0.2) d = smax(d, -open, 0.02);
  }
  return smin(d, ear(x, y, z), 0.07);
}

// ---------- torso ----------
const spline = (tab) => (y) => { // monotone enough for body profiles
  const n = tab.length; if (y <= tab[0][0]) return tab[0].slice(1); if (y >= tab[n - 1][0]) return tab[n - 1].slice(1);
  let i = 0; while (y > tab[i + 1][0]) i++;
  const a = tab[Math.max(0, i - 1)], b = tab[i], c = tab[i + 1], e = tab[Math.min(n - 1, i + 2)], t = (y - b[0]) / (c[0] - b[0]);
  return b.slice(1).map((_, k) => { k++; const m0 = ((c[k] - a[k]) / (c[0] - a[0] || 1)) * (c[0] - b[0]), m1 = ((e[k] - b[k]) / (e[0] - b[0] || 1)) * (c[0] - b[0]); const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m1; });
};
// y, half width, front depth, back depth
const PROFILE = spline([[-1, 2.25, 1.55, 1.5], [0.5, 2.27, 1.58, 1.52], [2, 2.24, 1.55, 1.55], [3.5, 2.32, 1.6, 1.66], [4.8, 2.45, 1.72, 1.78], [5.8, 2.48, 1.66, 1.8], [6.6, 2.4, 1.3, 1.65], [7.2, 2.1, 0.88, 1.35], [7.7, 1.55, 0.55, 1.0], [8.2, 0.95, 0.3, 0.7]]);
const trunk = (x, y, z) => {
  const [a, f, b] = PROFILE(y), c = z >= 0 ? f : b, n = 2.45;
  const q = Math.pow(Math.pow(Math.abs(x) / a, n) + Math.pow(Math.abs(z) / c, n), 1 / n);
  return Math.max(q < 0.2 ? -Math.min(a, c) : hypot(x, z) * (1 - 1 / q), -0.25 - y, y - 9.4);
};
const shoulders = mirrorX(sunion(0.4, chain([[0.5, 8.0, -0.4, 0.42], [1.7, 7.42, -0.4, 0.52], [2.6, 6.95, -0.4, 0.68]], 0.3), ellipsoid([2.42, 6.5, -0.35], [0.75, 0.95, 0.8])));
const pecs = mirrorX(ellipsoid([1.0, 5.8, 0.72], [1.2, 0.85, 0.95]));
export const torsoRaw = (x, y, z) => { let d = smin(trunk(x, y, z), shoulders(x, y, z), 0.45); d = smin(d, pecs(x, y, z), 0.4); return d; };
export const torso = normalized(torsoRaw, 0.06);

const clavicle = mirrorX(chain([[0.16, 7.18, 0.92, 0.1], [0.9, 7.38, 0.75, 0.1], [1.7, 7.5, 0.3, 0.1]], 0.1));
export const bustRaw = (x, y, z) => { // neck + shoulders skin
  let d = smin(torsoRaw(x, y, z), headRaw(x, y, z), 0.3);
  if (y > 6.6 && y < 8.2) { d = smin(d, clavicle(x, y, z), 0.22); d = smax(d, -(hypot(x, y - 7.28, z - 1.08) - 0.13), 0.2); }
  return d;
};
export const bust = normalized(bustRaw);

// ---------- jacket ----------
const J = 0.2;
const fold = (x, y, z) => { // cloth folds gather above the hem and under the arms
  const low = smoothstep(3.6, 1.2, y) * smoothstep(0.4, 1.0, y), a = Math.atan2(z, x);
  const s = Math.sin(y * 5.2 + 1.6 * noise(a * 2.2, y * 0.7, 3.1) * 2 + Math.cos(a * 2) * 1.4);
  return low * 0.05 * s * (0.55 + 0.45 * noise(a * 3, y, 9)) + 0.03 * noise(x * 1.1, y * 1.3, z * 1.1);
};
export const jacketRaw = (x, y, z) => { const d = torsoRaw(x, y, z); return d > 0.8 ? d - J : d - J - fold(x, y, z); };
export const jacket = normalized(jacketRaw, 0.06);
/** Smooth variant used as the seat for hard plates. */
export const jacketSmooth = normalized((x, y, z) => torsoRaw(x, y, z) - J - 0.02, 0.06);

// ---------- arm axes ----------
export const SHOULDER = [3.0, 6.85, -0.45], ELBOW = [4.2, 3.05, -0.5], WRIST = [5.12, -0.25, 0.75];
