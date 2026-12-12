// Правила игры. Чистая логика без DOM, состояние сериализуется в JSON.

export function newGame(deal) {
  return {
    diff: deal.diff,
    seed: deal.seed,
    cards: deal.cards,
    cols: deal.cols.map((col) => col.map(([id, up]) => ({ id, up }))),
    stock: deal.stock.slice(),
    waste: [],
    cell: null,
    slots: Array.from({ length: deal.slots }, () => []),
    gone: [],
    known: [], // примеры, ответ которых уже показан (их правильно сложили в колонну)
    done: 0,
    total: deal.answers,
    moves: 0,
    mistakes: 0,
    hints: 0,
    time: 0,
    won: false,
  };
}

export const cardOf = (s, id) => s.cards[id];

export function locate(s, id) {
  for (let i = 0; i < s.cols.length; i++) {
    const pos = s.cols[i].findIndex((e) => e.id === id);
    if (pos >= 0) return { zone: 'col', index: i, pos };
  }
  for (let i = 0; i < s.slots.length; i++) {
    const pos = s.slots[i].indexOf(id);
    if (pos >= 0) return { zone: 'slot', index: i, pos };
  }
  if (s.cell === id) return { zone: 'cell' };
  let pos = s.waste.indexOf(id);
  if (pos >= 0) return { zone: 'waste', pos };
  pos = s.stock.indexOf(id);
  if (pos >= 0) return { zone: 'stock', pos };
  return { zone: 'gone' };
}

// Карты, которые поднимаются вместе с картой id (или null, если её нельзя взять).
export function movableGroup(s, id) {
  const loc = locate(s, id);
  if (loc.zone === 'col') {
    const col = s.cols[loc.index];
    if (!col[loc.pos].up) return null;
    const v = cardOf(s, id).value;
    const ids = [];
    for (let k = loc.pos; k < col.length; k++) {
      if (!col[k].up || cardOf(s, col[k].id).value !== v) return null;
      if (k > loc.pos && cardOf(s, col[k].id).kind === 'answer') return null;
      ids.push(col[k].id);
    }
    return ids;
  }
  if (loc.zone === 'waste') return loc.pos === s.waste.length - 1 ? [id] : null;
  if (loc.zone === 'cell') return [id];
  return null;
}

export const slotValue = (s, i) => (s.slots[i].length ? cardOf(s, s.slots[i][0]).value : null);

const sameTarget = (a, b) => a.zone === b.zone && (a.index ?? -1) === (b.index ?? -1);

// Можно ли положить группу ids на target {zone, index}.
// Возвращает {ok} или {ok:false, math:true}, если ошибка в счёте.
export function checkDrop(s, ids, target) {
  const lead = cardOf(s, ids[0]);
  const from = locate(s, ids[0]);
  if (sameTarget(from, target)) return { ok: false, same: true };
  if (target.zone === 'col') {
    const col = s.cols[target.index];
    if (!col.length) return { ok: true };
    if (lead.kind === 'answer') return { ok: false };
    const top = cardOf(s, col[col.length - 1].id);
    return top.value === lead.value ? { ok: true } : { ok: false, math: true };
  }
  if (target.zone === 'cell') {
    return ids.length === 1 && s.cell === null ? { ok: true } : { ok: false };
  }
  if (target.zone === 'slot') {
    const slot = s.slots[target.index];
    if (!slot.length) return lead.kind === 'answer' ? { ok: true } : { ok: false };
    if (lead.kind === 'answer') return { ok: false };
    return slotValue(s, target.index) === lead.value ? { ok: true } : { ok: false, math: true };
  }
  return { ok: false };
}

// Выполняет ход (state мутируется). Возвращает события для анимаций.
export function applyMove(s, ids, target) {
  const events = [];
  const from = locate(s, ids[0]);
  if (from.zone === 'col') {
    const col = s.cols[from.index];
    col.splice(from.pos, ids.length);
    const top = col[col.length - 1];
    if (top && !top.up) { top.up = true; events.push({ type: 'reveal', id: top.id }); }
  } else if (from.zone === 'waste') {
    s.waste.pop();
  } else if (from.zone === 'cell') {
    s.cell = null;
  }
  if (target.zone === 'col') {
    const col = s.cols[target.index];
    if (col.length) {
      // Совпадение доказано — дальше показываем ответ под чертой.
      s.known ??= [];
      for (const id of [col[col.length - 1].id, ...ids]) {
        if (!s.known.includes(id)) s.known.push(id);
      }
    }
    col.push(...ids.map((id) => ({ id, up: true })));
  } else if (target.zone === 'cell') {
    s.cell = ids[0];
  } else if (target.zone === 'slot') {
    const slot = s.slots[target.index];
    slot.push(...ids);
    const answer = cardOf(s, slot[0]);
    if (slot.length === answer.need + 1) {
      events.push({ type: 'complete', index: target.index, ids: slot.slice() });
      s.gone.push(...slot);
      s.slots[target.index] = [];
      s.done++;
      if (s.done === s.total) { s.won = true; events.push({ type: 'win' }); }
    }
  }
  s.moves++;
  return events;
}

// Тап по колоде: открыть карту или перевернуть сброс обратно.
export function draw(s) {
  if (s.stock.length) {
    s.waste.push(s.stock.pop());
  } else if (s.waste.length) {
    s.stock = s.waste.reverse();
    s.waste = [];
  } else {
    return false;
  }
  s.moves++;
  return true;
}

// Подсказка: лучший ход {ids, target} или {draw:true} или null.
export function findHint(s) {
  const sources = [];
  s.cols.forEach((col, i) => {
    if (!col.length) return;
    let k = col.length - 1;
    while (k > 0 && movableGroup(s, col[k - 1].id)) k--;
    const ids = movableGroup(s, col[k].id);
    if (ids) sources.push({ ids, col: i, revealsOrEmpties: true, hasBelow: k > 0 });
  });
  if (s.waste.length) sources.push({ ids: [s.waste[s.waste.length - 1]], col: -1 });
  if (s.cell !== null) sources.push({ ids: [s.cell], col: -1 });

  let best = null;
  const consider = (score, ids, target) => {
    if (!best || score > best.score) best = { score, ids, target };
  };
  for (const src of sources) {
    s.slots.forEach((_, i) => {
      const target = { zone: 'slot', index: i };
      if (checkDrop(s, src.ids, target).ok) consider(s.slots[i].length ? 100 : 60, src.ids, target);
    });
    s.cols.forEach((col, i) => {
      if (i === src.col) return;
      const target = { zone: 'col', index: i };
      if (!checkDrop(s, src.ids, target).ok) return;
      if (col.length) {
        if (src.col >= 0) consider(src.hasBelow ? 50 : 30, src.ids, target);
        else consider(40, src.ids, target);
      } else if (src.col >= 0 && src.hasBelow) {
        consider(20, src.ids, target);
      }
    });
  }
  if (best) return best;
  if (s.stock.length || s.waste.length) return { draw: true };
  return null;
}

export function starsFor(s) {
  const penalty = s.mistakes + s.hints;
  if (penalty === 0) return 3;
  if (penalty <= 3) return 2;
  return 1;
}
