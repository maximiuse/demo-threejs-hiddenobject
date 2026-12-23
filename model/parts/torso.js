import { Kit } from '../kit.js';
import { torsoRaw } from '../bodies.js';
import { smoothstep, noise, normalized } from '../sdf.js';

export default function build() {
  const k = new Kit('torso', { ru: 'Торс', en: 'Torso', explode: [0, 0, 0] });
  const shirt = k.node(k.root, 'torso_shirt', { kind: 'component', layer: 'cloth', ru: 'Футболка', en: 'Undershirt', explode: [0, -7.4, -0.4] });
  const cloth = normalized((x, y, z) => { const a = Math.atan2(z, x); return torsoRaw(x, y, z) - 0.05 - 0.032 * smoothstep(3.6, 1.2, y) * Math.sin(y * 6 + 2.4 * noise(a * 2, y * 0.8, 5) + Math.cos(a * 2)) - 0.02 * noise(x * 1.5, y * 2, z * 1.5); });
  k.sdf(shirt, (x, y, z) => { const c = Math.max(0.12 - y, y - 5.35 - 0.9 * smoothstep(0.9, 1.6, Math.abs(x))); if (c > 0.4) return c; const d = cloth(x, y, z); return Math.max(d, -d - 0.05, c, Math.abs(x) - 2.6); }, 'fabric', { min: [-2.7, 0, -2], max: [2.7, 6.4, 2.1], res: 0.04 });
  return k.root;
}
