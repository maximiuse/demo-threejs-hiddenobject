// Игровое поле: раскладка, отрисовка карт, перетаскивание и тапы.
import { locate, movableGroup, checkDrop, applyMove, draw, findHint, cardOf } from './game.js';
import { play } from './audio.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const range = (n) => Array.from({ length: n }, (_, i) => i);
const DRAG_THRESHOLD = 8;
const HISTORY_LIMIT = 300;

// Примерная ширина строки в "символах" (² и пробелы уже обычных цифр).
const textWidth = (t) => [...t].reduce((w, ch) => w + (ch === '²' ? 0.55 : ch === ' ' ? 0.35 : 1), 0);

export class Board {
  constructor(el, callbacks) {
    this.el = el;
    this.tools = el.querySelector('#tools');
    this.cb = callbacks; // { onChange, onMistake, onWin, toast }
    this.state = null;
    this.history = [];
    this.selection = null;
    this.drag = null;
    this.cardEls = new Map();
    this.zoneEls = [];
    this.timers = new Set();

    el.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    window.addEventListener('pointermove', (e) => this.onPointerMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.onPointerUp(e));
    window.addEventListener('pointercancel', (e) => this.onPointerUp(e, true));
    window.addEventListener('resize', () => this.relayout());
    window.addEventListener('orientationchange', () => setTimeout(() => this.relayout(), 250));
  }

  // ---------- Запуск партии ----------

  start(state, history = []) {
    this.clearTimers();
    this.state = state;
    this.history = history;
    this.selection = null;
    this.drag = null;
    for (const el of this.cardEls.values()) el.remove();
    for (const el of this.zoneEls) el.remove();
    this.cardEls.clear();
    this.zoneEls = [];
    this.fitted = false;
    this.buildZones();
    for (const card of state.cards) {
      const el = this.createCardEl(card);
      this.cardEls.set(card.id, el);
      this.el.appendChild(el);
    }
    this.relayout();
  }

  relayout() {
    if (!this.state || !this.el.clientWidth) return;
    this.layout();
    this.render({ instant: true });
  }

  buildZones() {
    const s = this.state;
    const mk = (cls, text, data) => {
      const z = document.createElement('div');
      z.className = `zone ${cls}`;
      z.textContent = text;
      Object.assign(z.dataset, data);
      this.el.appendChild(z);
      this.zoneEls.push(z);
      return z;
    };
    this.slotZones = s.slots.map((_, i) => mk('slot-zone', '★', { zone: 'slot', index: i }));
    this.cellZone = mk('cell-zone', '+', { zone: 'cell' });
    this.colZones = s.cols.map((_, i) => mk('col-zone', '', { zone: 'col', index: i }));
    this.stockZone = mk('stock-zone', '↻', { zone: 'stock' });
    this.badges = s.slots.map(() => {
      const b = document.createElement('div');
      b.className = 'badge empty';
      this.el.appendChild(b);
      this.zoneEls.push(b);
      return b;
    });
  }

  createCardEl(card) {
    const el = document.createElement('div');
    el.className = `card ${card.kind}`;
    el.dataset.id = card.id;
    let face;
    if (card.kind === 'answer') {
      const bk = String(card.value).length >= 3 ? 0.36 : 0.44;
      face = `<div class="head"><span>★ ${card.value}</span></div>
        <div class="body" style="--bk:${bk}"><div class="star">★</div><div>${card.value}</div><div class="need">собрать ${card.need}</div></div>`;
    } else {
      const hk = Math.min(0.21, 1.5 / textWidth(card.text));
      const bk = Math.min(0.34, 1.38 / Math.max(...card.lines.map(textWidth)));
      face = `<div class="head" style="--hk:${hk.toFixed(3)}"><span>${card.text}</span></div>
        <div class="body" style="--bk:${bk.toFixed(3)}">${card.lines.map((l) => `<div class="ln">${l}</div>`).join('')}<div class="rule"></div><div class="ans">${card.value}</div></div>`;
    }
    el.innerHTML = `<div class="inner"><div class="face">${face}</div><div class="back"></div></div>`;
    return el;
  }

  // ---------- Геометрия ----------

  layout() {
    const s = this.state;
    const W = this.el.clientWidth;
    const H = this.el.clientHeight;
    const nCols = s.cols.length;
    const nSlots = s.slots.length;
    const Gc = Math.max(nCols, nSlots + 1);
    const g = { portrait: H >= W * 0.95 };

    if (g.portrait) {
      const gap = clamp(W * 0.022, 5, 12);
      let cw = (W - gap * (Gc + 1)) / Gc;
      cw = Math.min(cw, (H - 24 - gap * 5) / (4.6 * 1.4), 112);
      const ch = cw * 1.4;
      const gridW = Gc * cw + (Gc - 1) * gap;
      const x0 = (W - gridW) / 2;
      const colX = (i) => x0 + i * (cw + gap);
      const top = 24 + gap * 0.4;
      g.slots = range(nSlots).map((i) => ({ x: colX(i), y: top }));
      g.cell = { x: colX(Gc - 1), y: top };
      const tabY = top + ch + gap * 1.8;
      const tabX0 = (W - (nCols * cw + (nCols - 1) * gap)) / 2;
      g.cols = range(nCols).map((i) => ({ x: tabX0 + i * (cw + gap), y: tabY }));
      const bottomY = H - ch - gap;
      g.stock = { x: colX(Gc - 1), y: bottomY };
      g.waste = { x: colX(Gc - 2), y: bottomY, dx: -cw * 0.2, dy: 0 };
      g.tabBottom = bottomY - gap;
      const toolsMaxW = colX(Gc - 2) - cw * 0.45 - gap - x0;
      g.tools = { x: x0, y: bottomY, h: ch, vertical: false, compact: toolsMaxW < 3 * 58 + 16 };
      Object.assign(g, { gap, cw, ch });
    } else {
      const gap = clamp(H * 0.025, 4, 12);
      const G = Gc + 2;
      let cw = (W - gap * (G + 3)) / G;
      cw = Math.min(cw, (H - 24 - gap * 3) / (2.9 * 1.4), 112);
      const ch = cw * 1.4;
      const gridW = Gc * cw + (Gc - 1) * gap;
      const totalW = gridW + 2 * (cw + gap * 2);
      const xL = (W - totalW) / 2;
      const gx0 = xL + cw + gap * 2;
      const colX = (i) => gx0 + i * (cw + gap);
      const top = 24 + gap * 0.4;
      g.slots = range(nSlots).map((i) => ({ x: colX(i), y: top }));
      g.cell = { x: colX(Gc - 1), y: top };
      const tabY = top + ch + gap * 1.4;
      const tabX0 = gx0 + (gridW - (nCols * cw + (nCols - 1) * gap)) / 2;
      g.cols = range(nCols).map((i) => ({ x: tabX0 + i * (cw + gap), y: tabY }));
      const rx = gx0 + gridW + gap * 2;
      g.stock = { x: rx, y: top };
      g.waste = { x: rx, y: top + ch + gap * 1.4, dx: 0, dy: ch * 0.16 };
      g.tabBottom = H - gap;
      g.tools = { x: xL + (cw - 58) / 2, y: top, vertical: true, compact: H < 14 + 3 * 54 + 40 };
      if (g.tools.compact) g.tools.x = xL + (cw - 46) / 2;
      Object.assign(g, { gap, cw, ch });
    }

    g.head = g.ch * 0.25;
    g.downOff = g.ch * 0.1;
    this.g = g;

    const st = this.el.style;
    st.setProperty('--cw', `${g.cw}px`);
    st.setProperty('--ch', `${g.ch}px`);
    st.setProperty('--r', `${Math.round(g.cw * 0.09)}px`);
    st.setProperty('--head', `${g.head}px`);

    if (!this.fitted) this.fitCards();

    const place = (el, p) => { el.style.left = `${p.x}px`; el.style.top = `${p.y}px`; };
    this.slotZones.forEach((z, i) => place(z, g.slots[i]));
    this.badges.forEach((b, i) => place(b, { x: g.slots[i].x + g.cw / 2 - 18, y: g.slots[i].y - 21 }));
    place(this.cellZone, g.cell);
    this.colZones.forEach((z, i) => place(z, g.cols[i]));
    place(this.stockZone, g.stock);

    this.tools.classList.toggle('vertical', g.tools.vertical);
    this.tools.classList.toggle('compact', g.tools.compact);
    const th = g.tools.compact ? 46 : 54;
    place(this.tools, { x: g.tools.x, y: g.tools.vertical ? g.tools.y : g.tools.y + (g.tools.h - th) / 2 });
  }

  // Уменьшает шрифт примеров, которые не помещаются по ширине.
  // Размер шрифта пропорционален ширине карты, поэтому достаточно одного раза.
  fitCards() {
    for (const el of this.cardEls.values()) {
      for (const [sel, prop, def] of [['.head', '--hk', 0.2], ['.body', '--bk', 0.3]]) {
        const box = el.querySelector(sel);
        const cs = getComputedStyle(box);
        const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
        const items = sel === '.head' ? box.querySelectorAll('span') : box.querySelectorAll('.ln');
        const widest = Math.max(0, ...[...items].map((n) => n.getBoundingClientRect().width));
        if (widest > avail && avail > 0) {
          const k = parseFloat(box.style.getPropertyValue(prop)) || def;
          box.style.setProperty(prop, (k * avail / widest).toFixed(3));
        }
      }
    }
    this.fitted = true;
  }

  // Смещения карт в колонке (сжимаются, если колонка не помещается).
  columnOffsets(col) {
    const g = this.g;
    const downs = col.filter((e) => !e.up).length;
    const ups = col.length - downs;
    const need = downs * g.downOff + Math.max(0, ups - 1) * g.head;
    const avail = g.tabBottom - g.cols[0].y - g.ch;
    const f = need > avail && need > 0 ? Math.max(0.3, avail / need) : 1;
    return { down: g.downOff * f, up: g.head * f };
  }

  // ---------- Отрисовка ----------

  render({ instant = false } = {}) {
    const s = this.state;
    const g = this.g;
    if (!g) return;
    const pos = new Map();
    const set = (id, x, y, z, up, extra = {}) => pos.set(id, { x, y, z, up, ...extra });

    const known = new Set(s.known || []);
    s.cols.forEach((col, i) => {
      const off = this.columnOffsets(col);
      let y = g.cols[i].y;
      col.forEach((e, k) => {
        set(e.id, g.cols[i].x, y, 100 + k, e.up, { showAns: e.up && known.has(e.id) });
        y += e.up ? off.up : off.down;
      });
    });
    s.slots.forEach((pile, i) => {
      pile.forEach((id, k) => set(id, g.slots[i].x, g.slots[i].y, 300 + k, true, { showAns: k > 0 }));
    });
    if (s.cell !== null) set(s.cell, g.cell.x, g.cell.y, 350, true);
    s.stock.forEach((id, k) => {
      const shift = Math.min(k, 3) * 0.6;
      set(id, g.stock.x - shift, g.stock.y - shift, 10 + k, false, { buried: k < s.stock.length - 3 });
    });
    const n = s.waste.length;
    s.waste.forEach((id, k) => {
      const t = Math.min(n - 1 - k, 2);
      set(id, g.waste.x + t * g.waste.dx, g.waste.y + t * g.waste.dy, 60 + k, true, { buried: n - 1 - k > 2 });
    });

    this.stockZone.textContent = s.stock.length ? '' : s.waste.length ? '↻' : '';
    s.slots.forEach((pile, i) => {
      const b = this.badges[i];
      if (pile.length) {
        const text = `${pile.length - 1}/${cardOf(s, pile[0]).need}`;
        if (b.textContent !== text && !b.classList.contains('empty')) {
          b.classList.remove('pop');
          void b.offsetWidth;
          b.classList.add('pop');
        }
        b.textContent = text;
        b.classList.remove('empty');
      } else {
        b.classList.add('empty');
      }
      this.slotZones[i].textContent = pile.length ? '' : '★';
    });
    this.cellZone.textContent = s.cell === null ? '+' : '';

    const goneSet = new Set(s.gone);
    for (const [id, el] of this.cardEls) {
      if (goneSet.has(id)) {
        if (!el.classList.contains('gone')) {
          if (instant) {
            el.classList.add('gone', 'hidden-done');
          } else {
            this.later(() => el.classList.add('gone'), 260);
            this.later(() => el.classList.add('hidden-done'), 1100);
          }
        }
        continue;
      }
      el.classList.remove('gone', 'hidden-done');
      const p = pos.get(id);
      if (!p) continue;
      const transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      const moved = el.style.transform !== transform;
      el.classList.toggle('instant', instant);
      el.classList.toggle('up', p.up);
      el.classList.toggle('show-ans', !!p.showAns);
      el.classList.toggle('buried', !!p.buried);
      el.style.transform = transform;
      if (moved && !instant) {
        // Во время полёта карта поверх остальных.
        el.style.zIndex = 800 + p.z;
        this.later(() => { el.style.zIndex = p.z; }, 300);
      } else {
        el.style.zIndex = p.z;
      }
    }
    if (instant) requestAnimationFrame(() => this.cardEls.forEach((el) => el.classList.remove('instant')));
    this.tools.querySelector('[data-action="undo"]').disabled = this.history.length === 0;
    this.positions = pos;
  }

  later(fn, ms) {
    const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms);
    this.timers.add(t);
  }

  clearTimers() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
  }

  // ---------- Выделение и подсказки ----------

  select(ids) {
    this.clearSelection();
    this.selection = ids;
    ids.forEach((id) => this.cardEls.get(id).classList.add('sel'));
  }

  clearSelection() {
    if (this.selection) this.selection.forEach((id) => this.cardEls.get(id)?.classList.remove('sel'));
    this.selection = null;
  }

  flash(el, cls, ms = 1900) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    this.later(() => el.classList.remove(cls), ms);
  }

  targetEl(target) {
    const s = this.state;
    if (target.zone === 'col') {
      const col = s.cols[target.index];
      return col.length ? this.cardEls.get(col[col.length - 1].id) : this.colZones[target.index];
    }
    if (target.zone === 'slot') {
      const pile = s.slots[target.index];
      return pile.length ? this.cardEls.get(pile[pile.length - 1]) : this.slotZones[target.index];
    }
    if (target.zone === 'cell') return s.cell !== null ? this.cardEls.get(s.cell) : this.cellZone;
    return null;
  }

  hint() {
    if (this.state.won) return;
    this.clearSelection();
    const h = findHint(this.state);
    if (!h) {
      this.cb.toast('Ходов нет — отмените ход или начните заново');
      return;
    }
    this.state.hints++;
    play('hint');
    if (h.draw) {
      const top = this.state.stock[this.state.stock.length - 1];
      this.flash(top !== undefined ? this.cardEls.get(top) : this.stockZone, 'hint');
      this.cb.toast(this.state.stock.length ? 'Откройте карту из колоды' : 'Переверните колоду');
    } else {
      h.ids.forEach((id) => this.flash(this.cardEls.get(id), 'hint'));
      this.flash(this.targetEl(h.target), 'hint');
    }
    this.changed();
  }

  // ---------- Ходы ----------

  snapshot() {
    const { cards, ...rest } = this.state;
    return JSON.stringify(rest);
  }

  pushHistory() {
    this.history.push(this.snapshot());
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  undo() {
    if (!this.history.length || this.state.won) return;
    this.clearSelection();
    const cur = this.state;
    const prev = JSON.parse(this.history.pop());
    this.state = Object.assign(prev, {
      cards: cur.cards,
      mistakes: cur.mistakes,
      hints: cur.hints,
      time: cur.time,
      moves: cur.moves + 1,
    });
    play('draw');
    this.render();
    this.changed();
  }

  doDraw() {
    this.clearSelection();
    const before = this.snapshot();
    if (!draw(this.state)) return;
    this.history.push(before);
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
    play('draw');
    this.render();
    this.changed();
  }

  tryMove(ids, target) {
    const s = this.state;
    const res = checkDrop(s, ids, target);
    if (res.ok) {
      this.pushHistory();
      const events = applyMove(s, ids, target);
      let completed = false;
      for (const ev of events) {
        if (ev.type === 'complete') {
          completed = true;
          const p = this.g.slots[ev.index];
          ev.ids.forEach((id, k) => {
            const el = this.cardEls.get(id);
            el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
            el.style.zIndex = 900 + k;
            el.classList.add('up');
          });
        }
      }
      play(completed ? 'complete' : 'place');
      this.render();
      this.changed();
      if (s.won) {
        this.later(() => this.cb.onWin(s), 900);
      }
      return true;
    }
    if (!res.same) {
      if (res.math) {
        s.mistakes++;
        play('error');
        ids.forEach((id) => this.flash(this.cardEls.get(id), 'shake', 450));
        this.flash(this.targetEl(target), 'flash-bad', 600);
        this.cb.onMistake();
        this.changed();
      } else {
        const lead = cardOf(s, ids[0]);
        if (target.zone === 'slot' && lead.kind !== 'answer') this.cb.toast('Сначала положите в слот карту-ответ ★');
        else if (target.zone === 'slot') this.cb.toast('Этот слот уже занят другим ответом');
        else if (target.zone === 'col' && lead.kind === 'answer') this.cb.toast('Ответ кладут в слот ★ или в пустую колонку');
        else if (target.zone === 'cell') this.cb.toast(ids.length > 1 ? 'В ячейку помещается одна карта' : 'Ячейка занята');
      }
    }
    this.render();
    return false;
  }

  changed() {
    this.cb.onChange(this.state, this.history);
  }

  // ---------- Ввод ----------

  zoneTarget(loc) {
    if (loc.zone === 'col') return { zone: 'col', index: loc.index };
    if (loc.zone === 'slot') return { zone: 'slot', index: loc.index };
    if (loc.zone === 'cell') return { zone: 'cell' };
    return null;
  }

  onPointerDown(e) {
    if (!this.state || this.state.won || this.drag) return;
    const cardEl = e.target.closest('.card');
    const zoneEl = e.target.closest('.zone');
    if (!cardEl && !zoneEl) {
      if (!e.target.closest('.tools')) this.clearSelection();
      return;
    }
    e.preventDefault();
    const id = cardEl ? Number(cardEl.dataset.id) : null;
    const group = id !== null ? movableGroup(this.state, id) : null;
    this.drag = {
      pointerId: e.pointerId,
      id,
      zoneEl,
      group,
      x0: e.clientX,
      y0: e.clientY,
      moving: false,
    };
  }

  onPointerMove(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    e.preventDefault();
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.moving) {
      if (!d.group || Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      d.moving = true;
      this.clearSelection();
      play('pick');
      d.base = d.group.map((id) => this.positions.get(id));
      d.group.forEach((id, k) => {
        const el = this.cardEls.get(id);
        el.classList.add('drag');
        el.style.zIndex = 2000 + k;
      });
    }
    d.dx = dx;
    d.dy = dy;
    d.group.forEach((id, k) => {
      const p = d.base[k];
      this.cardEls.get(id).style.transform = `translate3d(${p.x + dx}px, ${p.y + dy}px, 0)`;
    });
  }

  onPointerUp(e, cancelled = false) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    this.drag = null;
    if (d.moving) {
      d.group.forEach((id) => this.cardEls.get(id).classList.remove('drag'));
      const target = cancelled ? null : this.dropTarget(d);
      if (target) this.tryMove(d.group, target);
      else this.render();
      return;
    }
    if (cancelled) return;
    if (d.id !== null) this.onTapCard(d.id);
    else this.onTapZone(d.zoneEl);
  }

  dropTarget(d) {
    const g = this.g;
    const p = d.base[0];
    const r = { x: p.x + d.dx, y: p.y + d.dy, w: g.cw, h: g.ch };
    const overlap = (z) => {
      const w = Math.min(r.x + r.w, z.x + z.w) - Math.max(r.x, z.x);
      const h = Math.min(r.y + r.h, z.y + z.h) - Math.max(r.y, z.y);
      return w > 0 && h > 0 ? w * h : 0;
    };
    const zones = [];
    g.slots.forEach((z, i) => zones.push([{ zone: 'slot', index: i }, { ...z, w: g.cw, h: g.ch }]));
    zones.push([{ zone: 'cell' }, { ...g.cell, w: g.cw, h: g.ch }]);
    g.cols.forEach((z, i) => zones.push([{ zone: 'col', index: i }, { ...z, w: g.cw, h: g.tabBottom - z.y }]));
    let best = null;
    let bestArea = g.cw * g.ch * 0.08;
    for (const [target, rect] of zones) {
      const a = overlap(rect);
      if (a > bestArea) { best = target; bestArea = a; }
    }
    return best;
  }

  onTapCard(id) {
    const s = this.state;
    const loc = locate(s, id);
    if (loc.zone === 'stock') { this.doDraw(); return; }
    if (this.selection) {
      if (this.selection.includes(id)) { this.clearSelection(); return; }
      const target = this.zoneTarget(loc);
      const reselect = !target || (target.zone === 'cell' && s.cell !== null);
      if (!reselect) {
        const sel = this.selection;
        this.clearSelection();
        this.tryMove(sel, target);
        return;
      }
    }
    const group = movableGroup(s, id);
    if (group) {
      this.select(group);
      play('pick');
    } else {
      this.clearSelection();
    }
  }

  onTapZone(zoneEl) {
    const { zone, index } = zoneEl.dataset;
    if (zone === 'stock') { this.doDraw(); return; }
    if (!this.selection) return;
    const sel = this.selection;
    this.clearSelection();
    this.tryMove(sel, { zone, index: index !== undefined ? Number(index) : undefined });
  }
}
