// Планировщик домов. Подключение: import { mountPlanner } from '…/src/main.js'; mountPlanner(document.querySelector('#planner'))
import { findOpening, moveTo, nudge, positionOf, turn } from './arrange.js';
import { loadConfig, option } from './config.js';
import { areaOf, buildLayout } from './layout.js';
import { planFrame, planHandles, planSvg } from './plan2d.js';
import { makePricing } from './pricing.js';
import { availability, blockedReason, decode, defaults, encode, isActive, normalize } from './state.js';
import { swatch } from './textures.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (t, vars) => t.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
const icon = (d, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  save: icon('<path d="M6 3h12v18l-6-4.5L6 21z"/>'),
  down: icon('<path d="m5 9 7 7 7-7"/>', 18),
  left: icon('<path d="M4 4v5h5"/><path d="M4.6 9A8.5 8.5 0 1 1 3.6 14"/>'),
  right: icon('<path d="M20 4v5h-5"/><path d="M19.4 9a8.5 8.5 0 1 0 1 5"/>'),
  undo: icon('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  reset: icon('<path d="M4 4h7v9H4zM15 4h5v5h-5zM15 13h5v7h-5zM4 17h7v3H4z"/>'),
};

export async function mountPlanner(host, options = {}) {
  host.classList.add('hp');
  try {
    const config = await loadConfig(options.root);
    return new Planner(host, config);
  } catch (e) {
    console.error(e);
    host.innerHTML = '<p class="hp-fatal">The planner could not be loaded. Please reload the page.</p>';
    return null;
  }
}

const targetExists = (layout, id) => !!id && !!positionOf(layout, id);

/** Контур предмета там, куда его тянут, — если встать туда нельзя. */
function ghostOf(layout, id, want) {
  const f = layout.furniture.find((q) => q.id === id);
  if (!f) return null;
  const c = positionOf(layout, id);
  const [dx, dz] = [want.x - c.x, want.z - c.z];
  return Math.hypot(dx, dz) < 0.15 ? null : { x0: f.x0 + dx, x1: f.x1 + dx, z0: f.z0 + dz, z1: f.z1 + dz };
}

class Planner {
  constructor(host, { catalog, prices, app, texts }) {
    Object.assign(this, { host, catalog, app, t: texts });
    this.pricing = makePricing(prices);
    this.step = catalog.steps[0].id;
    this.view = 'outside';
    this.no3d = false;
    this.open = new Set(catalog.steps.map((s) => s.groups[0]));
    this.customer = {};
    this.history = []; // прежние расстановки для Undo
    this.selected = null;
    this.restore();
    this.renderFrame();
    this.apply();
    this.load3d();
  }

  // --- Состояние ---

  restore() {
    const hash = new URLSearchParams(location.hash.slice(1)).get('plan');
    let input = null;
    if (hash) {
      input = decode(hash);
      this.notice = input ? null : { text: this.t.badLink };
      history.replaceState(null, '', location.pathname + location.search);
    } else {
      try {
        const saved = JSON.parse(localStorage.getItem(this.app.storageKey));
        if (saved?.state) {
          input = saved.state;
          if (this.catalog.steps.some((s) => s.id === saved.step)) this.step = saved.step;
          this.notice = { text: this.t.carryOn, startOver: true };
        }
      } catch { /* хранилище недоступно или испорчено — начинаем с нуля */ }
    }
    this.state = normalize({ ...defaults(this.catalog), ...input }, this.catalog).state;
    this.view = this.stepInfo().view?.[0] ?? 'outside';
  }

  persist() {
    try {
      localStorage.setItem(this.app.storageKey, JSON.stringify({ state: this.state, step: this.step }));
    } catch { /* приватный режим: просто не запоминаем */ }
  }

  set(group, value) {
    const { state, removed, changed, reset } = normalize({ ...this.state, [group]: value }, this.catalog);
    this.state = state;
    this.history = [];
    const views = this.catalog.groups[group].view ?? this.stepInfo().view;
    if (views && !views.includes(this.view)) this.view = views[0];
    const notes = [];
    if (changed.length) notes.push(fill(this.t.changed, { items: changed.join(', ') }));
    if (removed.length) notes.push(fill(this.t.removed, { items: [...new Set(removed)].join(', ') }));
    if (reset) notes.push(this.t.edit.rearranged);
    this.toast(notes.join(' '));
    this.persist();
    this.apply();
  }

  startOver() {
    try { localStorage.removeItem(this.app.storageKey); } catch { /* нечего удалять */ }
    this.state = normalize(defaults(this.catalog), this.catalog).state;
    this.notice = null;
    this.history = [];
    this.selected = null;
    this.goTo(this.catalog.steps[0].id);
    this.view3d?.resetCamera();
  }

  goTo(step) {
    this.step = step;
    const views = this.stepInfo().view;
    if (views && !views.includes(this.view)) this.view = views[0];
    this.persist();
    this.apply();
    this.el.panel.scrollTop = 0;
  }

  stepInfo() {
    return this.catalog.steps.find((s) => s.id === this.step);
  }

  link() {
    return `${location.origin}${location.pathname}${location.search}#plan=${encode(this.state, this.catalog)}`;
  }

  // --- Каркас ---

  renderFrame() {
    const { t } = this;
    this.host.innerHTML = `
<div class="hp-app">
  <section class="hp-stage" aria-label="${esc(t.views.outside)} / ${esc(t.views.plan)}">
    <div class="hp-3d"></div>
    <div class="hp-plan" hidden><div class="hp-sheet"></div><div class="hp-grips"></div></div>
    <div class="hp-views" role="group">
      ${Object.entries(t.views).map(([id, name]) => `<button type="button" data-view="${id}">${esc(name)}</button>`).join('')}
    </div>
    <button type="button" class="hp-save" data-act="save" aria-label="${esc(t.savePlan)}">${ICONS.save}<span>${esc(t.savePlan)}</span></button>
    <p class="hp-hint">${esc(t.dragToTurn)}</p>
    <div class="hp-turn">
      <button type="button" data-turn="-1" aria-label="${esc(t.turnLeft)}" title="${esc(t.turnLeft)}">${ICONS.left}</button>
      <button type="button" data-turn="1" aria-label="${esc(t.turnRight)}" title="${esc(t.turnRight)}">${ICONS.right}</button>
    </div>
    <div class="hp-edit" hidden>
      <p>${esc(t.edit.hint)}</p>
      ${['turn', 'undo', 'reset'].map((k) => `<button type="button" data-act="${k}Item" aria-label="${esc(t.edit[k])}" title="${esc(t.edit[k])}">${ICONS[k === 'turn' ? 'right' : k]}<span>${esc(t.edit[k])}</span></button>`).join('')}
    </div>
    <div class="hp-toast" role="status"></div>
  </section>
  <section class="hp-side">
    <nav class="hp-steps">${this.catalog.steps.map((s) => `<button type="button" data-step="${s.id}">${esc(s.title)}</button>`).join('')}</nav>
    <div class="hp-panel" tabindex="-1"></div>
    <footer class="hp-foot">
      <p class="hp-price"><strong aria-live="polite"></strong><small>${esc(t.inclVat)}</small></p>
      <button type="button" class="hp-btn" data-act="back">${esc(t.back)}</button>
      <button type="button" class="hp-btn hp-main" data-act="next">${esc(t.next)}</button>
    </footer>
  </section>
  <dialog class="hp-dialog" aria-label="${esc(t.save.title)}">
    <h2>${esc(t.save.title)}</h2>
    <p>${esc(t.save.text)}</p>
    <input type="text" readonly aria-label="${esc(t.save.copy)}">
    <p class="hp-dialog-note" role="status"></p>
    <div><button type="button" class="hp-btn" data-act="close">${esc(t.close)}</button><button type="button" class="hp-btn hp-main" data-act="copy">${esc(t.save.copy)}</button></div>
  </dialog>
</div>`;
    const q = (s) => this.host.querySelector(s);
    this.el = {
      three: q('.hp-3d'), plan: q('.hp-plan'), sheet: q('.hp-sheet'), grips: q('.hp-grips'), edit: q('.hp-edit'), hint: q('.hp-hint'), turn: q('.hp-turn'), toast: q('.hp-toast'), steps: q('.hp-steps'),
      panel: q('.hp-panel'), price: q('.hp-price strong'), back: q('[data-act=back]'), next: q('[data-act=next]'), dialog: q('.hp-dialog'),
    };
    this.host.addEventListener('click', (e) => this.onClick(e));
    this.host.addEventListener('change', (e) => this.onChange(e));
    this.host.addEventListener('submit', (e) => this.onSubmit(e));
    this.host.addEventListener('input', (e) => {
      if (e.target.closest('.hp-form')) this.customer[e.target.name] = e.target.value;
    });
    this.bindPlan();
    new ResizeObserver(() => this.view === 'plan' && this.drawPlan()).observe(q('.hp-stage'));
  }

  async load3d() {
    try {
      const { View3D } = await import('./view3d.js');
      this.view3d = new View3D(this.el.three, { onTurned: () => this.el.hint.classList.add('hp-off') });
      this.draw();
    } catch (e) {
      // Нет WebGL — остаётся чертёж
      console.error(e);
      this.no3d = true;
      this.draw();
      this.toast(this.t.no3d);
    }
  }

  // --- События ---

  onClick(e) {
    const b = e.target.closest('button, a[data-act]');
    if (!b || !this.host.contains(b)) return;
    const { view, step, turn, toggle, act } = b.dataset;
    if (view) {
      this.view = view;
      this.draw();
    } else if (step) this.goTo(step);
    else if (turn) this.view3d?.turn(Number(turn));
    else if (toggle) {
      if (!this.open.delete(toggle)) this.open.add(toggle);
      this.renderPanel();
    } else if (act) this[`on_${act}`]?.();
  }

  onChange(e) {
    const { group } = e.target.dataset;
    if (!group) return;
    if (this.catalog.groups[group].multi) {
      const picked = new Set(this.state[group]);
      if (e.target.checked) picked.add(e.target.value);
      else picked.delete(e.target.value);
      this.set(group, [...picked]);
    } else this.set(group, e.target.value);
  }

  shift(d) {
    const { steps } = this.catalog;
    const i = steps.findIndex((s) => s.id === this.step) + d;
    if (steps[i]) this.goTo(steps[i].id);
  }

  on_back() { this.shift(-1); }

  on_next() { this.shift(1); }

  on_startOver() { this.startOver(); }

  on_print() { window.print(); }

  on_close() { this.el.dialog.close(); }

  on_save() {
    this.persist();
    const { dialog } = this.el;
    dialog.querySelector('input').value = this.link();
    dialog.querySelector('.hp-dialog-note').textContent = '';
    dialog.showModal();
  }

  async on_copy() {
    const { dialog } = this.el;
    const input = dialog.querySelector('input');
    const note = dialog.querySelector('.hp-dialog-note');
    try {
      await navigator.clipboard.writeText(input.value);
      note.textContent = this.t.save.copied;
    } catch {
      input.select();
      note.textContent = this.t.save.copyManually;
    }
  }

  async onSubmit(e) {
    e.preventDefault();
    const { endpoint, email } = this.app.quote;
    const t = this.t.quote;
    const say = (text, bad) => {
      this.sendNote = { text, bad };
      const p = this.host.querySelector('.hp-form-note');
      if (p) Object.assign(p, { textContent: text, className: `hp-form-note${bad ? ' hp-bad' : ''}` });
    };
    const quote = this.pricing.quote(this.state, this.catalog, this.layout.qty);
    const customer = Object.fromEntries(new FormData(e.target));
    if (!endpoint && !email) return say(t.notSetUp, true);
    if (!endpoint) {
      const body = [
        ...quote.lines.filter((l) => !l.empty).map((l) => `${l.title}: ${l.name}`),
        '', `${t.total}: ${this.pricing.format(quote.total)}`, this.link(), '', customer.message, customer.name, customer.phone,
      ].join('\n');
      location.href = `mailto:${email}?subject=${encodeURIComponent(t.formTitle)}&body=${encodeURIComponent(body)}`;
      return say(t.mailOpened);
    }
    const button = e.target.querySelector('[type=submit]');
    button.disabled = true;
    say(t.sending);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer, plan: this.state, link: this.link(), quote }),
      });
      // Одного кода 200 мало: при неверном адресе сайт может отдать обычную страницу, и заявка потеряется
      const answer = await res.json().catch(() => null);
      if (!res.ok || answer?.ok !== true) throw new Error(`Заявка не принята: HTTP ${res.status}`);
      say(t.sent);
    } catch (err) {
      console.error(err);
      say(t.failed, true);
      button.disabled = false;
    }
  }

  // --- Отрисовка ---

  apply() {
    this.layout = buildLayout(this.state, this.catalog);
    this.sendNote = null;
    this.renderPanel();
    this.draw();
  }

  draw() {
    const plan = this.view === 'plan' || this.no3d; // именно boolean: toggle(…, undefined) переключал бы класс
    this.host.querySelectorAll('[data-view]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.view === (this.no3d ? 'plan' : this.view)));
      b.disabled = this.no3d && b.dataset.view !== 'plan';
    });
    this.el.plan.hidden = !plan;
    this.el.three.classList.toggle('hp-off', plan);
    this.el.hint.hidden = plan;
    this.el.turn.hidden = plan;
    this.el.edit.hidden = !plan;
    if (plan) this.drawPlan();
    else this.view3d?.show(this.state, this.layout, this.catalog, this.view);
  }

  drawPlan() {
    const { clientWidth: width, clientHeight: height } = this.host.querySelector('.hp-stage');
    if (!width || !height) return;
    const small = width < 560;
    const pad = small ? { top: 58, right: 14, bottom: 58, left: 10 } : { top: 84, right: 40, bottom: 76, left: 28 };
    const { drag } = this;
    const layout = drag?.layout ?? this.layout;
    if (!targetExists(layout, this.selected)) this.selected = null;
    this.planView = { width, height, pad };
    this.el.sheet.innerHTML = planSvg(layout, this.t, (a) => `${a.toFixed(1)} m²`, { ...this.planView, selected: this.selected, ghost: drag?.ghost, labelsFrom: this.layout });
    if (!drag) {
      const focused = this.el.grips.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      this.el.grips.innerHTML = planHandles(layout, this.t, this.planView, this.selected);
      if (focused) this.grip(focused)?.focus({ preventScroll: true });
    }
    this.renderEdit(layout);
  }

  // --- Перестановка на чертеже ---

  grip(id) {
    return this.el.grips.querySelector(`[data-id="${CSS.escape(id)}"]`);
  }

  renderEdit(layout) {
    const { edit } = this.el;
    const opening = this.selected && findOpening(layout, this.selected)?.opening;
    const item = this.selected && layout.furniture.find((f) => f.id === this.selected);
    edit.querySelector('p').textContent = this.selected ? this.t.items[opening?.kind ?? item.type] : this.t.edit.hint;
    edit.querySelector('p').classList.toggle('hp-picked', !!this.selected);
    edit.querySelector('[data-act=turnItem]').disabled = !this.selected || opening?.kind === 'window';
    edit.querySelector('[data-act=undoItem]').disabled = !this.history.length;
    edit.querySelector('[data-act=resetItem]').disabled = this.state.arrange?.house !== this.layout.houseKey;
  }

  bindPlan() {
    const { plan } = this.el;
    const at = (e) => {
      const box = plan.getBoundingClientRect();
      const { s, ox, oy } = planFrame(this.layout, this.planView);
      return { x: (e.clientX - box.left - ox) / s, z: (e.clientY - box.top - oy) / s };
    };
    const finish = (keep) => {
      const { drag } = this;
      if (!drag) return;
      this.drag = null;
      plan.classList.remove('hp-dragging');
      if (keep && drag.arrange) this.arrange(drag.arrange);
      else this.drawPlan();
    };
    plan.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button || this.drag) return;
      this.selected = e.target.closest('[data-id]')?.dataset.id ?? null;
      if (this.selected) {
        const c = positionOf(this.layout, this.selected);
        const p = at(e);
        this.drag = { id: this.selected, pointer: e.pointerId, from: [e.clientX, e.clientY], dx: c.x - p.x, dz: c.z - p.z };
        plan.setPointerCapture(e.pointerId);
      }
      this.drawPlan();
    });
    plan.addEventListener('pointermove', (e) => {
      const { drag } = this;
      if (!drag || e.pointerId !== drag.pointer) return;
      // Пока указатель почти не сдвинулся — это нажатие, а не перетаскивание
      if (!drag.on && Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 5) return;
      drag.on = true;
      plan.classList.add('hp-dragging');
      const p = at(e);
      const want = { x: p.x + drag.dx, z: p.z + drag.dz };
      const next = moveTo(this.layout, drag.id, want, { snap: 0.08 });
      if (!next) return;
      drag.arrange = next;
      drag.layout = buildLayout({ ...this.state, arrange: next }, this.catalog);
      drag.ghost = ghostOf(drag.layout, drag.id, want);
      this.drawPlan();
    });
    plan.addEventListener('pointerup', (e) => e.pointerId === this.drag?.pointer && finish(true));
    plan.addEventListener('pointercancel', () => finish(false));
    plan.addEventListener('lostpointercapture', () => finish(false));
    plan.addEventListener('focusin', (e) => {
      const id = e.target.dataset.id;
      if (!id || id === this.selected || this.drag) return;
      this.selected = id;
      this.drawPlan();
    });
    plan.addEventListener('keydown', (e) => {
      const { id } = e.target.dataset;
      if (e.key === 'Escape' && this.drag) return finish(false);
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!id || this.drag || e.ctrlKey || e.metaKey || e.altKey) return;
      if (step) {
        e.preventDefault();
        const next = nudge(this.layout, id, ...step);
        if (next) this.arrange(next);
      } else if (['Enter', ' ', 'r', 'R'].includes(e.key)) {
        e.preventDefault();
        if (findOpening(this.layout, id)?.opening.kind !== 'window') this.on_turnItem();
      }
    });
  }

  arrange(next) {
    this.history.push(this.state);
    this.state = { ...this.state, arrange: next };
    this.persist();
    this.apply();
  }

  on_turnItem() {
    const next = this.selected && turn(this.layout, this.selected);
    if (next) this.arrange(next);
    else this.toast(this.t.edit.noTurn);
  }

  on_undoItem() {
    if (!this.history.length) return;
    this.state = this.history.pop();
    this.persist();
    this.apply();
  }

  on_resetItem() {
    this.history.push(this.state);
    const { state, removed } = normalize({ ...this.state, arrange: undefined }, this.catalog);
    this.state = state;
    this.selected = null;
    if (removed.length) this.toast(fill(this.t.removed, { items: [...new Set(removed)].join(', ') }));
    this.persist();
    this.apply();
  }

  toast(text) {
    clearTimeout(this.toastTimer);
    this.el.toast.textContent = text;
    this.el.toast.classList.toggle('hp-on', !!text);
    if (text) this.toastTimer = setTimeout(() => this.el.toast.classList.remove('hp-on'), 7000);
  }

  renderPanel() {
    const { panel, price, steps, back, next } = this.el;
    const active = this.host.contains(document.activeElement) ? document.activeElement.dataset?.key : null;
    const top = panel.scrollTop;
    const step = this.stepInfo();
    const notice = this.notice
      ? `<div class="hp-notice"><p>${esc(this.notice.text)}</p>${this.notice.startOver ? `<button type="button" class="hp-link" data-act="startOver">${esc(this.t.startOver)}</button>` : ''}</div>` : '';
    panel.innerHTML = notice + (step.id === 'quote' ? this.quoteHtml() : step.groups.filter((g) => isActive(this.catalog, g, this.state)).map((g) => this.groupHtml(g)).join(''));
    panel.scrollTop = top;
    if (active) panel.querySelector(`[data-key="${active}"]`)?.focus({ preventScroll: true });

    const total = this.pricing.quote(this.state, this.catalog, this.layout.qty).total;
    price.textContent = this.pricing.format(total);
    steps.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.step === step.id;
      if (on) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
      if (on) steps.scrollTo({ left: b.offsetLeft - (steps.clientWidth - b.offsetWidth) / 2, behavior: 'auto' });
    });
    back.hidden = step === this.catalog.steps[0];
    next.hidden = step === this.catalog.steps[this.catalog.steps.length - 1];
  }

  groupHtml(id) {
    const g = this.catalog.groups[id];
    const value = this.state[id];
    const open = this.open.has(id);
    const summary = g.multi
      ? (value.length ? fill(this.t.pcs, { n: value.length }) : this.t.nothing)
      : option(this.catalog, id, value).name;
    return `<section class="hp-group">
<h2><button type="button" data-toggle="${id}" data-key="t-${id}" aria-expanded="${open}"><span>${esc(g.title)}</span><em>${esc(summary)}</em>${ICONS.down}</button></h2>
${open ? `<div class="hp-options${g.display === 'swatch' ? ' hp-swatches' : ''}" role="${g.multi ? 'group' : 'radiogroup'}" aria-label="${esc(g.title)}">${this.optionsHtml(id)}</div>` : ''}
</section>`;
  }

  optionsHtml(id) {
    const g = this.catalog.groups[id];
    const blocked = availability(this.catalog, id, this.state);
    // Опции, у которых не выполнено условие (не размер), не показываем вовсе
    const shown = g.options.filter((o) => !(o.requires && blockedReason(this.catalog, id, o, this.state)));
    return shown.map((o) => {
      const on = g.multi ? this.state[id].includes(o.id) : this.state[id] === o.id;
      const off = !!blocked[o.id];
      const spec = g.display === 'swatch' ? o.material ?? option(this.catalog, 'cladding', o.use ?? this.state.cladding).material : null;
      const price = off ? this.t[blocked[o.id]] : this.priceText(id, o);
      const notes = [o.note, id === 'size' ? this.sizeNote(o) : null].filter(Boolean).map((n) => `<small>${esc(n)}</small>`).join('');
      return `<label class="hp-card${off ? ' hp-disabled' : ''}">
<input type="${g.multi ? 'checkbox' : 'radio'}" name="hp-${id}" value="${o.id}" data-group="${id}" data-key="o-${id}-${o.id}"${on ? ' checked' : ''}${off || o.locked ? ' disabled' : ''}>
${spec ? `<span class="hp-swatch" style="background-image:url(${swatch(spec)})"></span>` : '<span class="hp-mark"></span>'}
<span class="hp-label"><b>${esc(o.name)}</b>${notes}<small>${esc(price)}</small></span></label>`;
    }).join('');
  }

  sizeNote(o) {
    const layout = o.layouts.includes(this.state.layout) ? this.state.layout : o.layouts[0];
    const l = buildLayout({ ...this.state, size: o.id, layout }, this.catalog);
    return fill(this.t.area, { outer: l.builtArea.toFixed(1), inner: l.rooms.reduce((s, r) => s + areaOf(r), 0).toFixed(1) });
  }

  priceText(group, o) {
    // Ставки за м² зависят от проекта, поэтому считаем объёмы так, будто опция уже выбрана
    const g = this.catalog.groups[group];
    const next = { ...this.state, [group]: g.multi ? [...new Set([...this.state[group], o.id])] : o.id };
    const p = this.pricing.optionPrice(group, o.id, buildLayout(next, this.catalog).qty);
    if (group === 'size') return this.pricing.format(p);
    if (!p) return [g.default].flat().includes(o.id) ? this.t.included : this.t.noExtraCost;
    return p > 0 ? `+${this.pricing.format(p)}` : `−${this.pricing.format(-p)}`;
  }

  quoteHtml() {
    const t = this.t.quote;
    const q = this.pricing.quote(this.state, this.catalog, this.layout.qty);
    const money = (v) => (v ? this.pricing.format(v) : this.t.included);
    const parts = this.catalog.steps.map((s) => {
      const lines = q.lines.filter((l) => l.step === s.id && !(l.empty && !l.price));
      if (!lines.length) return '';
      return `<tbody><tr><th colspan="2" scope="rowgroup">${esc(s.title)}</th></tr>${lines.map((l) => `<tr><td><span>${esc(l.title)}</span> ${esc(l.name)}</td><td>${esc(money(l.price))}</td></tr>`).join('')}</tbody>`;
    }).join('');
    const field = (name, label, type, extra = '') => `<label>${esc(label)}<input name="${name}" type="${type}" data-key="f-${name}" value="${esc(this.customer[name] ?? '')}" ${extra}></label>`;
    return `<div class="hp-quote">
<h2>${esc(t.title)}</h2>
<table>${parts}<tfoot>
<tr><td>${esc(t.net)}</td><td>${esc(this.pricing.format(q.net))}</td></tr>
<tr><td>${esc(fill(t.vat, { rate: Math.round(q.vatRate * 1000) / 10 }))}</td><td>${esc(this.pricing.format(q.vat))}</td></tr>
<tr class="hp-total"><td>${esc(t.total)}</td><td>${esc(this.pricing.format(q.total))}</td></tr></tfoot></table>
<p class="hp-small">${esc(t.note)}</p>
<p class="hp-tools"><button type="button" class="hp-btn" data-act="print">${esc(t.print)}</button><button type="button" class="hp-btn" data-act="save">${esc(this.t.savePlan)}</button></p>
<form class="hp-form"><h2>${esc(t.formTitle)}</h2>
${field('name', t.name, 'text', 'required autocomplete="name"')}
${field('email', t.email, 'email', 'required autocomplete="email"')}
${field('phone', t.phone, 'tel', 'autocomplete="tel"')}
<label>${esc(t.message)}<textarea name="message" rows="3" data-key="f-message">${esc(this.customer.message ?? '')}</textarea></label>
<button type="submit" class="hp-btn hp-main">${esc(t.send)}</button>
<p class="hp-form-note${this.sendNote?.bad ? ' hp-bad' : ''}" role="status">${esc(this.sendNote?.text ?? '')}</p></form></div>`;
  }
}
