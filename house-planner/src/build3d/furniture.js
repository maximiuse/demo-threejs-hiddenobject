// Мебель. Каждая функция рисует предмет в местных координатах: центр в плане — (0, 0), спинка у −z, лицо к +z; w × d — размеры в плане.
import * as THREE from '../../lib/three.min.js';
import { material } from '../config.js';
import { color, finish, glass } from './materials.js';

const ANGLE = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };

export function addFurniture(batch, layout, state, catalog, mats) {
  const m = {
    ...mats,
    front: finish(material(catalog, state, 'kitchenColor')),
    top: finish(material(catalog, state, 'worktop')),
    wood: finish({ pattern: 'laminate', colors: ['#d8aa68', '#d3a35f', '#ddb274'], line: '#b98742', size: 0.13 }),
    woodDark: color('#a8773f'),
    appliance: color('#d9dbdc', { rough: 0.45 }),
    ceramic: color('#fbfbfa', { rough: 0.25 }),
    dark: color('#23282c', { rough: 0.35 }),
    fabric: color('#a9b1b4', { rough: 1 }),
    fabricLight: color('#bcc3c5', { rough: 1 }),
    linen: color('#f0eeea', { rough: 1 }),
    blanket: color('#7f9486', { rough: 1 }),
    accent: color('#d8a13c', { rough: 1 }),
    chrome: color('#c4cacd', { rough: 0.2, metal: 0.4 }),
  };
  for (const f of layout.furniture) {
    const turned = f.face === 'E' || f.face === 'W';
    const w = turned ? f.z1 - f.z0 : f.x1 - f.x0;
    const d = turned ? f.x1 - f.x0 : f.z1 - f.z0;
    batch.at((f.x0 + f.x1) / 2, 0, (f.z0 + f.z1) / 2, ANGLE[f.face], (b) => ITEMS[f.type]?.(b, m, w, d, f));
  }
}

const legs = (b, mat, w, d, h, t = 0.05, inset = 0) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.block(mat, x * (w / 2 - t / 2 - inset), 0, z * (d / 2 - t / 2 - inset), t, h, t);
};

/** Мягкая деталь: брусок со скошенными верхними рёбрами. */
function cushion(b, mat, x0, y0, z0, x1, y1, z1, r = 0.04) {
  const y = y1 - r;
  b.box(mat, x0, y0, z0, x1, y, z1);
  const a = [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]];
  const t = [[x0 + r, y1, z1 - r], [x1 - r, y1, z1 - r], [x1 - r, y1, z0 + r], [x0 + r, y1, z0 + r]];
  for (let i = 0; i < 4; i++) b.quad(mat, a[i], a[(i + 1) % 4], t[(i + 1) % 4], t[i]);
  b.quad(mat, ...t);
}

/** Напольный шкаф кухни с дверцами. */
function cabinet(b, m, w, d, doors, h = 0.86) {
  b.box(m.dark, -w / 2, 0, -d / 2, w / 2, 0.09, d / 2 - 0.05);
  b.box(m.front, -w / 2, 0.09, -d / 2, w / 2, h, d / 2 - 0.02);
  const dw = w / doors;
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + i * dw;
    b.box(m.front, x + 0.004, 0.1, d / 2 - 0.02, x + dw - 0.004, h - 0.01, d / 2);
    const hx = doors === 1 ? x + 0.06 : i ? x + 0.05 : x + dw - 0.05;
    b.box(m.dark, hx - 0.007, h - 0.22, d / 2, hx + 0.007, h - 0.07, d / 2 + 0.02);
  }
}
const worktop = (b, m, w, d) => b.box(m.top, -w / 2, 0.86, -d / 2, w / 2, 0.9, d / 2 + 0.015);

const ITEMS = {
  shower(b, m, w, d, f) {
    b.box(m.ceramic, -w / 2, 0, -d / 2, w / 2, 0.05, d / 2);
    b.cylinder(m.chrome, 0, 0.05, 0, 0.045, 0.004);
    const g = glass('#bfe0e4', 0.3);
    // Стекло — с тех сторон, где нет стены
    if (f.free.includes('front')) {
      b.box(g, -w / 2 + 0.01, 0.05, d / 2 - 0.02, w / 2 - 0.01, 2, d / 2 - 0.012);
      b.box(m.chrome, -w / 2, 1.99, d / 2 - 0.028, w / 2, 2.01, d / 2 - 0.004);
    }
    for (const [side, s] of [['left', -1], ['right', 1]]) {
      if (!f.free.includes(side)) continue;
      const [x0, x1] = [s * (w / 2 - 0.012), s * (w / 2 - 0.02)].sort((p, q) => p - q);
      const [t0, t1] = [s * (w / 2 - 0.004), s * (w / 2 - 0.028)].sort((p, q) => p - q);
      b.box(g, x0, 0.05, -d / 2 + 0.01, x1, 2, d / 2 - 0.02);
      b.box(m.chrome, t0, 1.99, -d / 2, t1, 2.01, d / 2);
    }
    b.cylinder(m.chrome, w / 2 - 0.1, 0.95, -d / 2 + 0.05, 0.012, 1.2);
    b.box(m.chrome, w / 2 - 0.11, 2.13, -d / 2 + 0.05, w / 2 - 0.09, 2.15, -d / 2 + 0.3);
    b.cylinder(m.chrome, w / 2 - 0.1, 2.1, -d / 2 + 0.3, 0.1, 0.02);
    b.box(m.chrome, w / 2 - 0.2, 1.05, -d / 2 + 0.02, w / 2, 1.09, -d / 2 + 0.08);
  },
  bathtub(b, m, w, d) {
    const [h, t] = [0.56, 0.07];
    b.box(m.ceramic, -w / 2, 0, -d / 2, w / 2, 0.14, d / 2);
    b.box(m.ceramic, -w / 2, 0.14, -d / 2, -w / 2 + t, h, d / 2);
    b.box(m.ceramic, w / 2 - t, 0.14, -d / 2, w / 2, h, d / 2);
    b.box(m.ceramic, -w / 2 + t, 0.14, -d / 2, w / 2 - t, h, -d / 2 + t);
    b.box(m.ceramic, -w / 2 + t, 0.14, d / 2 - t, w / 2 - t, h, d / 2);
    b.cylinder(m.chrome, w / 2 - 0.25, 0.14, 0, 0.03, 0.004);
    b.box(m.chrome, w / 2 - 0.05, h, -0.015, w / 2 - 0.02, h + 0.16, 0.015);
    b.box(m.chrome, w / 2 - 0.2, h + 0.13, -0.015, w / 2 - 0.02, h + 0.16, 0.015);
  },
  basin(b, m, w, d) {
    b.box(m.woodDark, -w / 2 + 0.02, 0.32, -d / 2, w / 2 - 0.02, 0.78, d / 2 - 0.03);
    b.box(m.dark, -w / 2 + 0.02, 0.545, d / 2 - 0.03, w / 2 - 0.02, 0.555, d / 2 - 0.028);
    b.box(m.ceramic, -w / 2, 0.78, -d / 2, w / 2, 0.86, d / 2);
    b.geometry(color('#dfe3e4', { rough: 0.3 }), new THREE.CircleGeometry(0.17, 28).rotateX(-Math.PI / 2).scale(1.15, 1, 0.8), 0, 0.863, 0.03);
    b.box(m.chrome, -0.012, 0.86, -d / 2 + 0.05, 0.012, 1, -d / 2 + 0.075);
    b.box(m.chrome, -0.012, 0.98, -d / 2 + 0.05, 0.012, 1, -d / 2 + 0.18);
    b.box(m.woodDark, -w / 2 + 0.05, 1.12, -d / 2, w / 2 - 0.05, 1.86, -d / 2 + 0.02);
    b.box(color('#c8d8de', { rough: 0.08, metal: 0.2 }), -w / 2 + 0.07, 1.14, -d / 2 + 0.02, w / 2 - 0.07, 1.84, -d / 2 + 0.024);
  },
  toilet(b, m, w, d) {
    b.box(m.ceramic, -w / 2, 0.36, -d / 2, w / 2, 0.8, -d / 2 + 0.17);
    b.box(m.ceramic, -w / 2 + 0.06, 0, -d / 2, w / 2 - 0.06, 0.36, -d / 2 + 0.2);
    b.box(m.chrome, -0.05, 0.8, -d / 2 + 0.06, 0.05, 0.808, -d / 2 + 0.11);
    const bowl = (r1, r2, y, h, mat) => b.geometry(mat, new THREE.CylinderGeometry(r2, r1, h, 28).scale(1, 1, 1.32), 0, y + h / 2, 0.075);
    bowl(0.11, 0.18, 0, 0.38, m.ceramic);
    bowl(0.187, 0.187, 0.38, 0.035, color('#f3f3f1', { rough: 0.3 }));
  },
  towel(b, m, w, d) {
    for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) b.box(m.chrome, x - 0.015, 0.6, -d / 2 + 0.02, x + 0.015, 1.7, -d / 2 + 0.05);
    for (let i = 0; i < 9; i++) b.box(m.chrome, -w / 2, 0.66 + i * 0.12, -d / 2 + 0.045, w / 2, 0.685 + i * 0.12, -d / 2 + 0.07);
    b.box(m.blanket, -w / 2 + 0.07, 0.98, -d / 2 + 0.07, w / 2 - 0.07, 1.4, d / 2);
  },
  washer(b, m, w, d) {
    b.box(m.ceramic, -w / 2 + 0.01, 0.02, -d / 2, w / 2 - 0.01, 0.85, d / 2 - 0.03);
    b.box(m.appliance, -w / 2 + 0.03, 0.72, d / 2 - 0.03, w / 2 - 0.03, 0.82, d / 2 - 0.022);
    b.geometry(m.chrome, new THREE.CircleGeometry(0.19, 32), 0, 0.4, d / 2 - 0.022);
    b.geometry(m.dark, new THREE.CircleGeometry(0.15, 32), 0, 0.4, d / 2 - 0.018);
  },
  boiler(b, m, w, d) {
    b.box(m.ceramic, -w / 2 + 0.03, 0.05, -d / 2 + 0.02, w / 2 - 0.03, 1.75, d / 2 - 0.02);
    b.box(m.dark, -0.1, 1.45, d / 2 - 0.02, 0.1, 1.53, d / 2 - 0.014);
    for (const x of [-0.15, 0.15]) b.cylinder(m.chrome, x, 1.75, 0, 0.018, 0.5);
  },
  fridge(b, m, w, d) {
    b.box(m.appliance, -w / 2 + 0.005, 0.02, -d / 2, w / 2 - 0.005, 1.95, d / 2 - 0.05);
    for (const [y0, y1, hy] of [[0.04, 0.74, 0.5], [0.755, 1.945, 0.82]]) {
      b.box(m.appliance, -w / 2 + 0.005, y0, d / 2 - 0.045, w / 2 - 0.005, y1, d / 2);
      b.box(m.dark, w / 2 - 0.07, hy, d / 2, w / 2 - 0.05, hy + 0.2 + (hy > 0.6 ? 0.15 : 0), d / 2 + 0.022);
    }
  },
  sink(b, m, w, d) {
    cabinet(b, m, w, d, 2);
    worktop(b, m, w, d);
    b.box(m.chrome, -0.27, 0.9, -0.2, 0.27, 0.906, 0.21);
    b.box(color('#5d666b', { rough: 0.4 }), -0.24, 0.9, -0.14, 0.24, 0.909, 0.18);
    b.cylinder(m.chrome, 0, 0.9, -0.2, 0.014, 0.26);
    b.box(m.chrome, -0.012, 1.14, -0.2, 0.012, 1.165, 0.0);
  },
  dishwasher(b, m, w, d) {
    cabinet(b, m, w, d, 1);
    worktop(b, m, w, d);
    b.box(m.appliance, -w / 2 + 0.01, 0.76, d / 2, w / 2 - 0.01, 0.85, d / 2 + 0.006);
  },
  cooker(b, m, w, d, f) {
    cabinet(b, m, w, d, 1);
    worktop(b, m, w, d);
    b.box(m.dark, -0.27, 0.9, -0.24, 0.27, 0.908, 0.25);
    const ring = color(f.hob === 'ceramic' ? '#7c2f28' : '#59636a', { rough: 0.5 });
    for (const [x, z, r] of [[-0.13, -0.11, 0.08], [0.13, -0.11, 0.065], [-0.13, 0.12, 0.065], [0.13, 0.12, 0.09]]) {
      b.geometry(ring, f.hob === 'ceramic' ? new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2) : new THREE.RingGeometry(r - 0.008, r, 32).rotateX(-Math.PI / 2), x, 0.9095, z);
    }
    if (f.oven) {
      b.box(m.dark, -w / 2 + 0.02, 0.16, d / 2, w / 2 - 0.02, 0.8, d / 2 + 0.012);
      b.box(m.chrome, -w / 2 + 0.07, 0.65, d / 2 + 0.012, w / 2 - 0.07, 0.67, d / 2 + 0.04);
      b.box(color('#454d53', { rough: 0.2 }), -w / 2 + 0.08, 0.26, d / 2 + 0.012, w / 2 - 0.08, 0.6, d / 2 + 0.015);
    }
    if (f.hood) {
      b.box(m.chrome, -w / 2, 1.6, -d / 2, w / 2, 1.67, d / 2 - 0.1);
      b.box(m.chrome, -0.14, 1.67, -d / 2, 0.14, 2.44, -d / 2 + 0.26);
    }
  },
  table(b, m, w, d) {
    b.box(m.wood, -w / 2, 0.71, -d / 2, w / 2, 0.75, d / 2);
    b.box(m.wood, -w / 2 + 0.05, 0.63, -d / 2 + 0.05, w / 2 - 0.05, 0.71, d / 2 - 0.05);
    legs(b, m.wood, w, d, 0.71, 0.06, 0.02);
  },
  chair(b, m, w, d) {
    legs(b, m.wood, w, d, 0.43, 0.04);
    b.box(m.wood, -w / 2, 0.43, -d / 2, w / 2, 0.465, d / 2);
    for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) b.block(m.wood, x, 0.465, -d / 2 + 0.02, 0.04, 0.4, 0.04);
    for (const y of [0.6, 0.76]) b.box(m.wood, -w / 2 + 0.04, y, -d / 2 + 0.01, w / 2 - 0.04, y + 0.08, -d / 2 + 0.03);
  },
  sofa(b, m, w, d, f) {
    // У углового дивана d — вылет оттоманки, сам диван глубиной 0.95 м
    const depth = f.corner ? 0.95 : d;
    const z1 = -d / 2 + depth;
    const arm = 0.16;
    for (const [x, z] of [[-1, -d / 2 + 0.06], [1, -d / 2 + 0.06], [-1, z1 - 0.06], [1, d / 2 - 0.06]]) b.block(m.dark, x * (w / 2 - 0.06), 0, z, 0.05, 0.1, 0.05);
    b.box(m.fabric, -w / 2, 0.1, -d / 2, w / 2, 0.28, z1);
    cushion(b, m.fabric, -w / 2, 0.28, -d / 2, w / 2, 0.8, -d / 2 + 0.2);
    cushion(b, m.fabric, -w / 2, 0.28, -d / 2 + 0.2, -w / 2 + arm, 0.6, z1);
    cushion(b, m.fabric, w / 2 - arm, 0.28, -d / 2 + 0.2, w / 2, 0.6, z1);
    const sw = (w - 2 * arm) / f.seats;
    for (let i = 0; i < f.seats; i++) {
      const x = -w / 2 + arm + i * sw;
      cushion(b, m.fabricLight, x + 0.005, 0.28, -d / 2 + 0.2, x + sw - 0.005, 0.45, z1 - 0.01);
      cushion(b, m.fabricLight, x + 0.02, 0.45, -d / 2 + 0.2, x + sw - 0.02, 0.76, -d / 2 + 0.36);
    }
    if (f.corner) {
      b.box(m.fabric, w / 2 - arm - sw, 0.1, z1, w / 2, 0.28, d / 2);
      cushion(b, m.fabricLight, w / 2 - arm - sw + 0.005, 0.28, z1 - 0.01, w / 2, 0.45, d / 2);
    }
    cushion(b, m.accent, -w / 2 + arm + 0.05, 0.45, -d / 2 + 0.36, -w / 2 + arm + 0.43, 0.78, -d / 2 + 0.48);
  },
  coffee(b, m, w, d) {
    b.box(m.wood, -w / 2, 0.36, -d / 2, w / 2, 0.4, d / 2);
    b.box(m.wood, -w / 2 + 0.04, 0.14, -d / 2 + 0.04, w / 2 - 0.04, 0.16, d / 2 - 0.04);
    legs(b, m.dark, w, d, 0.36, 0.035, 0.02);
  },
  tv(b, m, w, d) {
    b.box(m.wood, -w / 2, 0.08, -d / 2, w / 2, 0.42, d / 2 - 0.01);
    legs(b, m.dark, w, d, 0.08, 0.05, 0.04);
    for (const x of [-w / 6, w / 6]) b.box(m.woodDark, x - 0.003, 0.09, d / 2 - 0.01, x + 0.003, 0.41, d / 2 - 0.007);
    b.box(m.dark, -0.16, 0.42, -0.07, 0.16, 0.435, 0.07);
    b.box(m.dark, -0.03, 0.43, -0.02, 0.03, 0.5, 0.01);
    b.box(m.dark, -0.5, 0.48, -0.02, 0.5, 1.05, 0.02);
    b.box(color('#10161b', { rough: 0.12 }), -0.485, 0.495, 0.02, 0.485, 1.035, 0.023);
  },
  bookcase(b, m, w, d) {
    const h = 1.9;
    b.box(m.wood, -w / 2, 0, -d / 2, w / 2, h, -d / 2 + 0.015);
    for (const x of [-w / 2, w / 2 - 0.025]) b.box(m.wood, x, 0, -d / 2, x + 0.025, h, d / 2);
    const books = ['#7f9486', '#c9a24a', '#8c4a3c', '#4b6478', '#d6d0c4', '#5b5f63'];
    for (let i = 0; i < 6; i++) {
      const y = 0.05 + i * 0.36;
      b.box(m.wood, -w / 2 + 0.025, y, -d / 2, w / 2 - 0.025, y + 0.025, d / 2);
      if (i === 5) break;
      let x = -w / 2 + 0.05 + (i % 2) * 0.2;
      for (let k = 0; k < 9; k++) {
        const t = 0.025 + ((k * 7 + i * 3) % 5) * 0.006;
        b.box(color(books[(k + i * 2) % books.length]), x, y + 0.025, -d / 2 + 0.03, x + t, y + 0.2 + ((k * 5 + i) % 4) * 0.025, d / 2 - 0.05);
        x += t + 0.003;
      }
    }
  },
  armchair(b, m, w, d) {
    legs(b, m.woodDark, w, d, 0.14, 0.045, 0.04);
    b.box(m.blanket, -w / 2, 0.14, -d / 2, w / 2, 0.28, d / 2);
    cushion(b, m.blanket, -w / 2, 0.28, -d / 2, w / 2, 0.84, -d / 2 + 0.18);
    for (const x of [-w / 2, w / 2 - 0.13]) cushion(b, m.blanket, x, 0.28, -d / 2 + 0.18, x + 0.13, 0.58, d / 2);
    cushion(b, m.blanket, -w / 2 + 0.135, 0.28, -d / 2 + 0.18, w / 2 - 0.135, 0.44, d / 2 - 0.01);
  },
  plant(b, m, w) {
    b.cylinder(color('#d7d2c8'), 0, 0, 0, w * 0.3, 0.3, w * 0.4);
    b.cylinder(color('#4a3a2c'), 0, 0.27, 0, w * 0.36, 0.035);
    const leaf = color('#4f7a4f', { rough: 0.9 });
    const leaf2 = color('#618c58', { rough: 0.9 });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const tilt = 0.25 + (i % 4) * 0.16;
      const len = 0.75 - (i % 4) * 0.1;
      const g = new THREE.SphereGeometry(1, 8, 6).scale(0.05, len / 2, 0.012).translate(0, len / 2, 0).rotateX(tilt * 0.55).rotateY(a);
      b.geometry(i % 2 ? leaf : leaf2, g, 0, 0.28, 0);
    }
  },
  bed(b, m, w, d, f) {
    b.box(m.wood, -w / 2, 0, -d / 2, w / 2, 1, -d / 2 + 0.05);
    b.box(m.wood, -w / 2, 0.08, -d / 2 + 0.05, w / 2, 0.3, d / 2);
    cushion(b, m.linen, -w / 2 + 0.03, 0.3, -d / 2 + 0.06, w / 2 - 0.03, 0.5, d / 2 - 0.02);
    cushion(b, m.blanket, -w / 2 + 0.01, 0.34, -d / 2 + 0.62, w / 2 - 0.01, 0.55, d / 2 - 0.005);
    b.box(m.linen, -w / 2 + 0.008, 0.36, -d / 2 + 0.54, w / 2 - 0.008, 0.553, -d / 2 + 0.7);
    const n = f.double ? 2 : 1;
    const pw = (w - 0.12) / n;
    for (let i = 0; i < n; i++) cushion(b, m.ceramic, -w / 2 + 0.06 + i * pw + 0.03, 0.5, -d / 2 + 0.08, -w / 2 + 0.06 + (i + 1) * pw - 0.03, 0.64, -d / 2 + 0.5, 0.06);
  },
  bedside(b, m, w, d) {
    b.box(m.wood, -w / 2, 0.12, -d / 2, w / 2, 0.5, d / 2);
    legs(b, m.dark, w, d, 0.12, 0.03, 0.02);
    b.box(m.woodDark, -w / 2 + 0.02, 0.305, d / 2, w / 2 - 0.02, 0.315, d / 2 + 0.003);
    b.cylinder(m.dark, 0, 0.5, 0, 0.05, 0.015);
    b.cylinder(m.dark, 0, 0.5, 0, 0.008, 0.2);
    b.cylinder(color('#f6e7c8', { emissive: 0.35 }), 0, 0.67, 0, 0.09, 0.14, 0.065);
  },
  wardrobe(b, m, w, d) {
    b.box(m.white, -w / 2, 0, -d / 2, w / 2, 2.1, d / 2 - 0.02);
    const n = 2;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i * w) / n;
      b.box(m.white, x + 0.004, 0.06, d / 2 - 0.02, x + w / n - 0.004, 2.09, d / 2);
      const hx = i ? x + 0.05 : x + w / n - 0.05;
      b.box(m.dark, hx - 0.008, 0.95, d / 2, hx + 0.008, 1.25, d / 2 + 0.02);
    }
  },
  desk(b, m, w, d) {
    b.box(m.wood, -w / 2, 0.71, -d / 2, w / 2, 0.74, d / 2);
    legs(b, m.dark, w, d, 0.71, 0.04, 0.01);
    b.box(m.dark, -0.17, 0.74, -0.08, 0.17, 0.752, 0.14);
    b.box(m.dark, -0.17, 0.752, -0.1, 0.17, 0.96, -0.09);
  },
};
