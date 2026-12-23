// Состояние планировщика: { idГруппы: idОпции | [idОпций] }. Здесь — значения по умолчанию, проверка совместимости и ссылка на план.
import { option } from './config.js';
import { capture, cleanArrange } from './arrange.js';
import { buildLayout, houseKey } from './layout.js';

const clone = (v) => (Array.isArray(v) ? [...v] : v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function defaults(catalog) {
  return Object.fromEntries(Object.entries(catalog.groups).map(([id, g]) => [id, clone(g.default)]));
}

const meets = (requires, state) => Object.entries(requires ?? {}).every(([g, ids]) => ids.includes(state[g]));

/** Группа участвует в проекте (например, «Кровать» — только когда есть спальня). */
export const isActive = (catalog, group, state) => meets(catalog.groups[group].requires, state);

/** null — опцию можно выбрать; иначе ключ текста с причиной. Не проверяет, помещается ли мебель, — см. availability(). */
export function blockedReason(catalog, group, opt, state) {
  const size = option(catalog, 'size', state.size);
  if (group === 'layout' && !size.layouts.includes(opt.id)) return 'notForSize';
  if (group === 'roof' && size.roofs && !size.roofs.includes(opt.id)) return 'notForSize';
  if (!meets(opt.requires, state)) return 'noFit';
  return null;
}

/** Приводит состояние к допустимому. Возвращает новое состояние и что пришлось поменять; reset — ручная расстановка сброшена. */
export function normalize(input, catalog) {
  const base = defaults(catalog);
  const state = {};
  const removed = [];
  const changed = [];
  for (const [id, g] of Object.entries(catalog.groups)) {
    const v = input?.[id];
    if (g.multi) {
      const picked = Array.isArray(v) ? v : base[id];
      state[id] = g.options.filter((o) => o.locked || picked.includes(o.id)).map((o) => o.id);
    } else {
      state[id] = g.options.some((o) => o.id === v) ? v : base[id];
    }
  }
  for (const [id, g] of Object.entries(catalog.groups)) {
    if (g.multi) {
      state[id] = state[id].filter((o) => {
        const opt = option(catalog, id, o);
        if (!blockedReason(catalog, id, opt, state)) return true;
        if (isActive(catalog, id, state)) removed.push(opt.name);
        return false;
      });
    } else if (blockedReason(catalog, id, option(catalog, id, state[id]), state)) {
      const next = g.options.find((o) => !blockedReason(catalog, id, o, state));
      state[id] = next.id;
      changed.push(next.name);
    }
  }
  let reset = false;
  const arrange = cleanArrange(input?.arrange);
  // Расстановка другого дома просто ждёт: вернётся размер — вернётся и она
  if (arrange) state.arrange = arrange;
  // Мебель, которая не встала: убираем по одной и расставляем заново, пока всё не поместится.
  for (let i = 0; i < 30; i++) {
    const layout = buildLayout(state, catalog);
    if (layout.lost) {
      delete state.arrange;
      reset = true;
      continue;
    }
    const [key] = layout.unfit;
    if (!key) {
      // Новые и сдвинутые предметы тоже закрепляем, чтобы они не прыгали при следующих изменениях
      if (state.arrange?.house === houseKey(state)) state.arrange = capture(layout);
      break;
    }
    const [group, id] = key.split(':');
    removed.push(option(catalog, group, id).name);
    if (catalog.groups[group].multi) state[group] = state[group].filter((o) => o !== id);
    else {
      const next = fallback(catalog, group, state);
      if (next) state[group] = next;
      else {
        delete state.arrange;
        reset = true;
      }
    }
  }
  return { state, removed, changed, reset };
}

/** Самая крупная опция из тех, что помещаются. */
function fallback(catalog, group, state) {
  const fits = catalog.groups[group].options.filter((o) => !buildLayout({ ...state, [group]: o.id }, catalog).unfit.has(`${group}:${o.id}`));
  const area = (o) => (o.size ? o.size[0] * o.size[1] : 0);
  return fits.sort((a, b) => area(b) - area(a))[0]?.id;
}

/** Причины недоступности для всех опций группы: { idОпции: ключ текста }. */
export function availability(catalog, group, state) {
  const g = catalog.groups[group];
  const out = {};
  const now = buildLayout(state, catalog).unfit;
  for (const o of g.options) {
    const picked = g.multi ? state[group].includes(o.id) : state[group] === o.id;
    const reason = blockedReason(catalog, group, o, state);
    if (reason) out[o.id] = reason;
    else if (o.size && !picked) {
      const next = { ...state, [group]: g.multi ? [...state[group], o.id] : o.id };
      // Опция недоступна, если не встаёт сама или вытесняет уже выбранную мебель.
      const { unfit } = buildLayout(next, catalog);
      if ([...unfit].some((k) => !now.has(k))) out[o.id] = 'noFit';
    }
  }
  return out;
}

/** В ссылку попадает только отличающееся от значений по умолчанию. */
export function encode(state, catalog) {
  const base = defaults(catalog);
  const diff = Object.fromEntries(Object.entries(state).filter(([k, v]) => !same(v, base[k])));
  return btoa(JSON.stringify(diff)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** null, если ссылка испорчена. */
export function decode(text) {
  try {
    const v = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/')));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
