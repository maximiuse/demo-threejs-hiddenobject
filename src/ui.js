import * as THREE from 'three';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (cls, text, on) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', on); return b; };
const SVG = 'http://www.w3.org/2000/svg';
const VIEWS = [['Спереди', [0, 0.02, 1]], ['3/4', [-0.62, 0.12, 0.78]], ['Сбоку', [-1, 0.03, 0.02]], ['Сзади', [0, 0.02, -1]]];
const FOCUS = [[null, 'Весь киборг'], ['head', 'Голова'], ['chest', 'Грудь'], ['armL', 'Киберрука'], ['armR', 'Правая рука']];
const LAYERS = [['skin', 'Кожа'], ['cloth', 'Одежда']], MODES = [['solid', 'видна'], ['ghost', 'рентген'], ['hidden', 'скрыта']];
const base = (id) => id.replace(/_[LR]$/, '');
const plural = (n) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'деталь' : a > 1 && a < 5 && (b < 12 || b > 14) ? 'детали' : 'деталей'; };

export function createUI(root, { stage, cyborg, invalidate, frame }) {
  const state = { explode: 0, focus: null, selected: null, labels: true, view: VIEWS[0][1] };
  root.replaceChildren();

  // ---------- focus tabs ----------
  const tabs = el('nav', 'tabs'); tabs.setAttribute('aria-label', 'Узлы');
  const tabButtons = FOCUS.map(([id, name]) => { const b = button('tab', name, () => setFocus(id)); tabs.append(b); return [id, b]; });

  // ---------- component list ----------
  const side = el('aside', 'list'); side.setAttribute('aria-label', 'Компоненты');
  const rows = new Map();
  function buildList() {
    side.replaceChildren(); rows.clear();
    for (const g of cyborg.groups) {
      const id = g.userData.id, parts = cyborg.components(id); if (!parts.length || (state.focus && state.focus !== id)) continue;
      side.append(el('h2', '', g.userData.ru));
      const ul = el('ul'); side.append(ul);
      const seen = new Map();
      for (const p of parts) { const b = base(p.userData.id); if (seen.has(b)) seen.get(b).push(p); else seen.set(b, [p]); }
      for (const [b, nodes] of seen) {
        const li = el('li'), name = button('name', nodes[0].userData.ru, () => select(state.selected === b ? null : b));
        name.addEventListener('pointerenter', () => { mark(b); }); name.addEventListener('pointerleave', () => { mark(state.selected); });
        const eye = button('eye', '', () => { const on = !cyborg.isVisible(nodes[0].userData.id); nodes.forEach((n) => cyborg.setVisible(n.userData.id, on)); sync(); invalidate(); });
        eye.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><circle cx="10" cy="10" r="2.4"/><path class="off" d="M3 17 17 3"/></svg>';
        if (nodes[0].userData.implant) li.classList.add('implant');
        li.append(name, eye); ul.append(li); rows.set(b, { li, name, eye, nodes });
      }
    }
  }
  const mark = (b) => { cyborg.highlight(b ? (rowNodes(b).map((n) => n.userData.id)) : null); invalidate(); };
  const rowNodes = (b) => { const out = []; for (const [id, n] of cyborg.nodes) if (n.userData.kind === 'component' && base(id) === b) out.push(n); return out; };

  // ---------- card of the selected component ----------
  const card = el('section', 'card'); card.hidden = true;
  function buildCard() {
    card.replaceChildren(); card.hidden = !state.selected; if (!state.selected) return;
    const nodes = rowNodes(state.selected), u = nodes[0].userData; let parts = 0; nodes[0].traverse((o) => { if (o.userData.kind === 'part') parts++; });
    card.append(el('h3', '', u.ru), el('p', 'en', u.en), el('p', 'meta', `${parts || 1} ${plural(parts || 1)}${nodes.length > 1 ? ', левый и правый узел' : ''}`));
    const l = el('label', 'range', 'Разобрать узел'), r = el('input'); Object.assign(r, { type: 'range', min: 0, max: 100, value: Math.round((cyborg.amountOf(nodes[0].userData.id) ?? state.explode) * 100) }); paint(r);
    r.addEventListener('input', () => { paint(r); nodes.forEach((n) => cyborg.setExplode(r.value / 100, n.userData.id)); invalidate(); });
    l.append(r); const acts = el('div', 'acts'), solo = cyborg.isolated?.includes?.(nodes[0].userData.id);
    acts.append(button('act', solo ? 'Показать всё' : 'Изолировать', () => { cyborg.isolate(solo ? state.focus : nodes.map((n) => n.userData.id)); mark(solo ? state.selected : null); buildCard(); invalidate(); go(); }), button('act', 'Закрыть', () => select(null)));
    card.append(l, acts);
  }
  function select(b) {
    if (Array.isArray(cyborg.isolated)) { cyborg.isolate(state.focus); go(); }
    state.selected = b; mark(b); buildCard(); sync(); rows.get(b)?.li.scrollIntoView({ block: 'nearest' });
  }

  // ---------- bottom bar ----------
  const bar = el('div', 'bar');
  const slide = el('label', 'range main', 'Разборка'), range = el('input'), out = el('output', '', '0%');
  Object.assign(range, { type: 'range', min: 0, max: 100, value: 0 });
  range.addEventListener('input', () => { state.explode = range.value / 100; cyborg.setExplode(state.explode); buildCard(); sync(); invalidate(); });
  range.addEventListener('change', () => go());
  slide.append(range, out);
  const views = el('div', 'seg'); views.setAttribute('role', 'group'); views.setAttribute('aria-label', 'Ракурс');
  for (const [n, d] of VIEWS) views.append(button('', n, () => { state.view = d; go(true); }));
  const layers = el('div', 'layers'), layerButtons = LAYERS.map(([id, n]) => { const b = button('layer', '', () => { const i = MODES.findIndex((m) => m[0] === cyborg.layerMode(id)); cyborg.setLayer(id, MODES[(i + 1) % 3][0]); sync(); invalidate(); }); layers.append(b); return [id, n, b]; });
  const labelsBtn = button('layer', '', () => { state.labels = !state.labels; sync(); invalidate(); }); layers.append(labelsBtn);
  bar.append(slide, views, layers);

  // ---------- callouts ----------
  const notes = el('div', 'notes'), lines = document.createElementNS(SVG, 'svg'); lines.setAttribute('class', 'lines'); lines.setAttribute('aria-hidden', 'true');
  let callouts = [];
  function buildCallouts() {
    notes.replaceChildren(); lines.replaceChildren(); callouts = [];
    if (!state.focus) return;
    const done = new Set();
    for (const n of cyborg.components(state.focus)) {
      const u = n.userData, b = base(u.id); if (done.has(b) || !u.implant && state.focus !== 'armR') continue; done.add(b);
      const box = new THREE.Box3(), t = new THREE.Box3(), inv = new THREE.Matrix4(); n.updateWorldMatrix(true, true); inv.copy(n.matrixWorld).invert();
      let big = null, vol = 0; n.traverse((o) => { if (!o.isMesh) return; const s = o.geometry.boundingBox.getSize(new THREE.Vector3()).length(); if (s > vol) { vol = s; big = o; } }); if (!big) continue;
      // anchor on the largest mesh, at the vertex closest to its centre, so that the dot always touches the part
      const c = big.geometry.boundingBox.getCenter(new THREE.Vector3()), p = big.geometry.attributes.position, v = new THREE.Vector3(), a = new THREE.Vector3(); let best = 1e9;
      for (let i = 0; i < p.count; i += Math.max(1, p.count >> 9)) { const d = v.fromBufferAttribute(p, i).distanceToSquared(c); if (d < best) { best = d; a.copy(v); } }
      const e = button('note', '', () => select(b)); e.append(el('b', '', u.ru), el('span', '', u.en)); notes.append(e);
      const l = document.createElementNS(SVG, 'path'), dot = document.createElementNS(SVG, 'circle'); dot.setAttribute('r', 3.2); lines.append(l, dot);
      callouts.push({ b, id: u.id, mesh: big, a, e, l, dot, s: new THREE.Vector3() });
    }
  }
  const v = new THREE.Vector3();
  function layoutCallouts() {
    const show = state.focus && state.labels && !Array.isArray(cyborg.isolated); notes.hidden = !show; lines.style.display = show ? '' : 'none'; if (!show) return;
    const W = innerWidth, H = innerHeight, L = side.getBoundingClientRect().right + 18, R = W - 18, top = 74, bottom = H - bar.offsetHeight - 40;
    if (R - L < 620) { notes.hidden = true; lines.style.display = 'none'; return; }
    const mid = (L + R) / 2, on = callouts.filter((c) => { const vis = cyborg.isVisible(c.id); c.e.hidden = !vis; c.l.style.display = c.dot.style.display = vis ? '' : 'none'; return vis; });
    for (const c of on) { v.copy(c.a).applyMatrix4(c.mesh.matrixWorld).project(stage.camera); c.s.set((v.x + 1) / 2 * W, (1 - v.y) / 2 * H, 0); }
    on.sort((a, b) => a.s.x - b.s.x); const half = Math.ceil(on.length / 2);
    [on.slice(0, half), on.slice(half)].forEach((col, right) => {
      col.sort((a, b) => a.s.y - b.s.y); for (const c of col) c.h ||= c.e.offsetHeight + 12; let y;
      const ys = col.map((c) => c.s.y - 18); // relax towards the anchors without overlaps
      for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], i ? ys[i - 1] + col[i - 1].h : right && !card.hidden ? card.getBoundingClientRect().bottom + 14 : top);
      for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], (i === ys.length - 1 ? bottom : ys[i + 1]) - col[i].h);
      col.forEach((c, i) => {
        const w = 190, x = right ? R - w : L; y = ys[i];
        c.e.classList.toggle('left', !right); c.e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; c.e.classList.toggle('on', state.selected === c.b);
        const sx = right ? x - 8 : x + w + 8, sy = y + 11, kx = sx + (right ? -22 : 22);
        c.l.setAttribute('d', `M${sx} ${sy}H${kx}L${c.s.x.toFixed(1)} ${c.s.y.toFixed(1)}`); c.dot.setAttribute('cx', c.s.x.toFixed(1)); c.dot.setAttribute('cy', c.s.y.toFixed(1));
      });
    });
  }

  // ---------- behaviour ----------
  const paint = (r) => r.style.setProperty('--p', `${r.value}%`);
  function sync() {
    for (const [id, b] of tabButtons) b.setAttribute('aria-pressed', String(state.focus === id));
    for (const [b, r] of rows) { const on = cyborg.isVisible(r.nodes[0].userData.id); r.li.classList.toggle('selected', state.selected === b); r.name.setAttribute('aria-pressed', String(state.selected === b)); r.li.classList.toggle('off', !on); r.eye.setAttribute('aria-label', `${on ? 'Скрыть' : 'Показать'}: ${r.nodes[0].userData.ru}`); }
    for (const [id, n, b] of layerButtons) { const m = cyborg.layerMode(id); b.textContent = `${n}: ${MODES.find((q) => q[0] === m)[1]}`; b.dataset.mode = m; }
    labelsBtn.textContent = `Подписи: ${state.labels ? 'есть' : 'нет'}`; labelsBtn.hidden = !state.focus; range.value = Math.round(state.explode * 100); paint(range); out.textContent = `${range.value}%`;
  }
  const inset = () => ({ left: side.offsetWidth ? side.getBoundingClientRect().right : 0, right: 0, top: 64, bottom: bar.offsetHeight + 24, note: state.focus && state.labels && innerWidth > 1000 ? 215 : 0 });
  const go = (keep) => frame({ dir: state.view, turn: !!keep, inset: inset() });
  function setFocus(id) {
    state.focus = id; state.selected = null; cyborg.highlight(null); cyborg.isolate(id);
    if (id && state.explode < 0.5) { state.explode = 1; } else if (!id) state.explode = 0;
    cyborg.setExplode(state.explode); buildList(); buildCard(); buildCallouts(); sync(); invalidate(); state.view = id ? VIEWS[1][1] : VIEWS[0][1]; if (id === 'armL') state.view = [0.45, 0.1, 0.9]; if (id === 'head') state.view = [0.62, 0.12, 0.78]; go(true);
  }
  function pick(node) { const c = cyborg.componentOf(node), b = c && base(c.userData.id); select(b === state.selected ? null : b); }

  root.append(lines, notes, tabs, side, card, bar); buildList(); sync();
  return { state, layoutCallouts, pick, go, setFocus, select };
}
