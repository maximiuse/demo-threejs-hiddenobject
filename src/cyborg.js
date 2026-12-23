import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { material, ghost } from './materials.js';

export const ASSEMBLIES = ['head', 'torso', 'jacket', 'chest', 'armL', 'armR'];
const ease = (t) => t * t * (3 - 2 * t), clamp01 = (t) => Math.min(1, Math.max(0, t));
// share of the slider during which each level of the hierarchy travels
const STAGE = { group: [0, 0.45], rig: [0, 0.6], component: [0.05, 0.7], part: [0.45, 1] };
const HIGHLIGHT = 0x2aa7b8;

/**
 * The cyborg as a tree of named nodes: group > (rig) > component > part.
 * Every node keeps `userData.explode`, its offset in the parent frame when fully taken apart.
 *
 *   const cyborg = await Cyborg.load();
 *   cyborg.setExplode(1);                     whole model, 0..1
 *   cyborg.setExplode(1, 'armL_forearm');     one node and everything inside it
 *   cyborg.isolate('chest');  cyborg.setLayer('cloth', 'ghost');
 *   cyborg.update(dt);                        every frame
 */
export class Cyborg extends THREE.Group {
  nodes = new Map();
  #amount = new Map(); #all = 0; #layers = {}; #hidden = new Set(); #solo = null; #marked = null;

  static async load(base = `${import.meta.env?.BASE_URL ?? '/'}model/`, onProgress = () => {}) {
    const c = new Cyborg(), loader = new GLTFLoader(); let done = 0;
    const roots = await Promise.all(ASSEMBLIES.map((n) => loader.loadAsync(`${base}${n}.glb`).then((g) => { onProgress(++done / ASSEMBLIES.length); return g.scene; }, (e) => { console.warn(`assembly ${n} is missing`, e.message); return null; })));
    for (const r of roots) if (r) c.#adopt(r);
    return c;
  }
  /** Same tree from scenes that are already parsed. */
  static from(scenes) { const c = new Cyborg(); scenes.forEach((s) => c.#adopt(s)); return c; }

  #adopt(scene) {
    const meshes = [];
    scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const m of meshes) { // back to plain units so that surface detail has one scale everywhere
      m.updateMatrix(); const g = m.geometry.clone(), p = g.attributes.position, f = new Float32Array(p.count * 3), v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(m.matrix).toArray(f, i * 3);
      g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); m.geometry = g;
      m.position.set(0, 0, 0); m.scale.set(1, 1, 1); m.quaternion.identity();
      m.userData.mat = m.material.name; m.material = material(m.userData.mat); m.castShadow = m.receiveShadow = !m.userData.mat.startsWith('led');
    }
    for (const child of [...scene.children]) this.add(child);
    this.traverse((o) => {
      const u = o.userData; if (!u.id || this.nodes.has(u.id)) return;
      u.rest = o.position.clone(); u.offset = new THREE.Vector3(...u.explode); u.t = 0; this.nodes.set(u.id, o);
    });
  }

  get(id) { return this.nodes.get(id); }
  /** Direct structural children (rig nodes are transparent). */
  children_(id) { const out = [], walk = (o) => { const own = o.children.filter((c) => c.userData.id), rig = (c) => c.userData.kind === 'rig'; out.push(...own.filter((c) => !rig(c))); own.filter(rig).forEach(walk); }; walk(id ? this.get(id) : this); return out; }
  get groups() { return this.children_(null); }
  components(id) { return this.children_(id).filter((n) => n.userData.kind === 'component'); }
  componentOf(o) { while (o && o.userData?.kind !== 'component') o = o.parent; return o ?? null; }
  groupOf(o) { while (o && o.userData?.kind !== 'group') o = o.parent; return o ?? null; }

  /** amount 0..1; without id for the whole model, with id for that node and its content. null clears the override. */
  setExplode(amount, id = null) { if (id === null) { this.#all = amount; this.#amount.clear(); } else if (amount === null) this.#amount.delete(id); else this.#amount.set(id, amount); }
  setLayer(layer, mode) { this.#layers[layer] = mode; this.#refresh(); }
  layerMode(layer) { return this.#layers[layer] ?? 'solid'; }
  setVisible(id, on) { on ? this.#hidden.delete(id) : this.#hidden.add(id); this.#refresh(); }
  isVisible(id) { return !this.#hidden.has(id); }
  /** Own override of a node, or undefined when it follows the whole model. */
  amountOf(id) { return this.#amount.get(id); }
  /** Shows only this node; accepts an array of ids. */
  isolate(id = null) { this.#solo = id; this.#refresh(); }
  get isolated() { return this.#solo; }
  highlight(id = null) { if (String(id) !== String(this.#marked)) { this.#marked = id; this.#refresh(); } }

  #refresh() {
    const has = (o, id) => { while (o) { if (Array.isArray(id) ? id.includes(o.userData.id) : o.userData.id === id) return true; o = o.parent; } return false; };
    this.traverse((o) => {
      if (!o.isMesh) return;
      let layer = null, hidden = false;
      for (let p = o; p && p !== this; p = p.parent) { layer ??= p.userData.layer; hidden ||= this.#hidden.has(p.userData.id); }
      const mode = layer ? this.layerMode(layer) : 'solid';
      o.visible = !hidden && mode !== 'hidden' && (!this.#solo || has(o, this.#solo));
      const g = mode === 'ghost';
      if (g && o.userData.mat === 'hair') o.visible = false;
      o.material = g ? ghost : material(o.userData.mat, this.#marked && has(o, this.#marked) ? HIGHLIGHT : null);
      o.castShadow = !g && !o.userData.mat.startsWith('led');
    });
  }

  /** Moves nodes towards their target; returns true while something is moving. */
  update(dt, instant = false) {
    const k = instant ? 1 : 1 - Math.exp(-dt * 7); let moving = false;
    const visit = (o, amount, own) => {
      const u = o.userData;
      if (u.id) {
        if (this.#amount.has(u.id)) { amount = this.#amount.get(u.id); own = true; }
        const [a, b] = STAGE[u.kind] ?? STAGE.part, goal = ease(clamp01((amount - a) / (b - a))), d = goal - u.t;
        if (Math.abs(d) > 1e-4) { u.t += d * k; moving = true; } else u.t = goal;
        o.position.copy(u.rest).addScaledVector(u.offset, u.t);
      }
      for (const c of o.children) if (!c.isMesh) visit(c, amount, own);
    };
    visit(this, this.#all, false);
    return moving;
  }

  /** Box corners of every visible mesh as they will be once all running moves have finished. */
  goalPoints() { const keep = [...this.nodes.values()].map((o) => [o, o.userData.t]); this.update(0, true); const pts = []; this.updateMatrixWorld(true); this.traverse((o) => { if (o.isMesh && o.visible) { const { min, max } = o.geometry.boundingBox; for (let i = 0; i < 8; i++) pts.push(new THREE.Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(o.matrixWorld)); } }); for (const [o, t] of keep) { o.userData.t = t; o.position.copy(o.userData.rest).addScaledVector(o.userData.offset, t); } this.updateMatrixWorld(true); return pts; }

  /** World space box of the currently visible meshes below a node. */
  boundsOf(id = null) { const b = new THREE.Box3(), t = new THREE.Box3(), root = id ? this.get(id) : this; root.updateWorldMatrix(true, true); root.traverse((o) => { if (o.isMesh && o.visible) b.union(t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); }); return b; }
}
