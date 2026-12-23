// Night city around the body: towers, traffic, rain, holo pad, particles, neon light and the final grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { fx, NOISE } from './look.js';

export const YELLOW = 0xf7ee12, CYAN = 0x19e6f0, RED = 0xff2850;
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const HAZE = `vec3 haze(vec3 d) { // colour of the smog in direction d
  float h = d.y * 0.5 + 0.5, a = atan(d.x, d.z);
  vec3 c = mix(vec3(0.085, 0.012, 0.03), vec3(0.008, 0.012, 0.024), smoothstep(0.38, 0.72, h));
  c += vec3(0.20, 0.018, 0.05) * exp(-pow((h - 0.47) * 9.0, 2.0)) * (0.55 + 0.45 * sin(a * 2.0 + 1.2));
  c += vec3(0.0, 0.11, 0.13) * exp(-pow((h - 0.52) * 7.0, 2.0)) * max(0.0, sin(a * 1.0 - 0.9));
  return c * 0.72; }`;

function neonRoom(renderer) { // reflections: dark room with coloured strips
  const s = new THREE.Scene(); s.background = new THREE.Color(0x07080c);
  const soft = (x, y, z, w, h, k, col) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  soft(-9, 6, 10, 6, 6, 3.4, 0xfff3df); soft(3, 13, 2, 12, 7, 1.9, 0xcfe6ff);
  soft(12, 3, 3, 1.6, 14, 9, RED); soft(13, 1, -6, 4, 12, 5, RED); soft(-13, 1, -4, 3, 14, 7, CYAN); soft(-12, -2, 5, 1, 9, 7, CYAN);
  soft(0, 3, -14, 9, 2, 5, YELLOW); soft(2, -10, 7, 12, 3, 1.3, RED); soft(7, 4, 11, 0.7, 9, 6, YELLOW);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.02).texture; g.dispose(); return t;
}

function city(small) {
  const g = new THREE.Group(), r = rng(77), n = small ? 170 : 330, V = 'varying vec3 vW, vL, vN; varying vec4 vS;';
  const mat = (vs, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: fx, vertexShader: vs, fragmentShader: `uniform float uT; ${HAZE} ${NOISE} ${fs}`, ...o });
  const inst = (geo, m, count, set) => { const q = new THREE.InstancedMesh(geo, m, count), seed = new Float32Array(count * 4), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(); for (let i = 0; i < count; i++) { E.set(0, 0, 0); const sd = set(i, P, S, E); M.compose(P, Q.setFromEuler(E), S); q.setMatrixAt(i, M); seed.set(sd ?? [r(), r(), r(), r()], i * 4); } q.geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); q.frustumCulled = false; g.add(q); return q; };
  const towers = [];
  inst(new THREE.BoxGeometry(1, 1, 1), mat(`attribute vec4 seed; ${V} void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vS = seed; vN = normal; vL = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); gl_Position = projectionMatrix * viewMatrix * w; }`,
    `${V} void main() {
      vec2 p = (abs(vN.x) > 0.5 ? vL.zy : vL.xy) + vS.xy * 40.0, cell = mix(vec2(1.5, 1.1), vec2(2.6, 0.8), step(0.5, vS.z)), id = floor(p / cell), f = abs(fract(p / cell) - 0.5);
      float rnd = h31(vec3(id, vS.x * 50.0)), floorOn = step(0.45, h31(vec3(id.y, vS.y * 90.0, 3.0))), on = step(0.8, rnd) * mix(0.25, 1.0, floorOn) * step(abs(vN.y), 0.5);
      on *= 1.0 - 0.7 * step(0.985, h31(vec3(id, floor(uT * 2.0))));
      vec2 e = fwidth(p / cell) * 0.9; float win = smoothstep(0.55 + e.x, 0.1, f.x) * smoothstep(0.55 + e.y, 0.05, f.y);
      vec3 tone = rnd > 0.975 ? vec3(1.0, 0.12, 0.25) : rnd > 0.95 ? vec3(0.1, 0.85, 0.95) : mix(vec3(1.0, 0.55, 0.2), vec3(1.0, 0.85, 0.55), vS.w);
      vec3 c = vec3(0.008, 0.009, 0.014) + tone * win * on * 0.16;
      c += (vS.w > 0.72 ? vec3(0.9, 0.03, 0.14) : vec3(0.0, 0.55, 0.62)) * step(0.55, vS.z) * step(vS.y, 0.35) * smoothstep(0.012, 0.004, abs(fract(vL.y / 34.0) - 0.5)) * 1.1;
      float dist = length(vW.xz), k = 1.0 - exp(-max(0.0, dist - 70.0) / 90.0); k = max(k, smoothstep(6.0, -42.0, vW.y));
      gl_FragColor = vec4(mix(c, haze(normalize(vW)) * 1.15, k), 1.0); }`), n, (i, P, S) => {
    const a = r() * 6.283, near = i < n * 0.3, d = near ? 86 + r() * 30 : 118 + Math.pow(r(), 0.8) * 170, h = near ? 34 + r() * 58 : 60 + r() * 140, w = 11 + r() * 16;
    P.set(Math.cos(a) * d, -58 + h / 2, Math.sin(a) * d); S.set(w, h, 9 + r() * 15); if (near) towers.push([a, d, -58 + h, w]);
  });
  // signs: made of bars and blocks, no real lettering
  inst(new THREE.PlaneGeometry(1, 1), mat(`attribute vec4 seed; ${V} void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vS = seed; vL = vec3(uv, 0.0); vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    `${V} void main() {
      vec3 c = vS.x < 0.34 ? vec3(1.0, 0.9, 0.05) : vS.x < 0.67 ? vec3(0.06, 0.9, 1.0) : vec3(1.0, 0.1, 0.25);
      vec2 u = vL.xy, g = vec2(3.0, 11.0), id = floor(u * g), f = fract(u * g);
      float glyph = step(0.42, h31(vec3(floor(u * g * vec2(3.0, 3.0)), vS.y * 60.0))) * step(0.12, f.y) * step(0.08, f.x) * step(f.x, 0.92);
      float frame = 1.0 - step(0.05, u.x) * step(u.x, 0.95) * step(0.012, u.y) * step(u.y, 0.988);
      float fl = 0.75 + 0.25 * step(0.1, h31(vec3(floor(uT * 9.0), vS.z * 40.0, 1.0))), sweep = smoothstep(0.08, 0.0, abs(fract(u.y + uT * 0.12 + vS.w) - 0.5));
      float k = vS.w > 0.55 ? 0.22 + (1.0 - glyph) * 0.6 : glyph * 0.9; float d = exp(-max(0.0, length(vW.xz) - 70.0) / 90.0);
      gl_FragColor = vec4(c * (k + frame * 1.4 + sweep * 0.5) * fl * 0.5 * d, 1.0); }`, { side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }), small ? 18 : 34, (i, P, S, E) => { const [a, d, top, w] = towers[(i * 3) % towers.length], b = a + (r() - 0.5) * 0.1; P.set(Math.cos(b) * (d - w * 0.95), Math.min(top - 14, 16) - r() * 26, Math.sin(b) * (d - w * 0.95)); S.set(2.4 + r() * 2, 13 + r() * 14, 1); E.y = -b - Math.PI / 2 + (r() - 0.5) * 0.9; });
  // traffic: light streaks circling the block
  inst(new THREE.BoxGeometry(1, 1, 1), mat(`attribute vec4 seed; uniform float uT; ${V} void main() {
      float lane = floor(seed.x * 6.0), dir = mod(lane, 2.0) * 2.0 - 1.0, rad = 66.0 + lane * 8.0, a = seed.y * 6.283 + uT * dir * (0.05 + seed.z * 0.03);
      vec3 p = position * vec3(0.16, 0.16, 2.2 + seed.z * 2.0); float s = sin(a), c = cos(a); vec3 o = vec3(c * (rad + p.x) - s * p.z, -16.0 + lane * 6.5 + seed.w * 1.6 + p.y, s * (rad + p.x) + c * p.z);
      vW = o; vS = seed; vL = vec3(dir * position.z, dir, 0.0); vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(o, 1.0); }`,
    `${V} void main() { float t = vL.x + 0.5; vec3 c = mix(vec3(1.0, 0.06, 0.12) * pow(1.0 - t, 2.0), vec3(1.0, 0.92, 0.75) * pow(t, 5.0), step(0.5, t)); gl_FragColor = vec4(c * 2.2, 1.0); }`, { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }), small ? 60 : 150, () => null);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 24), mat('varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', `varying vec3 vD; void main() { vec3 d = normalize(vD); float n = n3(d * 5.0 + vec3(uT * 0.02, 0.0, 0.0)) * 0.6 + n3(d * 13.0 - uT * 0.02) * 0.4; gl_FragColor = vec4(haze(d) * (0.65 + n * 0.75), 1.0); }`, { side: THREE.BackSide, depthWrite: false })); sky.renderOrder = -1; g.add(sky);
  return g;
}

function rain(n) {
  const r = rng(5), p = new Float32Array(n * 6), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = r(), y = r(), z = r(); p.set([x, y, z, x, y, z], i * 6); s[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(s, 1));
  const l = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: fx, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float end; uniform float uT; varying float a; void main() { vec3 q = position; float v = 0.9 + fract(q.x * 91.7) * 0.6; q.y = fract(q.y - uT * v); vec3 w = (q - vec3(0.5, 0.35, 0.5)) * vec3(56.0, 40.0, 56.0); w.y += end * (0.5 + v * 0.7); w.x += end * 0.05; float d = length(w.xz); a = (1.0 - end) * 0.34 * smoothstep(4.5, 8.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: 'varying float a; void main() { gl_FragColor = vec4(vec3(0.45, 0.75, 0.85) * a, a); }' })); l.frustumCulled = false; return l;
}

function pad() { // projector under the body
  const g = new THREE.Group(), m = new THREE.ShaderMaterial({ uniforms: fx, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; uniform vec3 uNeon, uHot; varying vec2 p; void main() { float r = length(p), a = atan(p.y, p.x), t = 0.0;
      t += smoothstep(0.05, 0.0, abs(r - 7.2)) + 0.6 * smoothstep(0.03, 0.0, abs(r - 5.1)); t += step(abs(r - 6.7), 0.16) * step(0.6, fract((a + uT * 0.06) * 19.1)) * 0.55; t += step(abs(r - 7.75), 0.1) * step(fract((a - uT * 0.1) * 0.4775), 0.34) * 1.2;
      t += step(abs(r - 4.4), 0.05) * step(0.5, fract((a - uT * 0.2) * 5.0)); float pulse = smoothstep(0.35, 0.0, abs(r - fract(uT * 0.22) * 9.0)) * 0.25; float glow = exp(-r * 0.42) * 0.55;
      vec3 c = uNeon * (t * 0.75 + pulse + glow) + uHot * step(abs(r - 8.3), 0.03); gl_FragColor = vec4(c, 1.0); }` });
  const d = new THREE.Mesh(new THREE.CircleGeometry(9, 96), m); d.rotation.x = -Math.PI / 2; g.add(d);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 4.4, 9, 64, 1, true), new THREE.ShaderMaterial({ uniforms: fx, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uT; uniform vec3 uNeon; varying vec2 u; void main() { float k = pow(max(0.0, 1.0 - u.y), 2.4) * (0.5 + 0.5 * step(0.5, fract(u.x * 60.0 + uT * 0.03))) * 0.10; gl_FragColor = vec4(uNeon * k, 1.0); }' })); beam.position.y = 4.5; g.add(beam);
  g.position.y = -5.4; return g;
}

/** Points on the surface of the body; `morph` 0 = storm around it, 1 = the body itself. */
export function particles(meshes, count) {
  const tri = [], pos = new Float32Array(count * 3), seed = new Float32Array(count * 4), r = rng(11), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), q = new THREE.Vector3(); let sum = 0;
  for (const { o } of meshes) { o.updateWorldMatrix(true, false); const s = o.geometry.boundingBox.getSize(A), k = 2 * (s.x * s.y + s.y * s.z + s.x * s.z); if (k < 0.4) continue; sum += k; tri.push([sum, o]); }
  for (let i = 0; i < count; i++) {
    const t = r() * sum, [, o] = tri.find((e) => e[0] >= t), g = o.geometry, ix = g.index.array, p = g.attributes.position, f = Math.floor((r() * ix.length) / 3) * 3; let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    A.fromBufferAttribute(p, ix[f]); B.fromBufferAttribute(p, ix[f + 1]).sub(A); C.fromBufferAttribute(p, ix[f + 2]).sub(A); q.copy(A).addScaledVector(B, u).addScaledVector(C, v).applyMatrix4(o.matrixWorld).toArray(pos, i * 3); seed.set([r(), r(), r(), r()], i * 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const uniforms = { ...fx, uMorph: { value: 0 }, uAlpha: { value: 1 }, uSize: { value: 1 } };
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 seed; uniform float uT, uMorph, uAlpha, uSize; uniform vec3 uNeon, uHot; varying vec3 c; varying float a; ${NOISE} void main() {
      float k = clamp(uMorph * 1.7 - seed.x * 0.5 - clamp((position.y + 4.0) / 17.0, 0.0, 1.0) * 0.2, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 3.0);
      float an = seed.y * 6.283 + uT * (0.12 + seed.w * 0.25) + (1.0 - e) * 3.0, rd = 5.0 + pow(seed.z, 0.6) * 13.0; vec3 storm = vec3(cos(an) * rd, seed.w * 24.0 - 7.0 + sin(uT * 0.6 + seed.x * 20.0) * 0.8, sin(an) * rd);
      vec3 q = position + (vec3(n3(position * 1.3 + uT * 0.35), n3(position * 1.3 + 9.0 - uT * 0.3), n3(position * 1.3 + 31.0)) - 0.5) * 0.16; vec3 p = mix(storm, q, e); p.x += sin(p.y * 0.5 + uT) * 2.0 * e * (1.0 - e);
      vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; float tw = 0.6 + 0.4 * sin(uT * 4.0 + seed.x * 80.0);
      gl_PointSize = uSize * (0.9 + seed.w * 1.5 + (1.0 - e) * 2.2) * 46.0 / -m.z; c = mix(seed.y < 0.6 ? vec3(1.0, 0.92, 0.1) : uHot, uNeon, e * step(0.12, seed.z)); a = uAlpha * tw * mix(0.45, 0.62, e); }`,
    fragmentShader: 'varying vec3 c; varying float a; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * a * smoothstep(1.0, 0.0, d) * 2.4, 1.0); }' })); pts.frustumCulled = false; return pts;
}
function embers(n) {
  const r = rng(3), p = Float32Array.from({ length: n * 3 }, r), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: fx, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float uT, uPx; varying float a; varying vec3 c; uniform vec3 uHot; void main() { vec3 q = position; float v = fract(q.x * 37.1) ; q.y = fract(q.y + uT * (0.012 + v * 0.03)); vec3 w = (q - vec3(0.5, 0.32, 0.5)) * vec3(30.0, 28.0, 30.0); w.xz += vec2(sin(uT * 0.4 + q.x * 40.0), cos(uT * 0.33 + q.z * 40.0)) * 0.7; vec4 m = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * m; a = (0.35 + 0.65 * sin(uT * (1.0 + v * 3.0) + q.z * 60.0)) * smoothstep(0.0, 0.1, q.y) * smoothstep(1.0, 0.8, q.y); gl_PointSize = uPx * (2.0 + v * 5.0) * 24.0 / -m.z; c = v > 0.55 ? vec3(1.0, 0.8, 0.1) : uHot; }', fragmentShader: 'varying float a; varying vec3 c; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * max(a, 0.0) * pow(max(0.0, 1.0 - d), 1.6) * 1.6, 1.0); }' })); m.frustumCulled = false; return m;
}

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uGlitch: { value: 0 }, uAb: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uWave: { value: new THREE.Vector4(0.5, 0.5, 9, 0) }, uDim: { value: 0 }, uLens: fx.uLens, uNeon: fx.uNeon },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT, uGlitch, uAb, uDim; uniform vec2 uRes; uniform vec4 uWave, uLens; uniform vec3 uNeon;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 aces(vec3 x) { x *= 0.92; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec2 u = vUv, asp = vec2(uRes.x / uRes.y, 1.0); float tick = floor(uT * 18.0);
      float band = floor(u.y * 26.0 + h(vec2(tick, 2.0)) * 9.0), g = step(1.0 - uGlitch * 0.55, h(vec2(band, tick))); u.x += g * (h(vec2(band, tick + 5.0)) - 0.5) * 0.14 * uGlitch;
      vec2 d = (u - uWave.xy) * asp; float l = length(d), w = exp(-pow((l - uWave.z) * 13.0, 2.0)) * uWave.w; u -= d / max(l, 1e-3) / asp * w * 0.03;
      vec2 c = u - 0.5; float r2 = dot(c, c); vec2 ab = c * r2 * 0.016 * uAb + vec2(0.012 * uGlitch * (g + 0.25), 0.0) + d * w * 0.03;
      vec3 col = vec3(texture2D(tDiffuse, u + ab).r, texture2D(tDiffuse, u).g, texture2D(tDiffuse, u - ab).b); col += uNeon * w * 0.35;
      if (uLens.w > 0.01) { vec2 q = gl_FragCoord.xy - uLens.xy; float k = length(q) - uLens.z, a = atan(q.y, q.x), px = uRes.y / 900.0; // scanner ring
        float ring = smoothstep(1.6 * px, 0.0, abs(k)) * 0.9 + smoothstep(1.2 * px, 0.0, abs(k - 9.0 * px)) * step(fract((a + uT * 0.5) * 0.4775), 0.22) + step(abs(k - 5.0 * px), 3.0 * px) * step(0.93, fract(a * 11.459)) * 0.8;
        float inside = step(k, 0.0); col += uNeon * (ring + inside * (0.018 + 0.05 * smoothstep(24.0 * px, 0.0, abs(q.y - sin(uT * 1.6) * uLens.z)))) * uLens.w; }
      col = aces(col * mix(1.0, 0.28, uDim)); col = pow(col, vec3(1.0 / 2.2)); col = mix(vec3(dot(col, vec3(0.3, 0.6, 0.1))), col, 1.12); col = (col - 0.5) * 1.05 + 0.5;
      col *= 1.0 - smoothstep(0.16, 0.62, r2) * 0.75; col += (h(gl_FragCoord.xy + fract(uT) * 91.0) - 0.5) * 0.045; col *= 0.975 + 0.025 * sin(gl_FragCoord.y * 2.1);
      gl_FragColor = vec4(max(col, 0.0), 1.0); }`,
};

export function createWorld(canvas, { small, calm }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = !small; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.environment = neonRoom(renderer); scene.environmentIntensity = 1.05;
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 900);
  const lights = new THREE.Group(); scene.add(lights); // turns with the camera: the body is always lit like on a poster
  const light = (c, k, x, y, z) => { const l = new THREE.DirectionalLight(c, k); l.position.set(x, y, z); lights.add(l, l.target); return l; };
  const key = light(0xffeedd, 2.3, -9, 13, 15); light(RED, 3.6, 13, 5, -7); light(CYAN, 3.2, -13, 7, -8); light(0x5a7cff, 0.35, 4, -8, 9);
  if (!small) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -11, right: 11, top: 12, bottom: -12, near: 5, far: 45 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.035; key.shadow.radius = 4; key.target.position.y = 5; }
  scene.add(city(small), pad(), embers(small ? 120 : 280)); const wet = rain(small ? 700 : 1900); if (!calm) scene.add(wet);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 })), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.6, 0.85), grade = new ShaderPass(GRADE); Object.assign(grade.uniforms, { uLens: fx.uLens, uNeon: fx.uNeon }); // the pass clones its uniforms, these two are shared
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(grade);
  const world = { renderer, scene, camera, lights, composer, bloom, grade, ratio: Math.min(devicePixelRatio, 1.5), W: 1, H: 1,
    resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, d = world.ratio; world.W = w; world.H = h; renderer.setPixelRatio(d); renderer.setSize(w, h, false); composer.setPixelRatio(d); composer.setSize(w, h); grade.uniforms.uRes.value.set(w * d, h * d); fx.uPx.value = d; camera.aspect = w / h; } };
  return world;
}
