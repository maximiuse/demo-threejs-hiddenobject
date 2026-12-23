// Cut lines of the jacket, shared by the garment, the harness and the arm that wears the sleeve.
import { ellipsoid, chain, normalized, noise, smoothstep, hypot, inter, sub, plane } from './sdf.js';
import { jacket } from './bodies.js';

export const armhole = ellipsoid([3.45, 6.5, -0.42], [1.02, 1.42, 1.3]);
const pow = Math.pow, abs = Math.abs;
/** < 1 inside the neck opening */
export const collarR = (x, z) => { const w = z - 0.1, b = w > 0 ? 1.75 : 1.22; return pow(pow(abs(x) / 1.4, 3.2) + pow(abs(w) / b, 3.2), 1 / 3.2); };
/** signed distance (front view) to the opening between the zips */
export const opening = (x, y) => abs(x) - (0.9 + 0.3 * smoothstep(6.5, 7.9, y));
/** vest volume without the thickness */
export const vestCut = (x, y, z) => Math.max(-armhole(abs(x), y, z), z > 0 ? -opening(x, y) : -9, y > 7 ? (1 - collarR(x, z)) * 1.2 : -9);

const CUFF = [3.52, 4.3, -0.5];
export const cuffPlane = plane(CUFF, [0.3, -1, 0]);
const sleeveRaw = chain([[2.75, 6.75, -0.42, 0.9], [2.98, 6.35, -0.42, 0.93], [3.35, 5.2, -0.48, 0.86], [3.8, 3.8, -0.52, 0.82]], 0.3);
export const sleeveSmooth = normalized(sleeveRaw);
export const sleeve = normalized((x, y, z) => sleeveRaw(x, y, z) - 0.035 * noise(x * 1.6, y * 2.4, z * 1.6) - 0.02 * Math.sin(y * 9 + x * 5 + 3 * noise(x, y, z * 2)) * smoothstep(5.8, 4.9, y));
