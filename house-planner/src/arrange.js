// Ручная расстановка: перемещение и поворот мебели, дверей и окон. Чистые функции: берут планировку, отдают новую state.arrange или null.
//
// arrange = { house, openings: { id: [стена, середина, петли] }, items: { id: [x, z, лицо, ширина, глубина] | null } }
// x, z — середина спинки. Хранятся места всех предметов сразу, поэтому перестановка одного не сдвигает остальные.
import { allDoorZones, backOf, centerOf, overlaps, rect, settle, settleOpening, turnBody } from './geometry.js';
import { wallsFor } from './layout.js';

const mm = (v) => Math.round(v * 1000) / 1000;
const FACES = ['S', 'N', 'E', 'W'];

/** Запоминает, где сейчас стоит всё в доме. */
export function capture(layout) {
  const openings = {};
  for (const w of layout.walls) for (const o of w.openings) openings[o.id] = [w.id, mm((o.lo + o.hi) / 2), ...(o.kind === 'door' ? [o.hinge] : [])];
  const items = Object.fromEntries(layout.items.map((id) => [id, null]));
  for (const f of layout.furniture) items[f.id] = place(f);
  return { house: layout.houseKey, openings, items };
}

const place = (f) => [...backOf(f).map(mm), f.face, f.w, f.d];

/** Проверяет расстановку из ссылки или хранилища. undefined — если это не она. */
export function cleanArrange(v) {
  const isMap = (m) => !!m && typeof m === 'object' && !Array.isArray(m);
  if (!isMap(v) || typeof v.house !== 'string' || !isMap(v.openings) || !isMap(v.items)) return undefined;
  const pick = (map, ok) => Object.fromEntries(Object.entries(map).slice(0, 80).filter(([, p]) => ok(p)));
  return {
    house: v.house,
    openings: pick(v.openings, (p) => Array.isArray(p) && typeof p[0] === 'string' && Number.isFinite(p[1]) && (p.length === 2 || ['lo', 'hi'].includes(p[2]))),
    items: pick(v.items, (p) => p === null || (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && FACES.includes(p[2]))),
  };
}

export function findOpening(layout, id) {
  for (const wall of layout.walls) {
    const opening = wall.openings.find((o) => o.id === id);
    if (opening) return { wall, opening };
  }
  return null;
}

/** Стулья едут вместе со столом, тумбочки — с кроватью, если стоят вплотную. */
function companions(layout, item) {
  const near = rect(item.x0 - 0.06, item.z0 - 0.06, item.x1 + 0.06, item.z1 + 0.06);
  return layout.furniture.filter((f) => f.of === item.id && overlaps(f, near));
}

function grab(layout, id) {
  const item = layout.furniture.find((f) => f.id === id);
  if (!item) return null;
  const group = [item, ...companions(layout, item)];
  const c = centerOf(item);
  const body = {
    type: item.type,
    face: item.face,
    parts: group.map((f) => ({ ...rect(f.x0 - c.x, f.z0 - c.z, f.x1 - c.x, f.z1 - c.z), face: f.face, h: f.h })),
  };
  const ctx = { rooms: layout.rooms, walls: layout.walls, solids: layout.furniture.filter((f) => !group.includes(f)), zones: allDoorZones(layout.walls) };
  return { group, body, ctx, c };
}

function putItems(layout, group, rects) {
  const next = capture(layout);
  group.forEach((f, i) => { next.items[f.id] = place({ ...f, ...rects[i] }); });
  return next;
}

export function positionOf(layout, id) {
  const item = layout.furniture.find((f) => f.id === id);
  if (item) return centerOf(item);
  const found = findOpening(layout, id);
  if (!found) return null;
  const mid = (found.opening.lo + found.opening.hi) / 2;
  const c = centerOf(found.wall);
  return found.wall.axis === 'x' ? { x: mid, z: c.z } : { x: c.x, z: mid };
}

/** Двигает предмет или проём как можно ближе к точке p, ничего не задевая. */
export function moveTo(layout, id, p, { snap = 0 } = {}) {
  const found = findOpening(layout, id);
  if (found) {
    const { wall, opening } = found;
    const ctx = { rooms: layout.rooms, walls: layout.walls, solids: layout.furniture, zones: [] };
    const s = settleOpening(ctx, opening, wall, wallsFor(layout.walls, opening, wall), p, { snap });
    if (!s) return null;
    const next = capture(layout);
    next.openings[id] = [s.wall.id, mm(s.lo + (opening.hi - opening.lo) / 2), ...next.openings[id].slice(2)];
    return next;
  }
  const g = grab(layout, id);
  const s = g && settle(g.ctx, g.body, p, { snap });
  return s && putItems(layout, g.group, s.rects);
}

/** Поворачивает предмет на 90° по часовой стрелке (если тесно — на 180° или 270°), у двери меняет сторону петель. */
export function turn(layout, id) {
  const found = findOpening(layout, id);
  if (found) {
    if (found.opening.kind !== 'door') return null;
    const next = capture(layout);
    next.openings[id][2] = found.opening.hinge === 'lo' ? 'hi' : 'lo';
    return next;
  }
  const g = grab(layout, id);
  if (!g) return null;
  for (let n = 1; n < 4; n++) {
    const body = turnBody(g.body, n);
    const s = settle(g.ctx, body, g.c, { fixed: true, max: 1.5 });
    if (s) return putItems(layout, g.group, s.rects);
  }
  return null;
}

/** Сдвиг с клавиатуры: шаг 10 см, а если впереди помеха — на ближайшее место за ней. */
export function nudge(layout, id, dx, dz) {
  const from = positionOf(layout, id);
  for (let k = 1; from && k <= 130; k++) {
    const next = moveTo(layout, id, { x: from.x + dx * k * 0.1, z: from.z + dz * k * 0.1 });
    if (!next) return null;
    const to = placeOf(layout, next, id);
    if ((to.x - from.x) * dx + (to.z - from.z) * dz > 0.02) return next;
  }
  return null;
}

/** Центр предмета или проёма в расстановке arrange. */
function placeOf(layout, arrange, id) {
  const pin = arrange.items[id];
  if (pin) {
    const [x, z, face, , d] = pin;
    const k = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[face];
    return { x: x + (k[0] * d) / 2, z: z + (k[1] * d) / 2 };
  }
  const [wallId, mid] = arrange.openings[id];
  const w = layout.walls.find((q) => q.id === wallId);
  const c = centerOf(w);
  return w.axis === 'x' ? { x: mid, z: c.z } : { x: c.x, z: mid };
}
