// Планировка дома: чистая геометрия без отрисовки. Из неё строятся и 3D (view3d.js), и чертёж (plan2d.js), и объёмы для цены.
//
// Координаты в метрах: x — вправо вдоль дома, z — от задней стены (0) к стороне входа (W), y — вверх от чистого пола.
// Прямоугольники — { x0, z0, x1, z1 }. face — куда «смотрит» предмет: S (к входу), N, E (вправо), W.
import { option } from './config.js';
import {
  EPS, against, allDoorZones, areaOf, centerOf, clearOfWindows, fits, frontOf, fromBack, heightOf, inside, openingFits, opposite, overlaps, rect,
  roomAllowed, settle, settleOpening, sideLength, single, turnFace,
} from './geometry.js';

export const WALL = 0.14; // наружная стена
export const PART = 0.08; // перегородка
export const CEILING = 2.45; // высота внутри
export const EAVES = 2.62; // верх стены под крышей
const DOOR_IN = 0.8;
const DOOR_OUT = 0.95;
export { areaOf };

/** Ручная расстановка действует только для того размера и планировки, где её сделали. */
export const houseKey = (state) => `${state.size}/${state.layout}`;

export function buildLayout(state, catalog) {
  const size = option(catalog, 'size', state.size);
  const L = size.length;
  const W = size.width;
  const wing = size.wing;
  const depth = W + (wing?.depth ?? 0);
  const wingX = wing ? L - wing.width : L;
  const deep = W >= 4.8; // в глубоком доме за санузлом помещается хозяйственная комната

  const zIn0 = WALL;
  const zIn1 = W - WALL;
  const xBath = WALL + size.bath;
  const bathEnd = deep ? WALL + 2.8 : zIn1;
  const two = state.layout === 'two';
  const endBedroom = !wing && state.layout !== 'studio';
  const xLiving0 = xBath + PART;
  const xLiving1 = endBedroom ? L - WALL - size.bedroom - PART : L - WALL;

  // --- Комнаты ---
  const bath = { id: 'bath', kind: 'bath', ...rect(WALL, zIn0, xBath, bathEnd) };
  const living = { id: 'living', kind: 'living', ...rect(xLiving0, zIn0, xLiving1, zIn1) };
  const rooms = [bath];
  let utility = null;
  if (deep) rooms.push((utility = { id: 'utility', kind: 'utility', ...rect(WALL, bathEnd + PART, xBath, zIn1) }));
  rooms.push(living);
  const bedrooms = [];
  let splitZ = 0;
  if (wing) bedrooms.push({ id: 'bedroom', kind: 'bedroom', ...rect(wingX + WALL, W, L - WALL, depth - WALL) });
  else if (endBedroom) {
    const x0 = xLiving1 + PART;
    splitZ = two ? zIn0 + (zIn1 - zIn0 - PART) * 0.58 : zIn1;
    bedrooms.push({ id: 'bedroom', kind: 'bedroom', ...rect(x0, zIn0, L - WALL, splitZ) });
    if (two) bedrooms.push({ id: 'bedroom2', kind: 'bedroom', ...rect(x0, splitZ + PART, L - WALL, zIn1) });
  }
  rooms.push(...bedrooms);

  // --- Стены. axis — вдоль какой оси идёт стена; у проёмов lo/hi — координаты по этой оси ---
  const outer = (id, axis, r, normal) => ({ id, outer: true, axis, ...r, normal, openings: [] });
  const part = (id, axis, r) => ({ id, outer: false, axis, ...r, openings: [] });
  const walls = [
    outer('back', 'x', rect(0, 0, L, WALL), [0, -1]),
    outer('right', 'z', rect(L - WALL, 0, L, depth), [1, 0]),
    outer('left', 'z', rect(0, 0, WALL, W), [-1, 0]),
    outer('front', 'x', rect(0, W - WALL, wingX, W), [0, 1]),
  ];
  if (wing) {
    walls.push(outer('wingFront', 'x', rect(wingX, depth - WALL, L, depth), [0, 1]));
    walls.push(outer('wingLeft', 'z', rect(wingX, W, wingX + WALL, depth), [-1, 0]));
  }
  const wall = (id) => walls.find((w) => w.id === id);
  const outline = wing
    ? [[0, 0], [L, 0], [L, depth], [wingX, depth], [wingX, W], [0, W]]
    : [[0, 0], [L, 0], [L, W], [0, W]];

  walls.push(part('pBath', 'z', rect(xBath, zIn0, xLiving0, zIn1)));
  if (utility) walls.push(part('pUtility', 'x', rect(WALL, bathEnd, xBath, bathEnd + PART)));
  if (endBedroom) walls.push(part('pBed', 'z', rect(xLiving1, zIn0, xLiving1 + PART, zIn1)));
  if (two) walls.push(part('pBeds', 'x', rect(xLiving1 + PART, splitZ, L - WALL, splitZ + PART)));
  if (wing) walls.push(part('pWing', 'x', rect(wingX, W - WALL, L - WALL, W)));

  // --- Проёмы: место по умолчанию. Двери: hinge — сторона петель, swing — куда открывается полотно ---
  const pins = state.arrange?.house === houseKey(state) ? state.arrange : null;
  let lost = false; // ручная расстановка не подошла этому дому
  const innerDoor = (id, room, wallId, lo, hinge) => wall(wallId).openings.push({ id, room, kind: 'door', inner: true, lo, hi: lo + DOOR_IN, sill: 0, h: 2.05, hinge, swing: 1 });
  innerDoor('d-bath', 'bath', 'pBath', bathEnd - 0.1 - DOOR_IN, 'hi');
  if (utility) innerDoor('d-utility', 'utility', 'pBath', zIn1 - 0.1 - DOOR_IN, 'hi');
  if (endBedroom && two) {
    innerDoor('d-bed', 'bedroom', 'pBed', splitZ - 0.1 - DOOR_IN, 'hi');
    innerDoor('d-bed2', 'bedroom2', 'pBed', splitZ + PART + 0.1, 'lo');
  } else if (endBedroom) innerDoor('d-bed', 'bedroom', 'pBed', zIn1 - 0.1 - DOOR_IN, 'hi');
  if (wing) innerDoor('d-wing', 'bedroom', 'pWing', wingX + WALL + 0.1, 'lo');

  // В длинной гостиной стол и вход отодвигаются от санузла, но дверь остаётся на фасаде
  const doorMax = (wing ? wingX : xLiving1) - 0.14 - DOOR_OUT;
  const slack = Math.max(0, Math.min(0.7, (xLiving1 - xLiving0 - 5.3) * 0.3, doorMax - (xLiving0 + 0.85 + 1.87)));
  const diningX = xLiving0 + 0.85 + slack / 2;
  const doorLo = diningX + 1.8 + 0.07 + slack / 2;
  const doorHi = doorLo + DOOR_OUT;
  const window = (id, wallId, mid, w, sill, h, extra) => wall(wallId).openings.push({ id, kind: 'window', lo: mid - w / 2, hi: mid + w / 2, sill, h, ...extra });
  wall('front').openings.push({ id: 'entrance', room: 'living', kind: 'door', lo: doorLo, hi: doorHi, sill: 0, h: 2.1, hinge: 'lo', swing: 1 });

  const soft = []; // свободные места для красоты: соблюдает только автоматическая расстановка
  const frontEnd = (wing ? wingX : xLiving1) - 0.14;
  const rightSpace = frontEnd - (doorHi + 0.26);
  const hasRight = rightSpace >= 0.7;
  const panorama = state.glazing === 'panorama';
  const frontWindow = (id, mid, w, big) => (big ? window(id, 'front', mid, w, 0.06, 2.04, { panorama: true }) : window(id, 'front', mid, w, 0.95, 1.15));
  frontWindow('w-dining', diningX + 0.9, 1.2, panorama && !hasRight);
  if (hasRight) {
    const w = Math.min(panorama ? 2.2 : 1.4, rightSpace);
    const mid = doorHi + 0.26 + rightSpace / 2;
    frontWindow('w-front', mid, w, panorama);
    if (panorama && !pins) soft.push(rect(mid - w / 2, zIn1 - 0.5, mid + w / 2, zIn1));
  }
  // Окно спальни на фасаде — там, где у шкафа остаётся другое место
  if (endBedroom && W >= 3.9) window('w-bed-front', 'front', L - WALL - size.bedroom / 2, two ? 1.2 : 1.0, 0.95, 1.15);
  const toiletZ = zIn0 + 1.9;
  window('w-bath', 'left', toiletZ, 0.6, 1.45, 0.65);
  if (utility) window('w-utility', 'left', (utility.z0 + utility.z1) / 2, 0.6, 1.45, 0.65);
  window('w-sink', 'back', xLiving0 + 1.0, 0.8, 1.15, 0.95);
  if (xLiving1 - xLiving0 >= 5) window('w-back', 'back', xLiving1 - 1.75, 1.3, 1.1, 1.0);
  if (wing) {
    window('w-end', 'right', zIn0 + 1.3, 1.4, 1.0, 1.1);
    window('w-wing', 'wingFront', wingX + wing.width / 2, 1.4, 0.95, 1.15);
  } else if (two) bedrooms.forEach((r, i) => window(i ? 'w-end2' : 'w-end', 'right', (r.z0 + r.z1) / 2, 1.1, 1.05, 1.05));
  else window('w-end', 'right', endBedroom ? W / 2 : zIn0 + 1.3, Math.min(1.4, W - 1.4), 1.0, 1.1);
  if (pins) lost = !pinOpenings(walls, rooms, pins.openings);

  const zones = allDoorZones(walls);
  const entrance = wall('front').openings.find((o) => o.id === 'entrance');
  const doorMid = (entrance.lo + entrance.hi) / 2;

  // --- Мебель. Сначала описываем, что нужно поставить, потом ставим: закреплённое клиентом — первым ---
  const furniture = [];
  const unfit = new Set();
  const solids = furniture;
  const ctx = { rooms, walls, solids, zones };
  const requests = [];
  const get = (id) => furniture.find((f) => f.id === id);
  const opt = (group, id = state[group]) => option(catalog, group, id);
  const wants = (group, id) => state[group].includes(id);
  /**
   * id — постоянное имя предмета, option — «группа:опция», которую снять, если места нет (пусто — предмет обязателен),
   * of — главный предмет группы (стол у стульев), w × d — ширина вдоль спинки и глубина, spot() — место по умолчанию, scan() — поиск места, если фиксированного нет.
   */
  const request = (id, type, optionKey, w, d, { spot, scan: find, ...extra }) => requests.push({ id, type, optionKey, w, d, spot, find, extra, h: heightOf(type, extra) });
  const add = (q, r) => {
    const room = rooms.find((x) => roomAllowed(q.type, x) && inside(r, x, 2e-3));
    const item = { id: q.id, type: q.type, room: room.id, face: 'S', ...r, h: q.h, w: q.w, d: q.d, ...q.extra };
    item.free = openSides(item, room);
    furniture.push(item);
  };

  const free = (room, r) => inside(r, room) && ![...solids, ...zones, ...soft].some((s) => overlaps(r, s));
  /** Перебирает места вдоль стен и возвращает первое подходящее. */
  const scan = (room, sides, w, d, { h = 0.8, clear = 0.45, fromEnd = false, ok = () => true } = {}) => {
    for (const side of sides) {
      const len = sideLength(room, side) - w;
      if (len < -EPS) continue;
      const steps = Math.floor(len / 0.1 + EPS);
      for (let i = 0; i <= steps; i++) {
        const r = against(room, side, fromEnd ? len - i * 0.1 : i * 0.1, w, d);
        if (!free(room, r) || !clearOfWindows(walls, room, r, h)) continue;
        const front = frontOf(r, clear);
        if (inside(front, room) && !solids.some((s) => overlaps(front, s)) && ok(r)) return r;
      }
    }
    return null;
  };

  // Санузел
  const sh = opt('shower');
  const spotAt = (x0, z0, x1, z1, face) => () => ({ ...rect(x0, z0, x1, z1), face });
  request('shower', sh.kind, `shower:${sh.id}`, sh.size[1], sh.size[0], { spot: spotAt(bath.x0, bath.z0, bath.x0 + sh.size[0], bath.z0 + sh.size[1], 'E') });
  request('basin', 'basin', null, 0.6, 0.46, { spot: spotAt(bath.x1 - 0.6, bath.z0, bath.x1, bath.z0 + 0.46, 'S') });
  request('toilet', 'toilet', null, 0.4, 0.64, { spot: spotAt(bath.x0, toiletZ - 0.2, bath.x0 + 0.64, toiletZ + 0.2, 'E') });
  if (wants('bathroom', 'towel')) request('towel', 'towel', 'bathroom:towel', 0.5, 0.09, { spot: spotAt(bath.x1 - 0.09, bath.z0 + 0.75, bath.x1, bath.z0 + 1.25, 'W') });
  if (utility) request('boiler', 'boiler', null, 0.6, 0.6, { spot: spotAt(utility.x0, utility.z0, utility.x0 + 0.6, utility.z0 + 0.6, 'E') });
  if (wants('bathroom', 'washer')) {
    const r = utility ?? bath;
    request('washer', 'washer', 'bathroom:washer', 0.6, 0.6, { spot: spotAt(r.x0, r.z1 - 0.6, r.x0 + 0.6, r.z1, 'E') });
  }

  // Кухня: место под холодильник, мойка, посудомойка, плита
  let kx = living.x0;
  const unit = (id, optionKey, w, d, extra) => {
    request(id, id, optionKey, w, d, { spot: spotAt(kx, living.z0, kx + w, living.z0 + d, 'S'), ...extra });
    kx += w;
  };
  if (wants('kitchen', 'fridge')) unit('fridge', 'kitchen:fridge', 0.6, 0.65);
  else kx += 0.6;
  unit('sink', null, 0.8, 0.6);
  if (wants('kitchen', 'dishwasher')) unit('dishwasher', 'kitchen:dishwasher', 0.6, 0.6);
  unit('cooker', null, 0.6, 0.6, { oven: !!opt('cooker').oven, hob: state.cooker, hood: wants('kitchen', 'hood') });
  if (!pins) soft.push(rect(living.x0, living.z0 + 0.6, kx, living.z0 + 1.3));

  // Обеденная группа у окна
  const din = opt('dining');
  if (din.seats) {
    const [tw, td] = din.size;
    const key = `dining:${din.id}`;
    const tz = living.z1 - 0.04 - td;
    const seats = chairSpots(tw, td, din.seats);
    request('table', 'table', key, tw, td, {
      spot: spotAt(diningX + 0.5, tz, diningX + 0.5 + tw, tz + td, 'S'),
      parts: seats.slice(0, din.seats),
    });
    // Стулья — вокруг стола, где бы он ни стоял; если место занято, берём другую сторону
    for (let i = 0; i < din.seats; i++) {
      request(`chair${din.seats}-${i}`, 'chair', key, 0.42, 0.46, {
        of: 'table',
        scan: () => {
          const table = get('table');
          return table && [seats[i], ...seats].map((s) => around(table, s)).find((r) => fits(ctx, 'chair', r, 0));
        },
      });
    }
  }

  // Гостиная. passOk не даёт мебели перекрыть путь от входа к дверям и кухне
  const passOk = (r) => {
    const start = [doorMid, living.z1 - 0.35];
    const sink = frontOf(get('cooker') ?? get('sink'), 0.7);
    const goals = [[(sink.x0 + sink.x1) / 2, (sink.z0 + sink.z1) / 2]];
    for (const w of walls.filter((q) => !q.outer)) for (const o of w.openings) {
      const mid = (o.lo + o.hi) / 2;
      goals.push(w.axis === 'x' ? [mid, w.z0 - 0.3] : w.id === 'pBath' ? [w.x1 + 0.3, mid] : [w.x0 - 0.3, mid]);
    }
    const here = solids.filter((s) => s.room === 'living');
    // Клиент мог сам загородить проход — тогда не отказываем из-за этого остальной мебели
    return passable(living, [...here, r], start, goals) || (!!pins && !passable(living, here, start, goals));
  };
  const sofaOpt = opt('sofa');
  if (sofaOpt.size) {
    const [w, d] = sofaOpt.size;
    request('sofa', 'sofa', `sofa:${sofaOpt.id}`, w, d, {
      corner: !!sofaOpt.corner,
      seats: w > 1.7 ? 3 : 2,
      // Угловой диван стоит в углу, остальные — где найдётся место; спинкой к торцу лучше всего
      scan: () => scan(living, sofaOpt.corner ? ['E'] : ['E', 'N', 'S'], w, d, { clear: 0.5, ok: passOk }) ?? scan(living, ['N'], w, d, { clear: 0.5, fromEnd: true, ok: passOk }),
    });
  }
  const livingItem = (id, find) => {
    if (!wants('living', id)) return;
    const [w, d] = opt('living', id).size;
    request(id, id, `living:${id}`, w, d, { scan: () => find(w, d) });
  };
  livingItem('coffee', (w, d) => {
    const sofa = get('sofa');
    if (!sofa) return null;
    const f = frontOf(sofa, 0.32 + d);
    const c = centerOf(sofa);
    const [x, z] = { S: [c.x, f.z1 - d], N: [c.x, f.z0 + d], E: [f.x1 - d, c.z], W: [f.x0 + d, c.z] }[sofa.face];
    const r = fromBack(sofa.face, x, z, w, d);
    return free(living, r) && passOk(r) ? r : null;
  });
  livingItem('tv', (w, d) => {
    // Телевизор — не у той же стены, что и диван, если есть выбор
    const own = get('sofa') && opposite(get('sofa').face);
    return scan(living, ['N', 'S', 'E', 'W'].sort((a, b) => (a === own) - (b === own)), w, d, { h: 1.09, clear: 0.5, ok: passOk });
  });
  livingItem('bookcase', (w, d) => scan(living, ['N', 'E', 'S', 'W'], w, d, { h: 2, clear: 0.4, fromEnd: true, ok: passOk }));
  livingItem('armchair', (w, d) => scan(living, ['S', 'E', 'N'], w, d, { clear: 0.35, fromEnd: true, ok: passOk }));
  livingItem('plant', (w, d) => scan(living, ['S', 'E', 'N', 'W'], w, d, { h: 1.1, clear: 0, fromEnd: true, ok: passOk }));

  // Спальни
  bedrooms.forEach((room, i) => {
    const main = i === 0;
    const bedOpt = main ? opt('bed') : wants('bedroom', 'single') ? opt('bedroom', 'single') : null;
    const wardrobe = opt('bedroom', 'wardrobe').size;
    const findWardrobe = () => scan(room, ['S', 'N', 'W', 'E'], ...wardrobe, { h: 2.1, clear: 0.42, fromEnd: true });
    if (bedOpt?.size) {
      const [w, d] = bedOpt.size;
      const len = room.x1 - room.x0;
      const rd = room.z1 - room.z0;
      request(main ? 'bed' : 'single', 'bed', main ? `bed:${bedOpt.id}` : 'bedroom:single', w, d, {
        double: main,
        scan: () => {
          const spots = [
            against(room, 'N', len - w - 0.42, w, d), against(room, 'E', 0, w, d), against(room, 'E', 0.42, w, d),
            against(room, 'E', rd - w, w, d), against(room, 'E', rd - w - 0.42, w, d), against(room, 'N', len - w, w, d),
            against(room, 'S', len - w - 0.42, w, d), against(room, 'S', len - w, w, d),
          ].filter((r) => free(room, r) && fits(ctx, 'bed', r, heightOf('bed')));
          // Берём место, при котором в комнату ещё встаёт шкаф
          return spots.find((r) => {
            solids.push(r);
            const ok = findWardrobe();
            solids.pop();
            return ok;
          }) ?? spots[0];
        },
      });
    }
    if (wants('bedroom', 'wardrobe')) request(main ? 'wardrobe' : 'wardrobe2', 'wardrobe', 'bedroom:wardrobe', ...wardrobe, { scan: findWardrobe });
    if (!main) return;
    if (wants('bedroom', 'bedside')) {
      const [w, d] = opt('bedroom', 'bedside').size;
      for (const k of [0, 1]) {
        request(`bedside${k}`, 'bedside', 'bedroom:bedside', w, d, {
          of: 'bed',
          scan: () => {
            const bed = get('bed');
            const side = k ? 1 : -1;
            const r = bed && around(bed, { ...rect(side * (bed.w + w) / 2 - w / 2, -bed.d / 2, side * (bed.w + w) / 2 + w / 2, -bed.d / 2 + d), face: 'S' });
            return r && fits(ctx, 'bedside', r, 0.5) ? r : null;
          },
        });
      }
    }
    if (wants('bedroom', 'desk')) {
      const [w, d] = opt('bedroom', 'desk').size;
      request('desk', 'desk', 'bedroom:desk', w, d, { scan: () => scan(room, ['E', 'S', 'N', 'W'], w, d, { clear: 0.5, fromEnd: true }) });
      request('deskchair', 'chair', 'bedroom:desk', 0.42, 0.42, {
        of: 'desk',
        scan: () => {
          const desk = get('desk');
          const r = desk && around(desk, { ...rect(-0.21, d / 2, 0.21, d / 2 + 0.42), face: 'N' });
          return r && fits(ctx, 'chair', r, 0) ? r : null;
        },
      });
    }
  });

  // Сначала — закреплённые клиентом предметы на своих местах. Те, у которых сменился размер (другой диван), — после них,
  // рядом с прежним местом, чтобы не сдвигать остальные. Стулья и тумбочки при смене стола или кровати расставляем заново.
  const pinOf = (q) => pins?.items[q.id];
  const resized = (q) => !!pinOf(q) && (Math.abs(pinOf(q)[3] - q.w) > EPS || Math.abs(pinOf(q)[4] - q.d) > EPS);
  const moved = [];
  const waiting = [];
  for (const q of requests) {
    const pin = pinOf(q);
    const main = q.extra.of && requests.find((x) => x.id === q.extra.of);
    if (pin === undefined || (main && (resized(main) || !pinOf(main)))) waiting.push(q);
    else if (pin) {
      q.pinned = fromBack(pin[2], pin[0], pin[1], q.w, q.d);
      if (!resized(q) && fits(ctx, q.type, q.pinned, q.h, 2e-3)) add(q, q.pinned);
      else moved.push(q);
    } // null — при сохранении места не было: у кровати поместилась только одна тумбочка
  }
  for (const q of moved) {
    const near = settle(ctx, single(q.type, q.pinned.face, q.w, q.d, q.h), centerOf(q.pinned), { max: 0.8 });
    if (near) add(q, near.rects[0]);
    else waiting.push(q);
  }
  waiting.sort((a, b) => requests.indexOf(a) - requests.indexOf(b));
  for (const q of waiting) {
    let r = q.find ? q.find() : q.spot();
    if (pins && !q.find) {
      const body = single(q.type, r.face, q.w, q.d, q.h);
      if (q.extra.parts) body.parts.push(...q.extra.parts.map((p) => ({ ...p, h: 0 })));
      r = settle(ctx, body, centerOf(r))?.rects[0];
    }
    if (r) add(q, r);
    else if (!q.optionKey) lost = true;
    else if (q.id === 'bedside0') q.missing = true;
    else if (q.id !== 'bedside1' || requests.some((x) => x.id === 'bedside0' && x.missing)) unfit.add(q.optionKey);
  }
  // Ручная расстановка несовместима с домом — возвращаемся к автоматической
  if (lost) return { ...buildLayout({ ...state, arrange: undefined }, catalog), lost: true };

  // --- Терраса ---
  const ter = opt('terrace');
  let terrace = null;
  if (ter.depth) {
    const w = Math.min(ter.width ?? wingX, wingX);
    const x0 = Math.min(Math.max(ter.width ? doorMid - w / 2 : 0, 0), wingX - w);
    terrace = { ...rect(x0, W, x0 + w, W + ter.depth), door: doorMid };
  }

  const roof = roofShape(state, catalog, { L, W, wing, wingX, depth });
  const layout = {
    L, W, depth, wing, wingX, outline, walls, rooms, furniture, unfit, terrace, roof,
    door: { lo: entrance.lo, hi: entrance.hi, mid: doorMid },
    houseKey: houseKey(state), items: requests.map((q) => q.id),
    builtArea: L * W + (wing ? wing.width * wing.depth : 0),
    innerArea: rooms.reduce((s, r) => s + areaOf(r), 0),
  };
  layout.qty = quantities(layout, state, bath, bedrooms);
  return layout;
}

/** Переставляет проёмы по сохранённым местам { id: [стена, середина, петли] }. false — если с этим домом они несовместимы. */
function pinOpenings(walls, rooms, saved) {
  const ctx = { walls, rooms, solids: [], zones: [] };
  const all = walls.flatMap((w) => w.openings.map((o) => ({ o, home: w })));
  const pinned = all.filter(({ o }) => saved[o.id]);
  for (const { o, home } of pinned) {
    const [wallId, mid, hinge] = saved[o.id];
    const to = walls.find((w) => w.id === wallId);
    if (!to || !wallsFor(walls, o, home).includes(to)) return false;
    home.openings.splice(home.openings.indexOf(o), 1);
    to.openings.push(Object.assign(o, { lo: mid - (o.hi - o.lo) / 2, hi: mid + (o.hi - o.lo) / 2 }, o.kind === 'door' ? { hinge } : {}));
  }
  // Ширина окна могла измениться (окно в пол) — сдвигаем его на ближайшее свободное место
  for (const { o } of all) {
    const w = walls.find((q) => q.openings.includes(o));
    if (openingFits(ctx, w, o)) continue;
    const s = settleOpening(ctx, o, w, [w], w.axis === 'x' ? { x: (o.lo + o.hi) / 2, z: w.z0 } : { x: w.x0, z: (o.lo + o.hi) / 2 });
    if (!s) return false;
    Object.assign(o, { lo: s.lo, hi: s.lo + o.hi - o.lo });
  }
  return true;
}

/** Стены, по которым может ездить проём: окно — по любой наружной, дверь — только по своей. */
export const wallsFor = (walls, o, home) => (o.kind === 'window' ? walls.filter((w) => w.outer) : [home]);

/** Места стульев вокруг стола: сначала по бокам, запасные — с торцов. */
function chairSpots(w, d, seats) {
  const out = [];
  for (let i = 0; i < seats / 2; i++) {
    const z = -d / 2 + (d * (i + 0.5)) / (seats / 2);
    out.push({ ...rect(-w / 2 - 0.48, z - 0.21, -w / 2 - 0.02, z + 0.21), face: 'E' }, { ...rect(w / 2 + 0.02, z - 0.21, w / 2 + 0.48, z + 0.21), face: 'W' });
  }
  out.push({ ...rect(-0.21, -d / 2 - 0.48, 0.21, -d / 2 - 0.02), face: 'S' }, { ...rect(-0.21, d / 2 + 0.02, 0.21, d / 2 + 0.48), face: 'N' });
  return out;
}

/** Прямоугольник part, заданный относительно предмета, который смотрит на S, — в координатах плана с учётом поворота. */
function around(item, part) {
  const c = centerOf(item);
  let p = part;
  for (let face = 'S'; face !== item.face; face = turnFace(face)) p = { ...rect(-p.z1, p.x0, -p.z0, p.x1), face: turnFace(p.face) };
  return { ...rect(c.x + p.x0, c.z + p.z0, c.x + p.x1, c.z + p.z1), face: p.face };
}

/** Стороны предмета (в его собственных координатах), которые не прижаты к стенам: там душу нужно стекло. */
function openSides(r, room) {
  const gap = { N: r.z0 - room.z0, S: room.z1 - r.z1, W: r.x0 - room.x0, E: room.x1 - r.x1 };
  const sides = { back: opposite(r.face), front: r.face, right: turnFace(r.face, -1), left: turnFace(r.face, 1) };
  return Object.keys(sides).filter((k) => gap[sides[k]] > 0.03);
}

/** Высота верха стен и крыши над точкой плана. Свес продолжает скат наружу. */
function roofShape(state, catalog, { L, W, wing, wingX, depth }) {
  const o = option(catalog, 'roof', state.roof);
  const slope = Math.tan(((o.pitch ?? 0) * Math.PI) / 180);
  const main = (z) => EAVES + (W / 2 - Math.abs(z - W / 2)) * slope;
  const heightAt = (x, z) => {
    if (o.id === 'flat') return EAVES + 0.08;
    if (o.id === 'mono') return EAVES + z * slope;
    if (z <= W + EPS) return main(z);
    return EAVES + (wing.width / 2 - Math.abs(x - (wingX + wing.width / 2))) * slope;
  };
  const overhang = o.id === 'flat' ? 0.22 : 0.28;
  const plan = (L + 2 * overhang) * (W + 2 * overhang) + (wing ? (wing.width + 2 * overhang) * wing.depth : 0);
  return { type: o.id, slope, overhang, heightAt, area: plan * Math.sqrt(1 + slope * slope), top: Math.max(heightAt(0, W / 2), heightAt(0, W)), depth };
}

function quantities({ walls, rooms, terrace, roof, innerArea, door }, state, bath, bedrooms) {
  const openingArea = (w) => w.openings.reduce((s, o) => s + (o.hi - o.lo) * o.h, 0);
  const facade = (w) => {
    const [lo, hi] = w.axis === 'x' ? [w.x0, w.x1] : [w.z0, w.z1];
    let area = 0;
    const n = 40;
    for (let i = 0; i < n; i++) {
      const t = lo + ((hi - lo) * (i + 0.5)) / n;
      const top = w.axis === 'x' ? roof.heightAt(t, w.normal[1] > 0 ? w.z1 : w.z0) : roof.heightAt(w.normal[0] > 0 ? w.x1 : w.x0, t);
      area += (top * (hi - lo)) / n;
    }
    return area - openingArea(w);
  };
  const outer = walls.filter((w) => w.outer);
  const entrance = outer.filter((w) => w.normal[1] > 0).reduce((s, w) => s + facade(w), 0);
  const rest = outer.filter((w) => w.normal[1] <= 0).reduce((s, w) => s + facade(w), 0);
  const inner = (r) => 2 * (r.x1 - r.x0 + r.z1 - r.z0) * CEILING;
  return {
    floorM2: innerArea,
    interiorM2: rooms.filter((r) => r.kind !== 'bath').reduce((s, r) => s + inner(r), 0),
    bathM2: areaOf(bath) + inner(bath),
    wallM2: rest + (state.entrance === 'same' ? entrance : 0),
    entranceM2: entrance,
    roofM2: roof.area,
    terraceM2: terrace ? areaOf(terrace) : 0,
    railingM: terrace ? railingRuns(terrace, { door }).reduce((s, r) => s + Math.hypot(r[2] - r[0], r[3] - r[1]), 0) : 0,
    windows: walls.flatMap((w) => w.openings).filter((o) => o.kind === 'window').length,
    bedrooms: bedrooms.length,
  };
}

/** Отрезки ограждения террасы [x0, z0, x1, z1]: бока и передний край с проходом к ступеням. */
export function railingRuns(t, { door }) {
  const gap = 0.7;
  const z = t.z1 - 0.06;
  return [
    [t.x0 + 0.06, t.z0 + 0.1, t.x0 + 0.06, z],
    [t.x0 + 0.06, z, door.mid - gap, z],
    [door.mid + gap, z, t.x1 - 0.06, z],
    [t.x1 - 0.06, t.z0 + 0.1, t.x1 - 0.06, z],
  ].filter((r) => Math.hypot(r[2] - r[0], r[3] - r[1]) > 0.25 && r[2] >= r[0] - EPS);
}

/** Есть ли в комнате проход шириной ~50 см от start ко всем целям, лежащим в этой комнате. */
export function passable(room, solids, start, goals) {
  const step = 0.1;
  const body = 0.24;
  const nx = Math.round((room.x1 - room.x0) / step);
  const nz = Math.round((room.z1 - room.z0) / step);
  const blocked = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = room.x0 + (i + 0.5) * step;
      const z = room.z0 + (j + 0.5) * step;
      if (solids.some((s) => x > s.x0 - body && x < s.x1 + body && z > s.z0 - body && z < s.z1 + body)) blocked[j * nx + i] = 1;
    }
  }
  const cell = ([x, z]) => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor((x - room.x0) / step)));
    const j = Math.min(nz - 1, Math.max(0, Math.floor((z - room.z0) / step)));
    return j * nx + i;
  };
  const queue = [cell(start)];
  if (blocked[queue[0]]) return false;
  const seen = new Uint8Array(nx * nz);
  seen[queue[0]] = 1;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q];
    const i = c % nx;
    for (const n of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx]) {
      if (n >= 0 && n < nx * nz && !seen[n] && !blocked[n]) {
        seen[n] = 1;
        queue.push(n);
      }
    }
  }
  return goals.filter(([x, z]) => x > room.x0 && x < room.x1 && z > room.z0 && z < room.z1).every((g) => seen[cell(g)]);
}
