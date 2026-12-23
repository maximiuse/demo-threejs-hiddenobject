// Дом в 3D по планировке: стены, проёмы, крыша, основание, терраса, дополнительное оборудование.
import * as THREE from '../../lib/three.min.js';
import { material, option } from '../config.js';
import { CEILING, EAVES, PART, WALL, railingRuns } from '../layout.js';
import { Batch } from './batch.js';
import { color, finish, glass } from './materials.js';
import { addFurniture } from './furniture.js';

export const GROUND = -0.42;
const BASE = -0.12; // низ обшивки
const WHITE = '#f2f1ee';

/**
 * Возвращает группы сцены. outside — видно только снаружи (крыша, потолок), walls — наружные стены
 * с нормалью и плоскостью: в режиме Inside скрываются те, что между камерой и комнатами.
 */
export function buildHouse(state, layout, catalog) {
  const mats = {
    facade: finish(material(catalog, state, 'cladding')),
    entrance: finish(material(catalog, state, 'entrance')),
    roof: finish(material(catalog, state, 'roofColor')),
    trim: color(material(catalog, state, 'roofColor').colors[0], { rough: 0.6 }),
    frame: color(material(catalog, state, 'frame').colors[0], { rough: 0.55 }),
    walls: finish(material(catalog, state, 'walls')),
    floor: finish(material(catalog, state, 'floor')),
    tiles: finish(material(catalog, state, 'tiles')),
    tileFloor: finish(option(catalog, 'tiles', state.tiles).floor),
    white: color(WHITE),
    cap: color('#d9dad8'),
    base: color('#50575c', { rough: 0.7 }),
    glass: glass(),
    steel: color('#b8bdc0', { rough: 0.35, metal: 0.3 }),
  };
  const root = new THREE.Group();
  const walls = layout.walls.filter((w) => w.outer).map((w) => {
    const group = outerWall(w, layout, state, mats);
    root.add(group);
    return { group, normal: w.normal, plane: w.normal[0] ? (w.normal[0] > 0 ? w.x1 : w.x0) : w.normal[1] > 0 ? w.z1 : w.z0 };
  });
  root.add(interior(layout, mats), base(layout, state, mats));

  const outside = new THREE.Group();
  outside.add(roofGroup(layout, state, mats), cornerTrims(layout, mats));
  if (state.extras.includes('lights')) outside.add(lights(layout));
  root.add(outside);

  if (layout.terrace) {
    const { deck, cover } = terrace(layout, state, catalog, mats);
    outside.add(deck, cover);
  }
  const f = new Batch();
  addFurniture(f, layout, state, catalog, mats);
  if (state.heating === 'heatpump') heatPump(f, layout, mats);
  if (state.heating === 'panels') panelHeaters(f, layout, mats);
  root.add(f.build());
  return { root, walls, outside };
}

// --- Стены ---

/** Грань стены с проёмами. axis — ось стены, at — её координата по другой оси, dir — куда смотрит (±1). */
function wallFace(batch, mat, axis, at, dir, top, bottom, holes) {
  const sign = axis === 'x' ? dir : -dir;
  const pt = (t, y) => new THREE.Vector2(t * sign, y);
  const lo = top[0][0];
  const hi = top[top.length - 1][0];
  const shape = new THREE.Shape([pt(lo, bottom), pt(hi, bottom), ...[...top].reverse().map(([t, y]) => pt(t, y))]);
  for (const o of holes) {
    const y0 = Math.max(o.sill, bottom + 0.012);
    const y1 = o.sill + o.h;
    shape.holes.push(new THREE.Path([pt(o.lo, y0), pt(o.lo, y1), pt(o.hi, y1), pt(o.hi, y0)]));
  }
  const g = new THREE.ShapeGeometry(shape);
  g.applyMatrix4(axis === 'x'
    ? new THREE.Matrix4().makeRotationY(dir > 0 ? 0 : Math.PI).setPosition(0, 0, at)
    : new THREE.Matrix4().makeRotationY(dir > 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(at, 0, 0));
  batch.geometry(mat, g);
}

/** Местная система проёма: x вдоль стены, y вверх, z наружу; начало — левый край на наружной плоскости. */
function onOpening(batch, w, o, fn) {
  const [nx, nz] = w.normal ?? (w.axis === 'x' ? [0, 1] : [1, 0]);
  const at = w.axis === 'x' ? (nz > 0 ? w.z1 : w.z0) : nx > 0 ? w.x1 : w.x0;
  const angle = w.axis === 'x' ? (nz > 0 ? 0 : Math.PI) : nx > 0 ? Math.PI / 2 : -Math.PI / 2;
  // При повороте местный x может идти навстречу оси стены — тогда начинаем с дальнего края
  const forward = w.axis === 'x' ? nz > 0 : nx < 0;
  const start = forward ? o.lo : o.hi;
  batch.at(w.axis === 'x' ? start : at, 0, w.axis === 'x' ? at : start, angle, (b) => fn(b, o.hi - o.lo, forward));
}

function wallTop(w, layout) {
  const { heightAt } = layout.roof;
  const [lo, hi] = w.axis === 'x' ? [w.x0, w.x1] : [w.z0, w.z1];
  const breaks = w.axis === 'z' ? [layout.W / 2, layout.W] : layout.wing && w.id === 'wingFront' ? [(lo + hi) / 2] : [];
  const at = w.normal[0] ? (w.normal[0] > 0 ? w.x1 : w.x0) : w.normal[1] > 0 ? w.z1 : w.z0;
  const ts = [lo, ...breaks.filter((t) => t > lo + 0.01 && t < hi - 0.01), hi];
  return ts.map((t) => [t, w.axis === 'x' ? heightAt(t, at) : heightAt(at, t)]);
}

function outerWall(w, layout, state, m) {
  const b = new Batch();
  const dir = w.normal[0] || w.normal[1];
  const at = w.normal[0] ? (dir > 0 ? w.x1 : w.x0) : dir > 0 ? w.z1 : w.z0;
  wallFace(b, w.normal[1] > 0 ? m.entrance : m.facade, w.axis, at, dir, wallTop(w, layout), BASE, w.openings);
  const y = CEILING - 0.004;
  b.quad(m.base, [w.x0, y, w.z1], [w.x1, y, w.z1], [w.x1, y, w.z0], [w.x0, y, w.z0]);
  for (const o of w.openings) {
    onOpening(b, w, o, (q, width, forward) => {
      reveals(q, m.white, width, o, -WALL, 0);
      if (o.kind === 'door') frontDoor(q, width, o, state.door, m, forward);
      else windowUnit(q, width, o, m);
    });
  }
  return b.build();
}

/** Откосы проёма от z0 до z1. */
function reveals(b, mat, w, o, z0, z1) {
  const y0 = Math.max(o.sill, 0.001);
  const y1 = o.sill + o.h;
  b.quad(mat, [0, y0, z1], [0, y0, z0], [0, y1, z0], [0, y1, z1]);
  b.quad(mat, [w, y0, z0], [w, y0, z1], [w, y1, z1], [w, y1, z0]);
  b.quad(mat, [0, y1, z1], [0, y1, z0], [w, y1, z0], [w, y1, z1]);
  b.quad(mat, [0, y0, z0], [0, y0, z1], [w, y0, z1], [w, y0, z0]);
}

/** Рама из четырёх брусков. */
function frameRing(b, mat, x0, y0, x1, y1, t, z0, z1) {
  b.box(mat, x0, y0, z0, x0 + t, y1, z1);
  b.box(mat, x1 - t, y0, z0, x1, y1, z1);
  b.box(mat, x0 + t, y0, z0, x1 - t, y0 + t, z1);
  b.box(mat, x0 + t, y1 - t, z0, x1 - t, y1, z1);
}

function windowUnit(b, w, o, m) {
  const y0 = o.sill;
  const y1 = o.sill + o.h;
  frameRing(b, m.frame, -0.05, y0 - (o.panorama ? 0.02 : 0.05), w + 0.05, y1 + 0.05, 0.06, -0.02, 0.022);
  frameRing(b, m.frame, 0, y0, w, y1, 0.05, -0.1, -0.02);
  const n = w > 1 ? 2 : 1;
  const sash = (w - 0.1) / n;
  for (let i = 0; i < n; i++) {
    const x = 0.05 + i * sash;
    frameRing(b, m.frame, x, y0 + 0.05, x + sash, y1 - 0.05, 0.055, -0.085, -0.03);
  }
  b.quad(m.glass, [0.08, y0 + 0.08, -0.055], [w - 0.08, y0 + 0.08, -0.055], [w - 0.08, y1 - 0.08, -0.055], [0.08, y1 - 0.08, -0.055]);
  if (!o.panorama) b.box(m.frame, -0.1, y0 - 0.085, 0, w + 0.1, y0 - 0.045, 0.1);
}

function frontDoor(b, w, o, kind, m, forward) {
  frameRing(b, m.frame, -0.05, -0.06, w + 0.05, o.h + 0.05, 0.06, -0.03, 0.02);
  const handle = (x) => {
    b.box(m.steel, x - 0.012, 0.95, 0.005, x + 0.012, 1.17, 0.05);
  };
  const hx = forward ? 0.14 : w - 0.14;
  if (kind === 'glass') {
    frameRing(b, m.frame, 0.01, 0.01, w - 0.01, o.h - 0.01, 0.1, -0.06, 0);
    b.box(m.glass, 0.1, 0.1, -0.035, w - 0.1, o.h - 0.1, -0.025);
    handle(forward ? 0.06 : w - 0.06);
    return;
  }
  b.box(m.frame, 0.01, 0.01, -0.06, w - 0.01, o.h - 0.01, 0);
  const groove = color('#2b3135');
  for (const y of [0.45, 0.95, 1.45]) b.box(groove, 0.14, y, 0, w - 0.14, y + 0.008, 0.002);
  if (kind === 'slim') {
    const gx = forward ? w - 0.3 : 0.14;
    b.box(color('#9aa9b0', { rough: 0.2 }), gx, 0.35, -0.01, gx + 0.16, 1.75, 0.006);
  }
  handle(hx);
}

/** Проёмы стен, выходящие на сторону комнаты. */
function openingsOn(layout, axis, at, lo, hi) {
  return layout.walls
    .filter((w) => w.axis === axis && (axis === 'x' ? [w.z0, w.z1] : [w.x0, w.x1]).some((v) => Math.abs(v - at) < 1e-3))
    .flatMap((w) => w.openings)
    .filter((o) => o.lo >= lo - 1e-3 && o.hi <= hi + 1e-3);
}

function interior(layout, m) {
  // Стены комнат не отбрасывают тень: иначе скрытая ближняя стена затемняла бы пол
  const b = new Batch({ cast: false });
  for (const r of layout.rooms) {
    const wet = r.kind === 'bath';
    const mat = wet ? m.tiles : m.walls;
    const face = (axis, at, dir, lo, hi) => wallFace(b, mat, axis, at, dir, [[lo, CEILING], [hi, CEILING]], -0.01, openingsOn(layout, axis, at, lo, hi));
    face('x', r.z0, 1, r.x0, r.x1);
    face('x', r.z1, -1, r.x0, r.x1);
    face('z', r.x0, 1, r.z0, r.z1);
    face('z', r.x1, -1, r.z0, r.z1);
    const uv = [[r.x0, -r.z1], [r.x1, -r.z1], [r.x1, -r.z0], [r.x0, -r.z0]];
    b.quad(wet ? m.tileFloor : m.floor, [r.x0, 0, r.z1], [r.x1, 0, r.z1], [r.x1, 0, r.z0], [r.x0, 0, r.z0], uv);
  }
  const y = CEILING - 0.004;
  for (const w of layout.walls.filter((q) => !q.outer)) {
    b.quad(m.cap, [w.x0, y, w.z1], [w.x1, y, w.z1], [w.x1, y, w.z0], [w.x0, y, w.z0]);
    for (const o of w.openings) {
      const t = w.axis === 'x' ? w.z1 - w.z0 : PART;
      onOpening(b, w, o, (q, width, forward) => {
        reveals(q, m.white, width, o, -t, 0);
        for (const [z0, z1] of [[0, 0.012], [-t - 0.012, -t]]) {
          q.box(m.white, -0.05, 0, z0, 0, o.h + 0.05, z1);
          q.box(m.white, width, 0, z0, width + 0.05, o.h + 0.05, z1);
          q.box(m.white, 0, o.h, z0, width, o.h + 0.05, z1);
        }
        // Приоткрытое полотно
        const atLo = (o.hinge === 'lo') === forward;
        const x = atLo ? 0.02 : width - 0.02;
        q.at(x, 0, 0, atLo ? -1.35 : Math.PI + 1.35, (d) => {
          const s = atLo ? 1 : -1;
          d.box(m.white, 0, 0.01, -0.02, width - 0.05, o.h - 0.02, 0.02);
          for (const z of [-0.05, 0.02]) d.box(m.steel, width - 0.18, 1, z, width - 0.08, 1.02, z + 0.03 * Math.abs(s));
        });
      });
    }
  }
  return b.build();
}

function cornerTrims(layout, m) {
  const b = new Batch();
  const n = layout.outline.length;
  layout.outline.forEach(([x, z], i) => {
    const [px, pz] = layout.outline[(i + n - 1) % n];
    const [qx, qz] = layout.outline[(i + 1) % n];
    if ((x - px) * (qz - z) - (z - pz) * (qx - x) <= 0) return; // внутренний угол
    const sx = Math.sign(px + qx - 2 * x);
    const sz = Math.sign(pz + qz - 2 * z);
    const t = 0.07;
    const [x0, x1] = [x - sx * 0.012, x + sx * t].sort((a, c) => a - c);
    const [z0, z1] = [z - sz * 0.012, z + sz * t].sort((a, c) => a - c);
    b.box(m.trim, x0, BASE, z0, x1, layout.roof.heightAt(x, z) - 0.01, z1);
  });
  return b.build();
}

// --- Крыша ---

/** Наклонная плита: углы верха против часовой стрелки, a→b вдоль карниза. */
function slab(b, top, edge, corners, t) {
  const low = corners.map(([x, y, z]) => [x, y - t, z]);
  b.quad(top, ...corners);
  b.quad(edge, low[3], low[2], low[1], low[0]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    b.quad(edge, low[i], low[j], corners[j], corners[i]);
  }
}

function roofGroup(layout, state, m) {
  const b = new Batch();
  const { L, W, wing, wingX, depth, roof } = layout;
  const ov = roof.overhang;
  const T = 0.12;
  const h = (z) => EAVES + T + (W / 2 - Math.abs(z - W / 2)) * roof.slope;
  if (roof.type === 'gable') {
    const [x0, x1, mid] = [-ov, L + ov, W / 2];
    slab(b, m.roof, m.trim, [[x0, h(W + ov), W + ov], [x1, h(W + ov), W + ov], [x1, h(mid), mid], [x0, h(mid), mid]], T);
    slab(b, m.roof, m.trim, [[x1, h(-ov), -ov], [x0, h(-ov), -ov], [x0, h(mid), mid], [x1, h(mid), mid]], T);
    b.block(m.trim, L / 2, h(mid) - 0.03, mid, L + 2 * ov, 0.055, 0.2);
    if (wing) {
      const c = wingX + wing.width / 2;
      const g = (x) => EAVES + T + (wing.width / 2 - Math.abs(x - c)) * roof.slope;
      const [a, e] = [wingX - ov, L + ov];
      const z1 = depth + ov;
      // Скаты крыла обрезаны по ендове — линии, где они встречаются со скатом основной крыши
      const ridge = W - wing.width / 2;
      const eave = W + ov;
      slab(b, m.roof, m.trim, [[a, g(a), eave], [a, g(a), z1], [c, g(c), z1], [c, g(c), ridge]], T);
      slab(b, m.roof, m.trim, [[e, g(e), z1], [e, g(e), eave], [c, g(c), ridge], [c, g(c), z1]], T);
      b.box(m.trim, c - 0.1, g(c) - 0.03, ridge, c + 0.1, g(c) + 0.025, z1);
    }
  } else if (roof.type === 'mono') {
    const y = (z) => EAVES + T + z * roof.slope;
    slab(b, m.roof, m.trim, [[-ov, y(W + ov), W + ov], [L + ov, y(W + ov), W + ov], [L + ov, y(-ov), -ov], [-ov, y(-ov), -ov]], T);
  } else flatRoof(b, layout, m);

  // Потолок закрывает дом изнутри, если смотреть через окна
  const ceil = layout.rooms;
  for (const r of ceil) b.quad(m.white, [r.x0, CEILING, r.z0], [r.x1, CEILING, r.z0], [r.x1, CEILING, r.z1], [r.x0, CEILING, r.z1]);
  if (state.extras.includes('solar')) solar(b, layout);
  if (state.extras.includes('gutters')) gutters(b, layout, m);
  return b.build();
}

function offsetOutline(layout, d) {
  const { L, W, wing, wingX, depth } = layout;
  return wing
    ? [[-d, -d], [L + d, -d], [L + d, depth + d], [wingX - d, depth + d], [wingX - d, W + d], [-d, W + d]]
    : [[-d, -d], [L + d, -d], [L + d, W + d], [-d, W + d]];
}

function flatRoof(b, layout, m) {
  const y0 = EAVES + 0.08;
  const y1 = y0 + 0.24;
  const plate = (mat, pts, y, up) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, up ? -z : z))));
    b.geometry(mat, g.rotateX(up ? -Math.PI / 2 : Math.PI / 2), 0, y, 0);
  };
  const outer = offsetOutline(layout, layout.roof.overhang);
  outer.forEach(([x, z], i) => {
    const [u, v] = outer[(i + 1) % outer.length];
    b.quad(m.roof, [u, y0, v], [x, y0, z], [x, y1, z], [u, y1, v]);
  });
  plate(m.trim, outer, y0, false);
  plate(m.trim, outer, y1, true);
  plate(color('#a4a6a6', { rough: 0.95 }), offsetOutline(layout, layout.roof.overhang - 0.07), y1 + 0.006, true);
}

function solar(b, layout) {
  const { W, roof, wing } = layout;
  const cell = color('#16233b', { rough: 0.25, metal: 0.2 });
  const rim = color('#c3c8cb', { rough: 0.4, metal: 0.3 });
  const line = color('#33456a', { rough: 0.3 });
  const [pw, ph] = [1.72, 1.1];
  const end = wing ? layout.wingX - 0.2 : layout.L - 0.35;
  const n = Math.max(2, Math.min(6, Math.floor((end - 0.35) / (pw + 0.05))));
  const total = n * (pw + 0.05);
  const x0 = 0.35 + (end - 0.35 - total) / 2;
  const angle = roof.type === 'flat' ? 0.26 : Math.atan(roof.slope);
  // Центр панелей: на скате у входа, на плоской и односкатной — посередине
  const z = roof.type === 'gable' ? W * 0.77 : W / 2;
  const y = roof.type === 'flat' ? EAVES + 0.52 : roof.heightAt(1, z) + 0.2;
  const tilt = roof.type === 'mono' ? -angle : angle;
  for (let i = 0; i < n; i++) {
    const saved = b.matrix.clone();
    b.matrix.multiply(new THREE.Matrix4().makeRotationX(tilt).setPosition(x0 + i * (pw + 0.05) + pw / 2, y, z));
    b.block(rim, 0, -0.02, 0, pw, 0.035, ph);
    b.block(cell, 0, 0.012, 0, pw - 0.05, 0.008, ph - 0.05);
    for (let k = 1; k < 6; k++) b.block(line, -pw / 2 + (k * pw) / 6, 0.02, 0, 0.008, 0.001, ph - 0.06);
    for (let k = 1; k < 4; k++) b.block(line, 0, 0.02, -ph / 2 + (k * ph) / 4, pw - 0.06, 0.001, 0.008);
    b.matrix.copy(saved);
    if (roof.type === 'flat') {
      const cx = x0 + i * (pw + 0.05) + pw / 2;
      for (const dx of [-0.6, 0.6]) b.box(rim, cx + dx - 0.02, EAVES + 0.32, z - 0.45, cx + dx + 0.02, EAVES + 0.62, z - 0.41);
    }
  }
}

function gutters(b, layout, m) {
  const { L, W, roof } = layout;
  const ov = roof.overhang;
  const front = layout.wing ? layout.wingX - ov : L + ov;
  const runs = roof.type === 'mono' ? [[-ov, L + ov, -ov - 0.06, 0]]
    : roof.type === 'flat' ? []
      : [[-ov, L + ov, -ov - 0.06, 0], [-ov, front, W + ov + 0.06, W]];
  const y = EAVES + 0.02 - ov * roof.slope;
  for (const [x0, x1, z, wallZ] of runs) {
    b.box(m.trim, x0, y, z - 0.055, x1, y + 0.09, z + 0.055);
    downpipe(b, m, 0.12, z, wallZ, y);
  }
  if (roof.type === 'flat') downpipe(b, m, 0.12, W + ov - 0.05, W, EAVES + 0.08);
}

function downpipe(b, m, x, z, wallZ, y) {
  const side = Math.sign(z - wallZ);
  const pz = wallZ + side * 0.05;
  b.box(m.trim, x - 0.035, y - 0.02, Math.min(z, pz) - 0.035, x + 0.035, y + 0.05, Math.max(z, pz) + 0.035);
  b.cylinder(m.trim, x, GROUND + 0.05, pz, 0.035, y - GROUND - 0.05);
}

// --- Основание, терраса, оборудование ---

function base(layout, state, m) {
  const b = new Batch();
  const { L, W, wing, wingX, depth } = layout;
  const parts = [[0, 0, L, W], ...(wing ? [[wingX, W, L, depth]] : [])];
  for (const [x0, z0, x1, z1] of parts) {
    b.box(m.base, x0 - 0.015, -0.26, z0 - (z0 ? 0 : 0.015), x1 + 0.015, -0.005, z1 + 0.015);
    if (state.foundation === 'slab') {
      b.box(color('#b9b9b4', { rough: 0.95 }), x0 - 0.12, GROUND, z0 - (z0 ? 0 : 0.12), x1 + 0.12, -0.26, z1 + 0.12);
      continue;
    }
    const nx = Math.max(2, Math.round((x1 - x0) / 2.1) + 1);
    const nz = Math.max(2, Math.round((z1 - z0) / 2.4) + 1);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + 0.3 + ((x1 - x0 - 0.6) * i) / (nx - 1);
      const z = z0 + 0.2 + ((z1 - z0 - 0.4) * j) / (nz - 1);
      if (state.foundation === 'screws') {
        b.cylinder(m.steel, x, GROUND, z, 0.04, 0.16);
        b.block(m.steel, x, GROUND + 0.13, z, 0.2, 0.03, 0.2);
      } else b.block(color('#c9cac7', { rough: 0.95 }), x, GROUND, z, 0.4, 0.16, 0.3);
    }
  }
  if (!layout.terrace) steps(b, color('#c9cac7', { rough: 0.95 }), layout.door.mid, W, 1.2);
  return b.build();
}

/** Две ступени от уровня пола к земле. */
function steps(b, mat, x, z, w) {
  const rise = -GROUND / 3;
  b.box(mat, x - w / 2, GROUND, z + 0.015, x + w / 2, GROUND + rise * 2, z + 0.32);
  b.box(mat, x - w / 2, GROUND, z + 0.32, x + w / 2, GROUND + rise, z + 0.62);
}

function terrace(layout, state, catalog, m) {
  const t = layout.terrace;
  const deckMat = finish(material(catalog, state, 'decking'));
  const wood = color('#b98d58');
  const b = new Batch();
  const top = -0.03;
  b.box(deckMat, t.x0, top - 0.04, t.z0 + 0.016, t.x1, top, t.z1);
  b.box(color('#6b5139'), t.x0 + 0.03, top - 0.2, t.z0 + 0.03, t.x1 - 0.03, top - 0.04, t.z1 - 0.03);
  const nx = Math.max(2, Math.round((t.x1 - t.x0) / 2) + 1);
  for (let i = 0; i < nx; i++) for (const z of [t.z0 + 0.4, t.z1 - 0.2]) {
    b.block(color('#c9cac7', { rough: 0.95 }), t.x0 + 0.2 + ((t.x1 - t.x0 - 0.4) * i) / (nx - 1), GROUND, z, 0.24, 0.2, 0.24);
  }
  steps(b, deckMat, layout.door.mid, t.z1, 1.3);

  if (state.railing !== 'none') {
    for (const [x0, z0, x1, z1] of railingRuns(t, layout)) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      b.at(x0, top, z0, Math.atan2(-(z1 - z0), x1 - x0), (r) => {
        const n = Math.max(1, Math.round(len / 1.4));
        for (let i = 0; i <= n; i++) r.block(state.railing === 'wood' ? wood : m.frame, (len * i) / n, 0, 0, 0.07, 1, 0.07);
        r.box(state.railing === 'wood' ? wood : m.frame, -0.035, 0.98, -0.045, len + 0.035, 1.02, 0.045);
        if (state.railing === 'wood') {
          const k = Math.round(len / 0.13);
          for (let i = 1; i < k; i++) r.block(wood, (len * i) / k, 0.08, 0, 0.028, 0.9, 0.028);
          r.box(wood, 0, 0.08, -0.02, len, 0.12, 0.02);
        } else {
          for (let i = 0; i < n; i++) r.box(glass('#bcd6dd', 0.35), (len * i) / n + 0.06, 0.08, -0.006, (len * (i + 1)) / n - 0.06, 0.94, 0.006);
        }
      });
    }
  }

  const c = new Batch();
  if (state.canopy !== 'none') {
    const back = 2.34;
    const front = state.canopy === 'roof' ? 2.14 : 2.34;
    const mat = state.canopy === 'roof' ? m.frame : wood;
    const n = Math.max(2, Math.ceil((t.x1 - t.x0) / 3.4) + 1);
    // Стойки не должны стоять на проходе к ступеням
    for (let i = 0; i < n; i++) {
      let x = t.x0 + 0.08 + ((t.x1 - t.x0 - 0.16) * i) / (n - 1);
      if (i && i < n - 1 && Math.abs(x - layout.door.mid) < 0.8) x = layout.door.mid + (x < layout.door.mid ? -0.8 : 0.8);
      c.block(mat, x, top, t.z1 - 0.1, 0.1, front - top, 0.1);
    }
    c.box(mat, t.x0, front, t.z1 - 0.16, t.x1, front + 0.14, t.z1 - 0.04);
    c.box(mat, t.x0, back, t.z0 + 0.03, t.x1, back + 0.14, t.z0 + 0.09);
    const count = Math.round((t.x1 - t.x0) / (state.canopy === 'roof' ? 0.9 : 0.55));
    const run = t.z1 + (state.canopy === 'roof' ? 0.1 : 0.2) - (t.z0 + 0.03);
    const drop = ((back - front) * run) / (t.z1 - 0.1 - t.z0 - 0.06);
    for (let i = 0; i <= count; i++) {
      const x = t.x0 + 0.03 + ((t.x1 - t.x0 - 0.06) * i) / count;
      const [za, zb, ya, yb] = [t.z0 + 0.03, t.z0 + 0.03 + run, back + 0.14, back + 0.14 - drop];
      beam(c, mat, x, 0.05, za, ya, zb, yb, state.canopy === 'roof' ? 0.05 : 0.12);
    }
    if (state.canopy === 'roof') {
      const y = back + 0.2;
      c.quad(glass('#cfe3e8', 0.38), [t.x0, y - drop, t.z0 + 0.03 + run], [t.x1, y - drop, t.z0 + 0.03 + run], [t.x1, y, t.z0 + 0.03], [t.x0, y, t.z0 + 0.03]);
    }
  }
  return { deck: b.build(), cover: c.build() };
}

/** Балка вдоль z с уклоном: (za, ya) → (zb, yb) — низ балки. */
function beam(b, mat, x, w, za, ya, zb, yb, h) {
  const [l, r] = [x - w / 2, x + w / 2];
  b.quad(mat, [l, yb + h, zb], [r, yb + h, zb], [r, ya + h, za], [l, ya + h, za]);
  b.quad(mat, [l, ya, za], [r, ya, za], [r, yb, zb], [l, yb, zb]);
  b.quad(mat, [r, yb, zb], [r, ya, za], [r, ya + h, za], [r, yb + h, zb]);
  b.quad(mat, [l, ya, za], [l, yb, zb], [l, yb + h, zb], [l, ya + h, za]);
  b.quad(mat, [l, yb, zb], [r, yb, zb], [r, yb + h, zb], [l, yb + h, zb]);
}

function lights(layout) {
  const b = new Batch({ cast: false });
  const body = color('#2b3034');
  const lamp = color('#ffe2a8', { emissive: 0.9 });
  const spots = [layout.door.lo - 0.185, layout.door.hi + 0.13];
  for (const x of spots) {
    b.block(body, x, 1.72, layout.W + 0.05, 0.09, 0.22, 0.09);
    b.block(lamp, x, 1.69, layout.W + 0.05, 0.07, 0.03, 0.07);
    b.block(lamp, x, 1.94, layout.W + 0.05, 0.07, 0.015, 0.07);
  }
  return b.build();
}

function heatPump(b, layout, m) {
  const body = color('#e9eaea', { rough: 0.5 });
  // Наружный блок — у левой стены, где нет низких окон, внутренний — под потолком гостиной, не над вытяжкой
  const low = layout.walls.find((w) => w.id === 'left').openings.filter((o) => o.sill < 0.4);
  const spot = (list, taken, half) => list.find((z) => !taken.some((o) => o.lo < z + half && o.hi > z - half)) ?? list[0];
  const outside = spot([0.28, 0.5, 0.72, 0.2, 0.8].map((k) => layout.W * k), low, 0.45);
  b.at(-0.28, 0, outside, -Math.PI / 2, (q) => {
    q.block(body, 0, GROUND + 0.1, 0, 0.8, 0.58, 0.3);
    q.geometry(color('#4b5156'), new THREE.CircleGeometry(0.22, 28), -0.12, GROUND + 0.39, 0.152);
    q.geometry(body, new THREE.CircleGeometry(0.05, 20), -0.12, GROUND + 0.39, 0.156);
    for (const x of [-0.3, 0.3]) q.block(m.base, x, GROUND, 0, 0.08, 0.1, 0.34);
  });
  const living = layout.rooms.find((r) => r.id === 'living');
  const hoods = layout.furniture.filter((f) => f.hood && f.x0 < living.x0 + 0.25).map((f) => ({ lo: f.z0, hi: f.z1 }));
  const z = spot([1.15, 1.9, 2.3, 0.4].map((k) => living.z0 + k), hoods, 0.4);
  b.box(body, living.x0 + 0.01, 2.11, z - 0.4, living.x0 + 0.21, 2.38, z + 0.4);
}

function panelHeaters(b, layout, m) {
  // Под окнами правой стены, а если их оттуда унесли — под остальными. Толщина 6 см
  const under = (w) => w.openings.filter((o) => o.kind === 'window' && o.sill > 0.65).map((o) => ({ w, mid: (o.lo + o.hi) / 2 }));
  const right = under(layout.walls.find((w) => w.id === 'right'));
  for (const { w, mid } of right.length ? right : layout.walls.filter((q) => q.outer).flatMap(under)) {
    const s = w.normal[0] + w.normal[1]; // комната — против нормали
    const at = w.axis === 'x' ? (s > 0 ? w.z0 : w.z1) : s > 0 ? w.x0 : w.x1;
    const [p, q] = [at - s * 0.06, at - s * 0.01].sort((a, c) => a - c);
    if (w.axis === 'x') b.box(m.white, mid - 0.4, 0.2, p, mid + 0.4, 0.6, q);
    else b.box(m.white, p, 0.2, mid - 0.4, q, 0.6, mid + 0.4);
  }
}
