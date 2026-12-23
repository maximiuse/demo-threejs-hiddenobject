// Геометрия столкновений: что с чем не должно пересекаться и куда ближе всего можно поставить предмет или проём.
// Общая для автоматической расстановки (layout.js) и ручной (arrange.js). Координаты — как в layout.js.

export const EPS = 1e-6;
export const rect = (x0, z0, x1, z1) => ({ x0, z0, x1, z1 });
/** t — допуск: насколько прямоугольники могут зайти друг в друга из-за округления сохранённых координат. */
export const overlaps = (a, b, t = EPS) => a.x0 < b.x1 - t && b.x0 < a.x1 - t && a.z0 < b.z1 - t && b.z0 < a.z1 - t;
export const inside = (a, b, t = EPS) => a.x0 >= b.x0 - t && a.z0 >= b.z0 - t && a.x1 <= b.x1 + t && a.z1 <= b.z1 + t;
export const areaOf = (r) => (r.x1 - r.x0) * (r.z1 - r.z0);
export const centerOf = (r) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
const shift = (r, x, z) => ({ ...r, x0: r.x0 + x, x1: r.x1 + x, z0: r.z0 + z, z1: r.z1 + z });

// Стороны света на плане: N — задняя стена, S — сторона входа. Поворот — по часовой стрелке.
const CLOCKWISE = ['S', 'W', 'N', 'E'];
export const turnFace = (face, n = 1) => CLOCKWISE[(CLOCKWISE.indexOf(face) + n + 4) % 4];
/** Стена, к которой предмет стоит спинкой, — напротив лица. Работает и в обратную сторону. */
export const opposite = (face) => turnFace(face, 2);

/** Прямоугольник предмета w × d у стены room.side, отступив pos от её начала (слева / сверху на плане). */
export function against(room, side, pos, w, d) {
  const along = side === 'N' || side === 'S' ? room.x0 + pos + w / 2 : room.z0 + pos + w / 2;
  if (side === 'N') return fromBack('S', along, room.z0, w, d);
  if (side === 'S') return fromBack('N', along, room.z1, w, d);
  if (side === 'W') return fromBack('E', room.x0, along, w, d);
  return fromBack('W', room.x1, along, w, d);
}

/** Прямоугольник по середине спинки (x, z). */
export function fromBack(face, x, z, w, d) {
  if (face === 'S') return { ...rect(x - w / 2, z, x + w / 2, z + d), face };
  if (face === 'N') return { ...rect(x - w / 2, z - d, x + w / 2, z), face };
  if (face === 'E') return { ...rect(x, z - w / 2, x + d, z + w / 2), face };
  return { ...rect(x - d, z - w / 2, x, z + w / 2), face };
}

export function backOf(r) {
  const c = centerOf(r);
  return { S: [c.x, r.z0], N: [c.x, r.z1], E: [r.x0, c.z], W: [r.x1, c.z] }[r.face];
}

export const sideLength = (room, side) => (side === 'N' || side === 'S' ? room.x1 - room.x0 : room.z1 - room.z0);

/** Полоса глубиной depth перед предметом. */
export function frontOf(r, depth) {
  if (r.face === 'S') return rect(r.x0, r.z1, r.x1, r.z1 + depth);
  if (r.face === 'N') return rect(r.x0, r.z0 - depth, r.x1, r.z0);
  if (r.face === 'E') return rect(r.x1, r.z0, r.x1 + depth, r.z1);
  return rect(r.x0 - depth, r.z0, r.x0, r.z1);
}

// --- Что где может стоять ---

const PLUMBING = { shower: ['bath'], bathtub: ['bath'], basin: ['bath'], toilet: ['bath'], towel: ['bath'], washer: ['bath', 'utility'], boiler: ['utility'] };
const KITCHEN = { fridge: ['living'], sink: ['living'], dishwasher: ['living'], cooker: ['living'] };
const ROOMS = { ...PLUMBING, ...KITCHEN };
/** Сантехника и кухня всегда стоят спинкой к стене и поворачиваются вместе с ней. */
export const isWallBound = (type) => type in ROOMS;
export const roomAllowed = (type, room) => (ROOMS[type] ?? ['living', 'bedroom', 'utility']).includes(room.kind);

const HEIGHT = { shower: 2, basin: 1.86, towel: 1.7, boiler: 2.25, fridge: 1.95, wardrobe: 2.1, bookcase: 1.9, tv: 1.05, plant: 1.1, chair: 0, bedside: 0.5 };
/** Высота предмета у стены: высокое не должно закрывать окно. */
export const heightOf = (type, extra) => (type === 'cooker' && extra?.hood ? 2.4 : HEIGHT[type] ?? 0.85);

// --- Стены и проёмы ---

const across = (w) => (w.axis === 'x' ? [w.z0, w.z1] : [w.x0, w.x1]);
const sideAt = (room, side) => ({ N: room.z0, S: room.z1, W: room.x0, E: room.x1 })[side];

/** Окна на стороне комнаты. */
export function windowsOn(walls, room, side) {
  const axis = side === 'N' || side === 'S' ? 'x' : 'z';
  const at = sideAt(room, side);
  const [lo, hi] = axis === 'x' ? [room.x0, room.x1] : [room.z0, room.z1];
  return walls.filter((w) => w.axis === axis && across(w).some((v) => Math.abs(v - at) < 1e-3))
    .flatMap((w) => w.openings.filter((o) => o.kind === 'window' && o.hi > lo && o.lo < hi));
}

/** Какими сторонами предмет может закрыть окно: обычный — только спинкой, высокий (шкаф, душ) — любой. */
const coverSides = (face, h) => (h > 1.5 ? CLOCKWISE : [opposite(face)]);

/** Полосы у окон, куда нельзя ставить предмет высотой h. */
const windowStrips = (walls, room, face, h) => coverSides(face, h).flatMap((side) => stripsAt(walls, room, side, h));
/** Не закрывает ли прямоугольник предмета r окно. */
export const clearOfWindows = (walls, room, r, h) => !windowStrips(walls, room, r.face, h).some((b) => overlaps(r, b));

function stripsAt(walls, room, side, h) {
  return windowsOn(walls, room, side).filter((o) => o.sill < h).map((o) => {
    if (side === 'N') return rect(o.lo, room.z0, o.hi, room.z0 + 0.15);
    if (side === 'S') return rect(o.lo, room.z1 - 0.15, o.hi, room.z1);
    if (side === 'W') return rect(room.x0, o.lo, room.x0 + 0.15, o.hi);
    return rect(room.x1 - 0.15, o.lo, room.x1, o.hi);
  });
}

/** Место, которое должно оставаться свободным у двери: подход и поворот полотна. */
export function doorZones(w, o) {
  if (o.kind !== 'door') return [];
  if (w.outer) return [rect(o.lo - 0.05, w.z0 - 0.9, o.hi + 0.05, w.z0)];
  const size = o.hi - o.lo;
  return w.axis === 'z'
    ? [rect(w.x1, o.lo, w.x1 + size, o.hi), rect(w.x0 - 0.6, o.lo, w.x0, o.hi)]
    : [rect(o.lo, w.z1, o.hi, w.z1 + size), rect(o.lo, w.z0 - 0.6, o.hi, w.z0)];
}

export const allDoorZones = (walls) => walls.flatMap((w) => w.openings.flatMap((o) => doorZones(w, o)));

// --- Поиск ближайшего свободного места ---
//
// ctx = { rooms, walls, solids, zones }: комнаты, стены с проёмами, другая мебель, зоны дверей.
// Предмет (body) = { type, face, parts }, где parts — прямоугольники с face и h относительно центра главной части parts[0];
// так стол двигается вместе со стульями.

export const single = (type, face, w, d, h) => ({ type, face, parts: [{ ...centered(face, w, d), h }] });

function centered(face, w, d) {
  const flat = face === 'S' || face === 'N';
  const [a, b] = flat ? [w / 2, d / 2] : [d / 2, w / 2];
  return { ...rect(-a, -b, a, b), face };
}

export function turnBody(body, n = 1) {
  let { parts } = body;
  for (let i = 0; i < (n + 4) % 4; i++) {
    parts = parts.map((p) => ({ ...p, ...rect(-p.z1, p.x0, -p.z0, p.x1), face: turnFace(p.face) }));
  }
  return { ...body, face: parts[0].face, parts };
}

const blockers = (ctx, room, part) => [...ctx.solids, ...ctx.zones, ...windowStrips(ctx.walls, room, part.face, part.h)];

/** Стоит ли прямоугольник предмета законно. t — допуск на округление. */
export function fits(ctx, type, r, h, t = EPS) {
  const room = ctx.rooms.find((q) => roomAllowed(type, q) && inside(r, q, t));
  return !!room && !blockers(ctx, room, { ...r, h }).some((b) => overlaps(r, b, t));
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function snapTo(v, edges, snap) {
  let best = v;
  let d = snap;
  for (const e of edges) if (Math.abs(e - v) < d) [best, d] = [e, Math.abs(e - v)];
  return best;
}

/** Ближайшая к p точка области xr × zr вне запретных прямоугольников. Она всегда лежит на пересечении их сторон или проекций p. */
function nearestPoint(p, xr, zr, bans, snap) {
  if (xr[0] > xr[1] + EPS || zr[0] > zr[1] + EPS) return null;
  const list = (v, [a, b], edges) => {
    const inRange = [a, b, ...edges.filter((e) => e > a && e < b)];
    return [...new Set([snap ? snapTo(clamp(v, a, b), inRange, snap) : clamp(v, a, b), clamp(v, a, b), ...inRange])];
  };
  const xs = list(p.x, xr, bans.flatMap((b) => [b.x0, b.x1]));
  const zs = list(p.z, zr, bans.flatMap((b) => [b.z0, b.z1]));
  const clear = (x, z) => !bans.some((b) => x > b.x0 + EPS && x < b.x1 - EPS && z > b.z0 + EPS && z < b.z1 - EPS);
  // Прилипание: если точка рядом со стеной или соседом свободна, берём её, хотя рядом есть и ближе
  if (snap && clear(xs[0], zs[0])) return { x: xs[0], z: zs[0], dist: Math.hypot(xs[0] - p.x, zs[0] - p.z) };
  let best = null;
  for (const x of xs) {
    const dx = (x - p.x) ** 2;
    if (best && dx >= best.d) continue;
    for (const z of zs) {
      const d = dx + (z - p.z) ** 2;
      if ((!best || d < best.d - 1e-12) && clear(x, z)) best = { x, z, d };
    }
  }
  return best && { x: best.x, z: best.z, dist: Math.sqrt(best.d) };
}

/**
 * Ставит предмет как можно ближе к точке p, ничего не задевая.
 * fixed — не поворачивать: сантехника и кухня иначе сами разворачиваются к ближайшей стене.
 * Возвращает { x, z, dist, body, rects } или null, если места нет (или оно дальше max).
 */
export function settle(ctx, body, p, { snap = 0, max = Infinity, fixed = false } = {}) {
  let best = null;
  const attempt = (room, b, lock, bias = 0) => {
    let xr = [-Infinity, Infinity];
    let zr = [-Infinity, Infinity];
    const bans = [];
    for (const m of b.parts) {
      xr = [Math.max(xr[0], room.x0 - m.x0), Math.min(xr[1], room.x1 - m.x1)];
      zr = [Math.max(zr[0], room.z0 - m.z0), Math.min(zr[1], room.z1 - m.z1)];
      for (const o of blockers(ctx, room, m)) bans.push(rect(o.x0 - m.x1, o.z0 - m.z1, o.x1 - m.x0, o.z1 - m.z0));
    }
    if (lock === 'N') zr = [zr[0], Math.min(zr[0], zr[1])];
    if (lock === 'S') zr = [Math.max(zr[0], zr[1]), zr[1]];
    if (lock === 'W') xr = [xr[0], Math.min(xr[0], xr[1])];
    if (lock === 'E') xr = [Math.max(xr[0], xr[1]), xr[1]];
    const q = nearestPoint(p, xr, zr, bans, snap);
    if (q && q.dist <= max && (!best || q.dist + bias < best.cost)) best = { ...q, cost: q.dist + bias, body: b };
  };
  for (const room of ctx.rooms) {
    if (!roomAllowed(body.type, room)) continue;
    if (!isWallBound(body.type)) attempt(room, body);
    else for (let n = 0; n < (fixed ? 1 : 4); n++) {
      const b = turnBody(body, n);
      attempt(room, b, opposite(b.face), n ? 0.12 : 0); // текущая стена чуть предпочтительнее, чтобы в углу предмет не дрожал
    }
  }
  return best && { x: best.x, z: best.z, dist: best.dist, body: best.body, rects: best.body.parts.map((r) => shift(r, best.x, best.z)) };
}

// --- Проёмы ---

const wallRange = (w) => (w.axis === 'x' ? [w.x0, w.x1] : [w.z0, w.z1]);

/**
 * Участки стены, где проём не выходит на угол или стык с перегородкой: с каждой стороны стены — ровно одна комната.
 * Дверь остаётся у своей комнаты o.room: вход — в гостиную, а не в санузел.
 */
function segments(ctx, w, o) {
  const m = !w.outer ? 0.05 : o.kind === 'door' ? 0.14 : 0.08;
  const [lo, hi] = wallRange(w);
  const faces = across(w).map((at) => ctx.rooms
    .map((r) => (w.axis === 'x' ? { id: r.id, at: [r.z0, r.z1], lo: r.x0, hi: r.x1 } : { id: r.id, at: [r.x0, r.x1], lo: r.z0, hi: r.z1 }))
    .filter((r) => r.at.some((v) => Math.abs(v - at) < 1e-3) && r.lo < hi - EPS && r.hi > lo + EPS)
    .map((r) => [r.lo + m, r.hi - m, [r.id]]))
    .filter((f) => f.length);
  const [a, b] = faces;
  const both = !b ? a ?? [] : a.flatMap((p) => b.map((q) => [Math.max(p[0], q[0]), Math.min(p[1], q[1]), [...p[2], ...q[2]]]));
  return both.filter((s) => !o.room || s[2].includes(o.room)).map(([p, q]) => [Math.max(p, lo + m), Math.min(q, hi - m)]).filter(([p, q]) => q > p);
}

/** Запретные промежутки для начала проёма o на стене w: соседние проёмы и мебель. */
function openingBans(ctx, w, o) {
  const size = o.hi - o.lo;
  const gap = w.outer ? 0.26 : 0.1; // у входа между дверью и окном висит светильник
  const bans = w.openings.filter((q) => q.id !== o.id).map((q) => [q.lo - gap - size, q.hi + gap]);
  const x = w.axis === 'x';
  const at = { ...o, lo: 0, hi: size };
  // Зоны дверей едут вместе с дверью: мебель запрещает промежуток её длины
  for (const z of doorZones(w, at)) {
    const [zl, zh, pl, ph] = x ? [z.x0, z.x1, z.z0, z.z1] : [z.z0, z.z1, z.x0, z.x1];
    for (const s of ctx.solids) {
      const [sl, sh, ql, qh] = x ? [s.x0, s.x1, s.z0, s.z1] : [s.z0, s.z1, s.x0, s.x1];
      if (ql < ph - EPS && qh > pl + EPS) bans.push([sl - zh, sh - zl]);
    }
  }
  if (o.kind === 'window') {
    for (const s of ctx.solids) {
      if (!s.face || (s.h ?? 0) <= o.sill) continue;
      const towards = x ? w.normal[1] : w.normal[0];
      const side = x ? (towards > 0 ? 'S' : 'N') : towards > 0 ? 'E' : 'W'; // эта стена — с такой стороны комнаты
      if (!coverSides(s.face, s.h).includes(side)) continue;
      const edge = { N: s.z0, S: s.z1, W: s.x0, E: s.x1 }[side];
      const innerAt = towards > 0 ? across(w)[0] : across(w)[1];
      if (Math.abs(edge - innerAt) < 0.15 - EPS) bans.push(x ? [s.x0 - size, s.x1] : [s.z0 - size, s.z1]);
    }
  }
  return bans;
}

export function openingFits(ctx, w, o, t = 2e-3) {
  const size = o.hi - o.lo;
  return segments(ctx, w, o).some(([a, b]) => o.lo >= a - t && o.lo + size <= b + t)
    && !openingBans(ctx, w, o).some(([a, b]) => o.lo > a + t && o.lo < b - t);
}

/** Ближайшее к p законное место проёма на стенах list. from — стена, где он сейчас. Возвращает { wall, lo, dist } или null. */
export function settleOpening(ctx, o, from, list, p, { snap = 0 } = {}) {
  const size = o.hi - o.lo;
  let best = null;
  for (const w of list) {
    const x = w.axis === 'x';
    const [along, off] = x ? [p.x, p.z] : [p.z, p.x];
    const mid = (across(w)[0] + across(w)[1]) / 2;
    const bans = openingBans(ctx, w, o);
    const bias = w === from ? 0 : 0.25;
    for (const [a, b] of segments(ctx, w, o)) {
      if (b - size < a - EPS) continue;
      const want = clamp(along - size / 2, a, b - size);
      const spots = [want, ...bans.flat().filter((v) => v > a - EPS && v < b - size + EPS)];
      if (snap) spots.unshift(snapTo(want, [a, b - size, (a + b - size) / 2, ...spots.slice(1)], snap));
      spots.forEach((lo, i) => {
        if (bans.some(([q, r]) => lo > q + EPS && lo < r - EPS)) return;
        const dist = Math.hypot(lo + size / 2 - along, off - mid);
        const cost = (snap && !i ? 0 : dist) + (snap && !i ? Math.abs(off - mid) : 0) + bias;
        if (!best || cost < best.cost) best = { wall: w, lo, dist, cost };
      });
    }
  }
  return best;
}
