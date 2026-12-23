import * as THREE from 'three';
import '@fontsource/roboto-condensed/cyrillic-400.css';
import '@fontsource/roboto-condensed/cyrillic-600.css';
import '@fontsource/roboto-condensed/latin-400.css';
import '@fontsource/roboto-condensed/latin-600.css';
import './style.css';
import { createStage } from './stage.js';
import { Cyborg } from './cyborg.js';
import { createUI } from './ui.js';

const canvas = document.getElementById('view'), root = document.getElementById('ui');
const loading = Object.assign(document.createElement('p'), { className: 'loading', textContent: 'Загрузка модели' }); root.append(loading);
const stage = createStage(canvas), { camera, controls, renderer, composer, scene } = stage;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let cyborg;
try { cyborg = await Cyborg.load(undefined, (p) => { loading.textContent = `Загрузка модели, ${Math.round(p * 100)}%`; }); } catch (e) { loading.textContent = `Модель не загрузилась: ${e.message}. Проверьте папку public/model или выполните npm run bake.`; throw e; }
scene.add(cyborg);

// ---------- rendering only when something changes ----------
renderer.shadowMap.autoUpdate = false;
let dirty = 3; const redraw = () => { dirty = 3; }, invalidate = () => { redraw(); renderer.shadowMap.needsUpdate = true; };
controls.addEventListener('change', redraw); addEventListener('resize', () => { invalidate(); ui.go(); });

// ---------- camera moves ----------
let move = null; controls.addEventListener('start', () => { move = null; });
/** Fits what is (or is about to be) visible between the panels. turn: also rotate to dir. */
function frame({ dir, turn, inset }) {
  const pts = cyborg.goalPoints(); if (!pts.length) return;
  const W = innerWidth, H = innerHeight, d = turn ? new THREE.Vector3(...dir).normalize() : camera.position.clone().sub(controls.target).normalize();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize(), up = new THREE.Vector3().crossVectors(d, right), c = new THREE.Vector3();
  const [hw, hh, hd] = [right, up, d].map((axis) => { let lo = Infinity, hi = -Infinity; for (const p of pts) { const q = p.dot(axis); lo = Math.min(lo, q); hi = Math.max(hi, q); } c.addScaledVector(axis, (lo + hi) / 2); return (hi - lo) / 2; });
  const L = inset.left + inset.note, R = W - inset.right - inset.note, T = inset.top, B = H - inset.bottom, tan = Math.tan((camera.fov * Math.PI) / 360);
  const per = Math.max((2 * hw) / Math.max(120, R - L), (2 * hh) / Math.max(120, B - T)) * 1.03; // world units per pixel
  const dist = (per * H) / (2 * tan) + hd * 0.4, u = (2 * tan * dist) / H;
  c.addScaledVector(right, -((L + R) / 2 - W / 2) * u).addScaledVector(up, ((T + B) / 2 - H / 2) * u);
  move = { p: c.clone().addScaledVector(d, dist), t: c }; if (calm.matches) { camera.position.copy(move.p); controls.target.copy(move.t); move = null; } invalidate();
}
const ui = createUI(root, { stage, cyborg, invalidate, frame }); loading.remove();
ui.go(true); if (move) { camera.position.copy(move.p); controls.target.copy(move.t); move = null; }

// ---------- picking ----------
const ray = new THREE.Raycaster(), m = new THREE.Vector2(); let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || e.button) return;
  ray.setFromCamera(m.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  const hit = ray.intersectObject(cyborg, true).find((h) => { let o = h.object; if (!o.visible) return false; while (o && o !== cyborg) { if (o.userData.layer && cyborg.layerMode(o.userData.layer) !== 'solid') return false; o = o.parent; } return true; });
  if (hit) ui.pick(hit.object); else ui.select(null);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  if (cyborg.update(dt, calm.matches)) invalidate();
  if (move) { const k = 1 - Math.exp(-dt * 5); camera.position.lerp(move.p, k); controls.target.lerp(move.t, k); if (camera.position.distanceTo(move.p) < 0.02) move = null; redraw(); }
  controls.update();
  if (dirty > 0) { dirty--; composer.render(); ui.layoutCallouts(); }
});
window.cyborg = cyborg; // handy in the console: cyborg.setExplode(1, 'armL_forearm')
if (import.meta.env.DEV) window.cy = { ...stage, cyborg, ui, THREE, invalidate, look: (p, t) => { move = null; camera.position.set(...p); controls.target.set(...t); controls.update(); invalidate(); } };
