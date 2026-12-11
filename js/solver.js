// Решатель: проверяет, что расклад можно пройти до конца.
//
// Упрощение: колоду можно листать бесконечно, поэтому любая карта из
// колоды/сброса доступна в любой момент. Решатель использует только часть
// ходов, разрешённых игроку, так что если он нашёл решение, оно есть и у игрока.

export function solve(deal, nodeLimit = 60000) {
  const val = deal.cards.map((c) => c.value);
  const ans = deal.cards.map((c) => c.kind === 'answer');
  const need = {};
  for (const c of deal.cards) if (c.kind === 'answer') need[c.value] = c.need;

  const start = {
    cols: deal.cols.map((col) => ({
      down: col.filter(([, up]) => !up).map(([id]) => id),
      up: col.filter(([, up]) => up).map(([id]) => id),
    })),
    pool: new Set(deal.stock),
    cell: -1,
    slots: Array.from({ length: deal.slots }, () => null),
    done: 0,
  };

  const clone = (s) => ({
    cols: s.cols.map((c) => ({ down: c.down.slice(), up: c.up.slice() })),
    pool: new Set(s.pool),
    cell: s.cell,
    slots: s.slots.map((x) => (x ? { v: x.v, n: x.n } : null)),
    done: s.done,
  });

  const reveal = (col) => {
    if (col.up.length === 0 && col.down.length > 0) col.up.push(col.down.pop());
  };

  const accessibleExprCount = (s, v) => {
    let n = 0;
    for (const id of s.pool) if (val[id] === v && !ans[id]) n++;
    if (s.cell >= 0 && val[s.cell] === v && !ans[s.cell]) n++;
    for (const c of s.cols) {
      if (c.up.length && val[c.up[0]] === v) n += c.up.filter((id) => !ans[id]).length;
    }
    return n;
  };

  // Где лежит доступная карта-ответ: {from:'pool'|'cell'|'col', id, col}
  const accessibleAnswers = (s) => {
    const res = [];
    for (const id of s.pool) if (ans[id]) res.push({ from: 'pool', id });
    if (s.cell >= 0 && ans[s.cell]) res.push({ from: 'cell', id: s.cell });
    s.cols.forEach((c, i) => {
      if (c.up.length && ans[c.up[0]]) res.push({ from: 'col', id: c.up[0], col: i });
    });
    return res;
  };

  const placeAnswer = (s, a, slotIndex) => {
    const v = val[a.id];
    s.slots[slotIndex] = { v, n: 0 };
    if (a.from === 'pool') s.pool.delete(a.id);
    else if (a.from === 'cell') s.cell = -1;
    else {
      const c = s.cols[a.col];
      s.slots[slotIndex].n += c.up.length - 1;
      c.up = [];
      reveal(c);
    }
  };

  // Ходы, которые никогда не вредят: сбор примеров в открытые ответы.
  const closure = (s) => {
    let changed = true;
    while (changed) {
      changed = false;
      for (let si = 0; si < s.slots.length; si++) {
        const slot = s.slots[si];
        if (!slot) continue;
        const v = slot.v;
        for (const id of [...s.pool]) {
          if (val[id] === v) { s.pool.delete(id); slot.n++; }
        }
        if (s.cell >= 0 && val[s.cell] === v) { s.cell = -1; slot.n++; }
        for (const c of s.cols) {
          if (c.up.length && val[c.up[0]] === v) {
            slot.n += c.up.length;
            c.up = [];
            reveal(c);
          }
        }
        if (slot.n === need[v]) {
          s.slots[si] = null;
          s.done++;
          changed = true;
        }
      }
      const empty = s.slots.indexOf(null);
      if (empty >= 0) {
        for (const a of accessibleAnswers(s)) {
          const v = val[a.id];
          if (accessibleExprCount(s, v) === need[v]) {
            placeAnswer(s, a, empty);
            changed = true;
            break;
          }
        }
      }
    }
    return s;
  };

  const key = (s) => {
    const cols = s.cols.map((c) => c.down.join(',') + '|' + c.up.join(',')).sort().join(';');
    const slots = s.slots.map((x) => (x ? `${x.v}:${x.n}` : '-')).sort().join(',');
    return `${cols}#${slots}#${s.cell}`;
  };

  const successors = (s) => {
    const out = [];
    const empty = s.slots.indexOf(null);
    if (empty >= 0) {
      for (const a of accessibleAnswers(s)) {
        const n = clone(s);
        const found = accessibleAnswers(n).find((x) => x.id === a.id);
        placeAnswer(n, found, empty);
        out.push(n);
      }
    }
    const emptyCol = s.cols.findIndex((c) => c.up.length === 0 && c.down.length === 0);
    s.cols.forEach((c, i) => {
      if (!c.up.length) return;
      const lead = c.up[0];
      s.cols.forEach((t, j) => {
        if (j === i || !t.up.length || ans[lead]) return;
        if (val[t.up[t.up.length - 1]] !== val[lead]) return;
        const n = clone(s);
        n.cols[j].up.push(...n.cols[i].up);
        n.cols[i].up = [];
        reveal(n.cols[i]);
        out.push(n);
      });
      if (c.down.length && emptyCol >= 0) {
        const n = clone(s);
        n.cols[emptyCol].up = n.cols[i].up;
        n.cols[i].up = [];
        reveal(n.cols[i]);
        out.push(n);
      }
      if (c.down.length && c.up.length === 1 && s.cell < 0) {
        const n = clone(s);
        n.cell = n.cols[i].up.pop();
        reveal(n.cols[i]);
        out.push(n);
      }
    });
    if (s.cell >= 0) {
      s.cols.forEach((t, j) => {
        const ok = t.up.length === 0 && t.down.length === 0
          ? j === emptyCol
          : t.up.length && !ans[s.cell] && val[t.up[t.up.length - 1]] === val[s.cell];
        if (!ok) return;
        const n = clone(s);
        n.cols[j].up.push(n.cell);
        n.cell = -1;
        out.push(n);
      });
    }
    return out;
  };

  const total = deal.answers;
  const seen = new Set();
  let nodes = 0;
  const stack = [closure(clone(start))];
  while (stack.length) {
    const s = stack.pop();
    if (s.done === total) return true;
    const k = key(s);
    if (seen.has(k)) continue;
    seen.add(k);
    if (++nodes > nodeLimit) return false;
    const next = successors(s).map(closure);
    for (let i = next.length - 1; i >= 0; i--) stack.push(next[i]);
  }
  return false;
}
