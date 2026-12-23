import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { Cyborg } from '../cyborg.js';
import { createWorld, particles } from './world.js';
import { Look, fx } from './look.js';
import { SERIES, INFO, KITS, PRESETS, NEONS, money } from './data.js';
import { toggleSound, blip } from './sound.js';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (t) => t * t * (3 - 2 * t), RAD = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, stacked = matchMedia('(max-width: 1000px), (max-aspect-ratio: 1/1)'), small = Math.min(screen.width, screen.height) < 700 || innerWidth < 700;
const canvas = $('#stage'), load = $('#load');

// ---------- interface that works without the model ----------
const ui = { lab: { skin: 'on', explode: 0, on: new Set(PRESETS[1].on), yaw: 0 }, booked: 0, glitch: 0, squeeze: false };
const pulse = (k = 1) => { if (!calm) ui.glitch = Math.max(ui.glitch, k); };

$('#sound').onclick = (e) => { const on = toggleSound(); e.currentTarget.textContent = `Звук: ${on ? 'вкл' : 'выкл'}`; e.currentTarget.setAttribute('aria-pressed', on); };
for (const s of $$('.series')) SERIES[s.dataset.group].forEach((it, i) => {
  const b = el('button', { type: 'button' }, el('span', { textContent: it.name }), el('span', { textContent: money(it.price) }));
  const li = el('li', {}, b, el('div', { className: 'more' }, el('div', {}, el('p', { textContent: it.text }), el('p', { textContent: it.spec })))); $('.parts', s).append(li);
  b.onclick = () => { const r = track.get(s.id); if (r) scrollTo({ top: r.y2 + ((i + 0.5) / SERIES[s.dataset.group].length) * (r.y3 - r.y2), behavior: calm ? 'auto' : 'smooth' }); };
  b.onpointerenter = () => { ui.peek = it.ids; blip(1200, 0.03); }; b.onpointerleave = () => { ui.peek = null; };
});
const NAMES = { hero: 'В начало', scan: 'Скан', head: 'Голова', chest: 'Грудь', arm: 'Рука', grip: 'Хват', lab: 'Конструктор', path: 'Операция', voices: 'Отзывы', book: 'Запись' };
for (const [id, name] of Object.entries(NAMES)) { const a = el('a', { href: `#${id}` }); a.setAttribute('aria-label', name); a.dataset.tip = name; $('.rail').append(a); }

// configurator
const kits = $('#kits'), presets = el('div', { className: 'presets' }); kits.append(presets);
for (const p of PRESETS) presets.append(el('button', { type: 'button', textContent: p.name, onclick: () => { ui.lab.on = new Set(p.on); pulse(0.9); blip(420, 0.2, 'sawtooth'); kitsChanged(); } }));
for (const k of KITS) { const i = el('input', { type: 'checkbox', id: `kit-${k.id}`, onchange: () => { i.checked ? ui.lab.on.add(k.id) : ui.lab.on.delete(k.id); pulse(0.45); blip(i.checked ? 990 : 500, 0.09); kitsChanged(); } }), l = el('label', { className: 'kit' }, i, k.name, el('span', { textContent: money(k.price) })); l.dataset.tip = `${k.tip} Нагрузка ${k.load}%.`; l.onpointerenter = () => { ui.peek = k.ids; }; l.onpointerleave = () => { ui.peek = null; }; kits.append(l); }
const sum = el('b'), nerve = el('span'), nerveBar = el('b'), nerveText = el('p');
kits.append(el('div', { className: 'total' }, 'Итого', sum), el('div', { className: 'nerve' }, el('div', {}, 'Нагрузка на нервы', nerve), el('div', { className: 'bar' }, nerveBar), nerveText), el('a', { className: 'btn', href: '#book', textContent: 'Записаться с комплектом' }));
$('.nerve', kits).dataset.tip = 'Сколько внимания мозга занимают импланты. До 60% вы ничего не заметите.';
function kitsChanged() {
  const on = KITS.filter((k) => ui.lab.on.has(k.id)), total = on.reduce((s, k) => s + k.price, 0), n = on.reduce((s, k) => s + k.load, 0);
  for (const k of KITS) $(`#kit-${k.id}`).checked = ui.lab.on.has(k.id);
  PRESETS.forEach((p, i) => presets.children[i].classList.toggle('on', p.on.length === on.length && p.on.every((id) => ui.lab.on.has(id))));
  sum.textContent = money(total); nerve.textContent = `${n}%`; nerveBar.style.width = `${n}%`; $('.nerve', kits).classList.toggle('hot', n > 85);
  nerveText.textContent = !n ? 'Пока вы полностью органический.' : n <= 60 ? 'Мозг справится и не заметит.' : n <= 85 ? 'Первую неделю возможны яркие сны.' : 'Опасная зона. Хирург захочет поговорить лично.';
  $('#order').textContent = total ? `В заявке: ${on.map((k) => k.name.toLowerCase()).join(', ')}. ${money(total)}` : 'Комплект пока пуст. Выберем вместе после скана.';
  ui.kitsDirty = true;
}
kitsChanged();
$$('#skin input').forEach((i) => { i.onchange = () => { ui.lab.skin = i.value; pulse(0.4); blip(700, 0.1); }; });
const range = $('#explode'), rangeOut = $('.slide output'); range.oninput = () => { ui.lab.explode = range.value / 100; rangeOut.textContent = `${range.value}%`; };
const neon = (hex) => { fx.uNeon.value.set(hex); document.documentElement.style.setProperty('--c', hex); };
NEONS.forEach(([name, hex], i) => { const r = el('input', { type: 'radio', name: 'neon', checked: !i, onchange: () => { neon(hex); pulse(0.7); wave(0.5, 0.5); blip(300 + i * 160, 0.2, 'triangle'); } }); r.setAttribute('aria-label', name); const s = el('span'); s.style.setProperty('--v', hex); const l = el('label', {}, r, s); l.dataset.tip = name; $('#neon').append(l); });
$('#reset').onclick = () => { range.value = 0; range.oninput(); spin.yaw = spin.pitch = spin.v = 0; $('#skin input').checked = true; ui.lab.skin = 'on'; };

// booking
$('#form').onsubmit = (e) => {
  e.preventDefault(); const who = $('#who'), name = who.value.trim();
  if (!name) { $('#error').textContent = 'Назовитесь как угодно, иначе мы не узнаем вас у двери.'; who.focus(); return; }
  const d = $('#done'); d.replaceChildren(el('b', { textContent: `${name}, место ваше` }), el('p', { textContent: `Ждём вас: ${$('#when').value.toLowerCase()}. Док 17, жёлтая вывеска. Тело слева уже собралось, осталось подставить ваше.`.replace('слева', stacked.matches ? 'выше' : 'справа') }), el('p', { textContent: 'Это демонстрация: данные никуда не отправлены.' }));
  $('#form').hidden = true; d.hidden = false; d.focus({ preventScroll: true }); ui.booked = 1; pulse(1); wave(0.7, 0.5); blip(220, 0.5, 'sawtooth');
};

// tooltips: one bubble for the page and for the body
const tip = $('#tip'); let tipFor = null;
const showTip = (nodes, x, y, owner) => { if (tipFor !== owner) { tip.replaceChildren(...nodes); tip.hidden = false; tipFor = owner; } const r = tip.getBoundingClientRect(); tip.style.transform = `translate(${clamp(x + 20, 12, innerWidth - r.width - 12)}px, ${y + 24 + r.height > innerHeight ? y - r.height - 16 : y + 24}px)`; };
const hideTip = () => { tip.hidden = true; tipFor = null; };
for (const t of $$('[data-tip]')) {
  t.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') showTip([t.dataset.tip], e.clientX, e.clientY, t); }); t.addEventListener('pointerleave', () => { if (tipFor === t) hideTip(); });
  t.addEventListener('focusin', () => { if (!t.matches(':focus-visible, :has(:focus-visible)')) return; const r = t.getBoundingClientRect(); showTip([t.dataset.tip], r.left, r.bottom - 12, t); }); t.addEventListener('focusout', () => { if (tipFor === t) hideTip(); });
}

// ---------- scroll choreography ----------
const track = new Map(); let keys = [], sectionY = [];
const BASE = { tx: 0, ty: 5.4, tz: 0, az: 0, el: 3, w: 11, h: 17, x0: 0.45, x1: 0.96, y0: 0.08, y1: 0.98, m0: 0.07, m1: 0.55, head: 1, torso: 1, jacket: 1, chest: 1, armL: 1, armR: 1, scan: 16, eh: 0, ec: 0, ea: 0, lens: 0, pts: 0, morph: 0, elbow: 0, scrim: 1, lab: 0 };
const ONLY = (g) => Object.fromEntries(['head', 'torso', 'jacket', 'chest', 'armL', 'armR'].map((k) => [k, k === g ? 1 : 0]));
const CHROME = { scan: -5 };
function choreograph(sizes) {
  const H = innerHeight, top = (id) => $(`#${id}`).getBoundingClientRect().top + scrollY, h = (id) => $(`#${id}`).offsetHeight; keys = []; track.clear();
  const at = (y, ...s) => keys.push({ y, s: Object.assign({}, BASE, ...s) });
  const hero = { ty: 7.2, h: 12.6, w: 10.4, az: -22, lens: 1, m0: 0.06, m1: 0.54 };
  at(0, hero); at(H * 0.25, hero);
  at(top('scan'), { ty: 5.2, h: 17.5, w: 11.4, az: 20, scan: 14 }); at(top('scan') + h('scan') - H * 1.05, { ty: 5.2, h: 17.5, w: 11.4, az: 205, ...CHROME, el: 6 });
  const series = (id, g, e, az, turn) => {
    const t = top(id), b = t + h(id), r = { y1: t, y2: t + H * 0.85, y3: b - H * 2, y4: b - H * 1.15 }; track.set(id, { ...r, g, e }); const s = sizes[g];
    at(r.y1, CHROME, ONLY(g), s.whole, { az }); at(r.y2, CHROME, ONLY(g), s.apart, { az: az + turn * 0.3, [e]: 1 }); at(r.y3, CHROME, ONLY(g), s.apart, { az: az + turn, [e]: 1 }); at(r.y4, CHROME, ONLY(g), s.whole, { az: az + turn * 1.15 });
  };
  series('head', 'head', 'eh', 360 + 28, -62); series('chest', 'chest', 'ec', 360 - 24, 60); series('arm', 'armL', 'ea', 360 + 62, -46);
  const grip = { ...CHROME, ...ONLY('armL'), ...sizes.grip, az: 360 + 34, el: 8, elbow: 1, m1: 0.5 };
  at(top('grip') - H * 0.1, grip); at(top('grip') + h('grip') - H * 1.1, grip, { az: 360 + 4 });
  const lab = { ty: 5, h: 18, w: 12, az: 360 - 16, x0: 0.2, x1: 0.72, y1: 0.93, lab: 1, scrim: 0.35, m0: 0.25, m1: 0.72 };
  at(top('lab') - H * 0.05, lab); at(top('lab') + h('lab') - H, lab);
  const storm = { ...ONLY(''), pts: 1, az: 360 - 40, scrim: 1 };
  at(top('path') + H * 0.2, storm); at(top('book') - H * 0.55, storm); at(top('book'), storm, { morph: 1, az: 360 + 14, m0: 0.05, m1: 0.5 }); at(top('book') + h('book'), storm, { morph: 1, az: 360 + 30, m0: 0.05, m1: 0.5 });
  keys.sort((a, b) => a.y - b.y); sectionY = Object.keys(NAMES).map((id) => [id, top(id)]);
}
const now = { ...BASE };
function sample(y) {
  let i = 0; while (i < keys.length - 2 && keys[i + 1].y <= y) i++;
  const a = keys[i], b = keys[i + 1], t = smooth(clamp((y - a.y) / Math.max(1, b.y - a.y))); for (const k in BASE) now[k] = mix(a.s[k], b.s[k], t); return now;
}

// ---------- pointer ----------
const ptr = { x: innerWidth * 0.7, y: innerHeight * 0.4, t: -1e9, free: false, down: null, touch: false }, spin = { yaw: 0, pitch: 0, v: 0 };
const isFree = (t) => !t?.closest?.('a, button, input, select, label, summary, .panel, .flat, footer, .top, .parts');
addEventListener('pointermove', (e) => {
  Object.assign(ptr, { x: e.clientX, y: e.clientY, t: performance.now(), free: isFree(e.target), touch: e.pointerType !== 'mouse' });
  if (!ptr.down) return; const dx = e.clientX - ptr.down.x, dy = e.clientY - ptr.down.y;
  if (!ptr.down.drag && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) { ptr.down.drag = true; document.body.style.cursor = 'grabbing'; hideTip(); }
  if (ptr.down.drag) { const k = ptr.touch ? 0.5 : 0.32; spin.yaw -= (e.clientX - ptr.down.lx) * k; spin.v = clamp(-(e.clientX - ptr.down.lx) * k * 30, -140, 140); if (!ptr.touch) spin.pitch = clamp(spin.pitch + (e.clientY - ptr.down.ly) * 0.12, -14, 34); } ptr.down.lx = e.clientX; ptr.down.ly = e.clientY;
});
addEventListener('pointerdown', (e) => { if (e.button || !isFree(e.target)) return; ptr.down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, drag: false }; Object.assign(ptr, { x: e.clientX, y: e.clientY, free: true, touch: e.pointerType !== 'mouse' }); });
const up = (e) => { if (ptr.down && !ptr.down.drag && e.type === 'pointerup') { wave(e.clientX / innerWidth, 1 - e.clientY / innerHeight); blip(640, 0.12, 'triangle'); ui.tap = performance.now(); } ptr.down = null; document.body.style.cursor = ''; };
addEventListener('pointerup', up); addEventListener('pointercancel', up); document.addEventListener('pointerleave', () => { ptr.free = false; hideTip(); });
addEventListener('selectstart', (e) => { if (ptr.down) e.preventDefault(); });
let wave = () => {};

const squeeze = $('#squeeze'), hold = (on) => () => { ui.squeeze = on; squeeze.classList.toggle('on', on); };
squeeze.addEventListener('pointerdown', hold(true)); for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, hold(false)); squeeze.addEventListener('contextmenu', (e) => e.preventDefault());
squeeze.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true)(); } }); squeeze.addEventListener('keyup', hold(false)); squeeze.addEventListener('blur', hold(false));

// ---------- body ----------
const RIG = { axis: new THREE.Vector3(0, 0, 1), fore: -125, twist: 0 };
const files = import.meta.glob('./model/*.glb', { query: '?url', import: 'default', eager: true });
async function bytes(url) { // the static build carries the model inside the page
  if (!url.startsWith('data:')) return (await fetch(url)).arrayBuffer();
  const s = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer;
}
async function start() {
  const world = createWorld(canvas, { small, calm }), { renderer, scene, camera, composer, grade } = world;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), urls = Object.values(files); let done = 0;
  const roots = await Promise.all(urls.map(async (u) => { const g = await loader.parseAsync(await bytes(u), ''); $('b', load).style.width = `${(++done / urls.length) * 100}%`; await new Promise((r) => setTimeout(r)); return g.scene; }));
  const cyborg = Cyborg.from(roots); scene.add(cyborg); cyborg.updateMatrixWorld(true);
  const look = new Look(cyborg), cloud = particles(look.meshes, small ? 26000 : 62000); scene.add(cloud);

  // framing of every group, whole and taken apart
  const box = (g) => { const b = new THREE.Box3(), t = new THREE.Box3(); cyborg.updateMatrixWorld(true); for (const m of look.meshes) if (m.group === g && !m.layer) b.union(t.copy(m.o.geometry.boundingBox).applyMatrix4(m.o.matrixWorld)); const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); return { tx: c.x, ty: c.y, tz: c.z, h: s.y * 1.04 + 0.4, w: Math.max(s.x, s.z * 0.9) * 1.06 }; };
  const sizes = {}; for (const g of ['head', 'chest', 'armL']) { sizes[g] = { whole: box(g) }; cyborg.setExplode(1, g); cyborg.update(0, true); sizes[g].apart = box(g); cyborg.setExplode(0); cyborg.update(0, true); }
  sizes.head.apart.h *= 1.1; sizes.head.apart.ty += 0.5; Object.assign(sizes.head.whole, { h: 7.4, w: 6.4, ty: sizes.head.whole.ty - 0.5 }); sizes.chest.whole.h *= 1.25;
  // labels are tied to the middle of a component
  const compBox = (id) => { const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of look.meshes) if (m.comp === id) b.union(t.copy(m.o.geometry.boundingBox).applyMatrix4(m.o.matrixWorld)); return b; }, middle = new Map(); cyborg.updateMatrixWorld(true);
  for (const [id] of INFO) { const n = cyborg.get(id); if (!n) continue; middle.set(id, n.worldToLocal(compBox(id).getCenter(new THREE.Vector3()))); }
  const anchor = (it, v) => { const id = it.ids[0], n = cyborg.get(id); return n.localToWorld(v.copy(middle.get(id))); };

  const tags = new Map(); for (const [g, list] of Object.entries(SERIES)) tags.set(g, list.map((it) => { const t = el('div', { className: 'tag', textContent: it.name }), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 3); $('#tags').append(t); $('#wires').append(p, c); return { it, t, p, c }; }));
  const showTags = (g, on) => { for (const { t, p, c } of tags.get(g)) t.style.display = p.style.display = c.style.display = on ? '' : 'none'; }; for (const g of tags.keys()) showTags(g, false);

  let width = 0; const layout = () => { world.resize(); choreograph(sizes); }; layout();
  addEventListener('resize', () => { if (stacked.matches && innerWidth === width) return; width = innerWidth; layout(); }); width = innerWidth; new ResizeObserver(() => choreograph(sizes)).observe($('main'));
  document.fonts?.ready.then(() => choreograph(sizes));
  wave = (x, y) => { if (!calm) grade.uniforms.uWave.value.set(x, y, 0, 1); };

  // rig
  const rest = (id) => { const n = cyborg.get(id); return n && { n, q: n.quaternion.clone() }; }, fore = rest('armL_fore'), hand = rest('armL_hand'), Z = new THREE.Vector3(0, 0, 1), Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  const fingers = ['index', 'middle', 'ring', 'pinky', 'thumb'].map((f, i) => [1, 2, 3].map((j) => ({ ...rest(`armL_${f}_${j}`), a: (f === 'thumb' ? [22, 34, 40] : [66 - i * 3, 72, 46])[j - 1], lag: i * 0.06 })));
  const pose = (bend) => { fore.n.quaternion.copy(fore.q).multiply(Q.setFromAxisAngle(RIG.axis, RIG.fore * bend * RAD)); hand.n.quaternion.copy(hand.q).multiply(Q.setFromAxisAngle(Y, RIG.twist * bend * RAD)); };
  const frameGrip = () => { pose(1); cyborg.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const m of look.meshes) { let o = m.o; while (o && o !== fore.n) o = o.parent; if (o) b.union(t.copy(m.o.geometry.boundingBox).applyMatrix4(m.o.matrixWorld)); } const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); sizes.grip = { tx: c.x, ty: c.y, tz: c.z, h: s.y * 1.25, w: Math.max(s.x, s.z) * 1.25 }; pose(0); }; frameGrip(); choreograph(sizes);
  let grip = 0, broke = false;

  // picking
  THREE.Mesh.prototype.raycast = acceleratedRaycast; const queue = look.meshes.map((m) => m.o.geometry), ray = new THREE.Raycaster(), m2 = new THREE.Vector2(); let lastPick = 0;
  function pick(lens) {
    if (queue.length || !ptr.free || ptr.down?.drag || now.pts > 0.4) return null;
    ray.setFromCamera(m2.set((ptr.x / innerWidth) * 2 - 1, 1 - (ptr.y / world.H) * 2), camera);
    for (const h of ray.intersectObject(cyborg, true)) { const f = h.object.userData.fx; if (!h.object.visible || look.show[f.group].value < 0.6) continue; if (f.layer) { if (lens || h.point.y > fx.uScan.value) continue; return null; } if (INFO.has(f.comp)) return f.comp; }
    return null;
  }
  const describe = (id) => { const i = INFO.get(id); return [el('b', { textContent: i.name }), i.text, el('i', {}, el('span', { textContent: i.spec }), el('span', { textContent: money(i.price) }))]; };

  const cam = { ...BASE, first: true }, v = new THREE.Vector3(), lensAt = new THREE.Vector2(innerWidth * 0.7, innerHeight * 0.4), clock = new THREE.Timer(); let T = 0, intro = calm ? 1 : 0, section = '', active = '', shadowAz = 1e9, lastY = scrollY, hovered = null, explodeShown = 0, slow = 0, frames = 0, before = null, tuned = false, bookedK = 0;
  document.body.classList.remove('booting'); load.classList.add('off'); renderer.compile(scene, camera);

  function frame(_, step) {
    clock.update(); const raw = step ?? clock.getDelta(), dt = Math.min(0.05, raw), y = scrollY, H = innerHeight, W = innerWidth, portrait = stacked.matches; T += dt; fx.uT.value = calm ? 4 : T;
    if (queue.length && intro > 0.9) { const t0 = performance.now(); while (queue.length && performance.now() - t0 < 6) computeBoundsTree.call(queue.pop()); }
    // resolution follows the frame rate, unless pixels are not what holds it back
    if (!step && !tuned && raw < 0.15 && intro >= 1) { slow += raw; if (++frames === 50) { const ms = (slow / frames) * 1000; if (before && ms > before.ms * 0.9) { world.ratio = before.ratio; world.resize(); tuned = true; } else if (ms > 24 && world.ratio > 0.8) { before = { ms, ratio: world.ratio }; world.ratio = Math.max(0.8, world.ratio * 0.8); world.resize(); } else before = null; slow = frames = 0; } }
    sample(y); if (Math.abs(y - lastY) > 1 && now.lab < 0.5) { const k = Math.exp(-dt * 3); spin.yaw = (((spin.yaw % 360) + 540) % 360 - 180) * k; spin.pitch *= k; } lastY = y;
    if (!ptr.down) { spin.yaw += spin.v * dt; spin.v *= Math.exp(-dt * 3.2); }

    const id = sectionY.findLast(([, t]) => y >= t - H * 0.5)?.[0] ?? 'hero';
    if (id !== section) { if (section) pulse(0.5); section = id; ui.peek = null; for (const a of $$('.rail a, .top nav a')) a.classList.toggle('on', a.hash === `#${id}`); ui.kitsDirty = true; }
    if (ui.kitsDirty) { ui.kitsDirty = false; const late = ['lab', 'path', 'voices', 'book'].includes(id); look.holo = new Set(late ? KITS.filter((k) => !ui.lab.on.has(k.id)).flatMap((k) => k.ids) : []); look.refresh(); shadowAz = 1e9; }
    const py0 = $('#path').getBoundingClientRect(); document.body.classList.toggle('on-yellow', py0.top < 36 && py0.bottom > 36 + W * 0.05);
    if (py0.top < -2 && $('#voices').getBoundingClientRect().bottom > H + 2) return; // solid page over the scene

    // configurator overrides
    const lab = now.lab > 0.5; if (now.lab > 0) { const e = ui.lab.explode; explodeShown = mix(explodeShown, e, 1 - Math.exp(-dt * 5)); now.h = mix(now.h, 27, explodeShown * now.lab); now.w = mix(now.w, 20, explodeShown * now.lab); now.ty = mix(now.ty, 5.6, explodeShown); if (lab && ui.lab.skin === 'off') now.scan = -5; }
    const e = lab ? ui.lab.explode : 0; for (const [g, k] of [['head', 'eh'], ['chest', 'ec'], ['armL', 'ea'], ['armR', ''], ['torso', ''], ['jacket', '']]) cyborg.setExplode(Math.max(e, now[k] ?? 0), g);

    // camera
    const f = cam.first ? 1 : 1 - Math.exp(-dt * (calm ? 30 : 6)); cam.first = false; for (const k in BASE) cam[k] = mix(cam[k], now[k], f);
    const x0 = portrait ? 0.03 : cam.x0, x1 = portrait ? 0.97 : cam.x1, y0 = portrait ? cam.m0 : cam.y0, y1 = portrait ? cam.m1 : cam.y1, tan = Math.tan((camera.fov * RAD) / 2);
    const dist = Math.min(80, Math.max(cam.h / (y1 - y0), (cam.w / (x1 - x0)) / (W / H)) / (2 * tan)) * (1 + (1 - smooth(clamp(intro * 1.1))) * 0.35), px = calm || portrait ? 0 : (ptr.x / W - 0.5) * 5, py = calm || portrait ? 0 : (ptr.y / H - 0.5) * 3;
    const az = (cam.az + spin.yaw + px + (1 - smooth(clamp(intro))) * 40) * RAD, elv = (cam.el + spin.pitch + py) * RAD; v.set(cam.tx, cam.ty, cam.tz);
    camera.position.set(v.x + Math.sin(az) * Math.cos(elv) * dist, v.y + Math.sin(elv) * dist, v.z + Math.cos(az) * Math.cos(elv) * dist); camera.lookAt(v); camera.aspect = W / world.H; camera.setViewOffset(W, world.H, (0.5 - (x0 + x1) / 2) * W, 0.5 * world.H - ((y0 + y1) / 2) * H, W, world.H); camera.updateMatrixWorld();
    world.lights.rotation.y = az; document.documentElement.style.setProperty('--scrim', cam.scrim.toFixed(2));

    // dissolve, particles
    if (intro < 1) intro = Math.min(1, intro + dt / 3.4); const born = smooth(clamp((intro - 0.42) / 0.58)); bookedK = mix(bookedK, ui.booked, 1 - Math.exp(-dt * 1.4)); if (bookedK > 0.995) bookedK = 1;
    for (const g in look.show) { const goal = Math.max(now[g], section === 'book' ? bookedK : 0) * born, u = look.show[g]; u.value = mix(u.value, goal, 1 - Math.exp(-dt * (intro < 1 ? 30 : 5))); if (Math.abs(u.value - goal) < 0.002) u.value = goal; }
    const cu = cloud.material.uniforms, first = intro < 1 ? 1 - smooth(clamp((intro - 0.75) / 0.25)) : 0; cu.uMorph.value = intro < 1 ? smooth(clamp(intro / 0.75)) : cam.morph; cu.uAlpha.value = Math.max(first, cam.pts * mix(1, 0.18, bookedK)); cu.uSize.value = world.ratio * (portrait ? 0.95 : 0.8); cloud.visible = cu.uAlpha.value > 0.01;
    fx.uScan.value = mix(fx.uScan.value, now.scan, fx.uScan.value > 50 ? 1 : 1 - Math.exp(-dt * 5));

    // motion of the body
    const moved = cyborg.update(dt, calm); if (!calm) cyborg.position.y = Math.sin(T * 1.3) * 0.035;
    grip += ((ui.squeeze ? 1 : 0) - grip) * (1 - Math.exp(-dt * (ui.squeeze ? 1.5 : 6))); const bend = cam.elbow; let rig = false;
    if (fore) { pose(bend); rig = Math.abs(bend - (frame.bend ?? 0)) > 1e-3 || Math.abs(grip - (frame.grip ?? 0)) > 1e-3; frame.bend = bend; frame.grip = grip; }
    for (const chain of fingers) for (const j of chain) if (j.n) j.n.quaternion.copy(j.q).multiply(Q.setFromAxisAngle(Z, -j.a * RAD * smooth(clamp(grip * 1.12 - j.lag * (1 - grip) * 2)) + (bend > 0.5 && !calm ? Math.sin(T * 1.7 + j.lag * 20) * 0.03 : 0)));
    if (id === 'grip') { const kg = Math.round(Math.pow(grip, 2.2) * 640); $('#force').textContent = `${kg} кг`; $('#forcebar').style.width = `${clamp(grip) * 100}%`; $('.gauge').classList.toggle('hot', grip > 0.72); $('#verdict').textContent = grip < 0.05 ? 'Рука расслаблена' : grip < 0.35 ? 'Так держат яйцо' : grip < 0.62 ? 'Так держат стакан' : grip < 0.86 ? 'Стакану больно' : 'Стакана больше нет';
      if (grip > 0.86 && !broke) { broke = true; pulse(1); hand.n.getWorldPosition(v).project(camera); wave(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); blip(140, 0.4, 'sawtooth'); } if (grip < 0.3) broke = false; }
    if (look.sync() || moved || rig || Math.abs(az - shadowAz) > 0.035) { shadowAz = az; renderer.shadowMap.needsUpdate = true; }

    // scanner
    const lensOn = Math.max(cam.lens * (section === 'hero' ? 1 : 0), lab && ui.lab.skin === 'lens' ? 1 : 0) * born, auto = !ptr.free || performance.now() - ptr.t > 5000 || ptr.touch;
    if (auto) { v.set(Math.sin(T * 0.45) * 1.9, 9 + Math.sin(T * 0.31 + 1.4) * 3, 1).project(camera); lensAt.lerp(m2.set((v.x * 0.5 + 0.5) * W, (0.5 - v.y * 0.5) * world.H), 1 - Math.exp(-dt * 2.2)); } else lensAt.lerp(m2.set(ptr.x, ptr.y), 1 - Math.exp(-dt * 16));
    const L = fx.uLens.value; L.set(lensAt.x * world.ratio, (world.H - lensAt.y) * world.ratio, Math.min(W, H) * (portrait ? 0.19 : 0.135) * world.ratio, mix(L.w, lensOn, 1 - Math.exp(-dt * 7)));

    // tooltips over the body
    if (performance.now() - lastPick > 70) { lastPick = performance.now(); if (y !== frame.y) { frame.y = y; if (ptr.t > 0) ptr.free = isFree(document.elementFromPoint(ptr.x, ptr.y)); } const tapped = ptr.touch && performance.now() - (ui.tap ?? -1e9) > 3500, was = hovered; hovered = tapped ? null : pick(!auto && lensOn > 0.5); if (hovered && hovered !== was) blip(1500, 0.025); }
    if (hovered && ptr.free) showTip(describe(hovered), ptr.x, ptr.y, hovered); else if (typeof tipFor === 'string') hideTip(); document.body.classList.toggle('over', !!hovered);

    // implants one by one
    const tr = track.get(section), list = tr && SERIES[tr.g]; let cur = -1; if (tr && y > tr.y2 - H * 0.12 && y < tr.y3 + H * 0.12) cur = clamp(Math.floor(((y - tr.y2) / (tr.y3 - tr.y2)) * list.length), 0, list.length - 1);
    const key = `${section}:${cur}`; if (key !== active) { active = key; for (const s of $$('.series')) $$('.parts li', s).forEach((li, i) => { li.classList.toggle('on', s.id === section && i === cur); $('button', li).setAttribute('aria-expanded', s.id === section && i === cur); }); if (cur >= 0) blip(760 + cur * 60, 0.05); }
    look.highlight(ui.peek ?? (hovered ? INFO.get(hovered).ids : cur >= 0 ? list[cur].ids : null));
    for (const g of tags.keys()) { const on = !!tr && tr.g === g && now[tr.e] > 0.6; if (on !== !!frame[g]) { frame[g] = on; showTags(g, on); } if (on) placeTags(tags.get(g), cur, portrait, W, world.H, [x0 * W, x1 * W]); }

    // grade
    const u = grade.uniforms; ui.glitch *= Math.exp(-dt * 5); u.uGlitch.value = calm ? 0 : Math.max(ui.glitch, intro < 1 ? (1 - intro) * 0.5 : 0, grip > 0.86 ? 0.18 : 0); u.uT.value = calm ? 1 : T; const q = u.uWave.value; q.z += dt * 1.5; q.w *= Math.exp(-dt * 2.4); if (q.w < 0.004) q.w = 0;
    composer.render();
  }
  function placeTags(items, cur, portrait, W, H, [a, b]) {
    const L = [], R = [], mid = (a + b) / 2; for (const [i, t] of items.entries()) { anchor(t.it, v).project(camera); t.x = (v.x * 0.5 + 0.5) * W; t.y = (0.5 - v.y * 0.5) * H; t.w ??= t.t.offsetWidth || null; const on = i === cur; for (const n of [t.t, t.p, t.c]) n.classList.toggle('on', on); if (portrait) { t.p.style.display = t.c.style.display = on ? '' : 'none'; } else (t.x < mid ? L : R).push(t); }
    const put = (t, x, y, right) => { t.t.style.transform = `translate(${x}px, ${y}px)${right ? ' translateX(-100%)' : ''}`; const w = t.t.offsetWidth, sx = right ? x - w : x + w, ty = y + 13; t.p.setAttribute('d', `M${right ? sx : sx} ${ty} L${mix(sx, t.x, 0.35)} ${ty} L${t.x} ${t.y}`); t.c.setAttribute('cx', t.x); t.c.setAttribute('cy', t.y); };
    if (portrait) { const t = items[cur]; if (t) put(t, 18, 72); return; }
    for (const [col, right] of [[L, false], [R, true]]) { col.sort((p, q) => p.y - q.y); let last = 84; col.forEach((t, i) => { const want = clamp(t.y - 13, last, H - 40 - (col.length - 1 - i) * 36), yy = Math.max(want, last); last = yy + 36; put(t, right ? b + 6 : a - 6, yy, right); }); }
  }
  renderer.setAnimationLoop(frame);
  if (import.meta.env.DEV) window.site = { world, cyborg, look, fx, ui, now, cam, spin, track, keys: () => keys, THREE, sizes, RIG, go: (id, k = 0, n = 80) => { document.documentElement.style.scrollBehavior = 'auto'; const e = $(`#${id}`); scrollTo(0, e.offsetTop + k * (e.offsetHeight - innerHeight)); site.run(n); return scrollY; }, run: (n = 60, dt = 0.05) => { renderer.setAnimationLoop(null); const r = composer.render; composer.render = () => {}; for (let i = 0; i < n; i++) frame(0, dt); composer.render = r; for (let i = 0; i < 2; i++) frame(0, 0.016); } };
}
start().catch((e) => { console.error(e); load.classList.remove('off'); load.classList.add('bad'); load.replaceChildren('Трёхмерное тело не загрузилось: браузеру нужен WebGL 2. Тексты, конструктор и запись работают и без него.'); });
