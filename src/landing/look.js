// How the body looks on the page: scanner lens, scan plane, dissolve, holograms and highlighting.
// Everything is one patch on top of the shared materials, driven by a handful of uniforms.
import * as THREE from 'three';
import { material } from '../materials.js';

export const fx = {
  uT: { value: 0 },
  uLens: { value: new THREE.Vector4(-9999, 0, 1, 0) }, // x, y, radius in buffer pixels; strength
  uScan: { value: 99 },                                // skin and cloth above this height are stripped
  uNeon: { value: new THREE.Color(0x19e6f0) },
  uHot: { value: new THREE.Color(0xff2850) },
  uPx: { value: 1 },
};
export const NOISE = `
  float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

const VARY = 'varying vec3 vFx, vFv, vFn;';
const HEAD = `${VARY} uniform float uT, uScan, uShow, uPx; uniform vec4 uLens; uniform vec3 uNeon, uHot; ${NOISE}`;
const CUT = `
  float fxHolo = 0.0, fxEdge = 0.0, fxIn = 0.0, fxRim = 0.0;
  float fxF = 1.0 - abs(dot(normalize(vFn), normalize(vFv)));
  if (uShow < 0.999) { // dissolve from the hem up, burning along the border
    float q = uShow * 1.5 - 0.06 - n3(vFx * 2.6) * 0.42 - n3(vFx * 9.0) * 0.14 - clamp((vFx.y + 4.0) / 18.0, 0.0, 1.0) * 0.8;
    if (q < 0.0) discard; fxEdge = smoothstep(0.07, 0.0, q);
  }
  { vec2 d = gl_FragCoord.xy - uLens.xy; float a = atan(d.y, d.x), l = length(d) - uLens.z * (1.0 + 0.012 * sin(a * 9.0 + uT * 3.0));
    fxIn = uLens.w * step(l, 0.0);
  #ifdef FX_LAYER
    float cut = max(step(0.5, fxIn), step(uScan + 0.05 * sin(vFx.x * 5.0 + uT * 4.0), vFx.y));
    fxRim = uLens.w * smoothstep(7.0 * uPx, 0.0, l) * step(0.0, l);
    fxEdge = max(fxEdge, smoothstep(0.16, 0.0, abs(vFx.y - uScan)));
    if (cut > 0.5) {
    #ifdef FX_CLOTH
      discard;
    #else
      float w = fwidth(vFx.y * 7.0) + 1e-4, k = abs(fract(vFx.y * 7.0 + 0.5) - 0.5) / w;
      if (k > 0.75 && fxF < 0.93) discard;
      fxHolo = 0.22 + 0.9 * pow(fxF, 2.0);
    #endif
    }
  #endif
  #ifdef FX_HOLO
    float w2 = fwidth(vFx.y * 6.0) + 1e-4, k2 = abs(fract(vFx.y * 6.0 - uT * 0.12) - 0.5) / w2;
    if (k2 > 0.8 && fxF < 0.86) discard;
    fxHolo = 0.25 + pow(fxF, 1.5);
  #endif
  }`;
const GLOW = `
  #ifdef FX_HOLO
    outgoingLight = uHot * fxHolo * (0.85 + 0.15 * sin(uT * 7.0 + vFx.y * 3.0));
  #else
    if (fxHolo > 0.0) outgoingLight = uNeon * fxHolo;
  #endif
  #ifndef FX_LAYER
    outgoingLight = mix(outgoingLight, outgoingLight * 2.2 + uNeon * (0.05 + pow(fxF, 2.5) * 0.9), fxIn);
  #endif
  #ifdef FX_LED
    outgoingLight = mix(outgoingLight, uNeon * 3.2, FX_LED);
  #endif
  #ifdef FX_HI
    outgoingLight += uNeon * (0.10 + 0.95 * pow(fxF, 1.8) + 0.5 * smoothstep(0.985, 1.0, sin(vFx.y * 1.6 - uT * 5.0)));
  #endif
  outgoingLight += mix(uNeon, vec3(1.0, 0.92, 0.2), 0.75) * fxEdge * 4.0 + uNeon * fxRim * 0.9;`;

function dress(name, layer, mode, show) {
  const base = material(name), m = base.clone(), before = base.onBeforeCompile, detail = !!Object.hasOwn(base, 'onBeforeCompile');
  m.defines = { ...m.defines };
  if (layer) m.defines.FX_LAYER = ''; if (layer === 'cloth') m.defines.FX_CLOTH = '';
  if (mode === 'holo') m.defines.FX_HOLO = ''; if (mode === 'hi') m.defines.FX_HI = '';
  if (name.startsWith('led') || name === 'glassTeal') m.defines.FX_LED = name === 'ledAmber' ? '0.85' : '0.6';
  m.onBeforeCompile = (s, r) => {
    if (detail) before(s, r);
    Object.assign(s.uniforms, fx, { uShow: show });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VARY}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFx = (modelMatrix * vec4(transformed, 1.0)).xyz; vFv = -mvPosition.xyz; vFn = normalMatrix * normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${CUT}`)
      .replace('#include <opaque_fragment>', `${GLOW}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `fx${detail ? 'd' : ''}`;
  return m;
}

/** Decides which material every mesh of the cyborg wears. */
export class Look {
  show = {}; // group id -> uniform 0..1
  hi = new Set(); holo = new Set(); solo = null; hidden = new Set();
  #lib = new Map(); #meshes = []; #shadowSkin = true;
  constructor(cyborg) {
    this.cyborg = cyborg;
    cyborg.traverse((o) => {
      if (!o.isMesh) return;
      let layer = null, group, comp = null;
      for (let p = o; p && p !== cyborg; p = p.parent) { layer ??= p.userData.layer; if (p.userData.kind === 'component') comp = p.userData.id; if (p.userData.kind === 'group') group = p.userData.id; }
      if (layer !== 'skin' && layer !== 'cloth') layer = null;
      this.show[group] ??= { value: 0 };
      this.#meshes.push({ o, name: o.userData.mat, layer, group, comp });
      o.userData.fx = { layer, group, comp };
    });
    this.refresh();
  }
  get meshes() { return this.#meshes; }
  #mat(name, layer, mode, group) { const k = `${name}|${layer}|${mode}|${group}`; if (!this.#lib.has(k)) this.#lib.set(k, dress(name, layer, mode, this.show[group])); return this.#lib.get(k); }
  highlight(ids) { const s = new Set(ids ?? []); if (s.size === this.hi.size && [...s].every((i) => this.hi.has(i))) return; this.hi = s; this.refresh(); }
  refresh() { for (const { o, name, layer, group, comp } of this.#meshes) o.material = this.#mat(name, layer, this.hi.has(comp) ? 'hi' : this.holo.has(comp) ? 'holo' : 'solid', group); this.sync(true); }
  /** Skips groups that are fully dissolved; returns true when shadows have to be redrawn. */
  sync(force = false) {
    const skin = fx.uScan.value > 12.5, key = Object.values(this.show).map((u) => (u.value > 0.55 ? 2 : u.value > 0.001 ? 1 : 0)).join('') + skin;
    if (key === this.key && !force) return false; this.key = key;
    for (const { o, name, layer, group, comp } of this.#meshes) { const v = this.show[group].value; o.visible = v > 0.001; o.castShadow = v > 0.55 && !name.startsWith('led') && !this.holo.has(comp) && (!layer || skin); }
    return true;
  }
}
