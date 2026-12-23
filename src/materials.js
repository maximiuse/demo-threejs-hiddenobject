import * as THREE from 'three';

// ---------- tiling detail textures: RG = slope, B = albedo variation, A = roughness variation ----------
const SIZE = 512;
const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const fract = (v) => v - Math.floor(v);

function tileNoise(cells, seed) {
  const r = seeded(seed), g = Float32Array.from({ length: cells * cells }, r), f = (t) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = fract(u) * cells, y = fract(v) * cells, i = x | 0, j = y | 0, a = f(x - i), b = f(y - j), at = (p, q) => g[(q % cells) * cells + (p % cells)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}
function tileWorley(cells, seed) {
  const r = seeded(seed), px = Float32Array.from({ length: cells * cells }, r), py = Float32Array.from({ length: cells * cells }, r);
  return (u, v) => {
    const x = fract(u) * cells, y = fract(v) * cells, i = x | 0, j = y | 0; let a = 9, b = 9;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
      const k = ((j + q + cells) % cells) * cells + ((i + p + cells) % cells), d = Math.hypot(i + p + px[k] - x, j + q + py[k] - y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return [a, b];
  };
}
function detailTexture(fn, strength) { // fn(u, v) => [height, albedo, roughness]
  const h = new Float32Array(SIZE * SIZE), data = new Uint8Array(SIZE * SIZE * 4), n = SIZE, c = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const [a, b, r] = fn(x / n, y / n); h[i] = a; data[i * 4 + 2] = c(b); data[i * 4 + 3] = c(r); }
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    data[i * 4] = c(0.5 + (h[y * n + ((x + n - 1) % n)] - h[y * n + ((x + 1) % n)]) * strength);
    data[i * 4 + 1] = c(0.5 + (h[((y + n - 1) % n) * n + x] - h[((y + 1) % n) * n + x]) * strength);
  }
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
const makers = {
  leather: () => { const w = tileWorley(40, 3), w2 = tileWorley(17, 9), n = tileNoise(6, 4); return detailTexture((u, v) => { const [a, b] = w(u, v), [c, d] = w2(u, v), e = Math.min(1, (b - a) * 2.4), g = Math.min(1, (d - c) * 3); return [e * 0.7 + g * 0.3, 0.42 + e * 0.12 + n(u, v) * 0.12, 0.62 - e * 0.22 + (n(v, u) - 0.5) * 0.35]; }, 1.5); },
  metal: () => { // smudges plus fine random scratches
    const n = tileNoise(5, 1), m = tileNoise(23, 2), f = tileNoise(180, 5), s = new Float32Array(SIZE * SIZE), r = seeded(7);
    for (let i = 0; i < 260; i++) { let x = r() * SIZE, y = r() * SIZE, a = r() * 6.28; const l = 12 + r() * r() * 150, q = 0.15 + r() * 0.7; for (let t = 0; t < l; t++) { s[((y | 0) & 511) * SIZE + ((x | 0) & 511)] = q * Math.sin((t / l) * 3.14); a += (r() - 0.5) * 0.03; x += Math.cos(a) + SIZE; y += Math.sin(a) + SIZE; x %= SIZE; y %= SIZE; } }
    return detailTexture((u, v) => { const k = s[((v * SIZE) | 0) * SIZE + ((u * SIZE) | 0)], b = n(u, v) * 0.6 + m(u, v) * 0.4; return [-k * 0.5 + f(u, v) * 0.05, 0.42 + b * 0.16 + k * 0.25, 0.3 + b * 0.4 + k * 0.25]; }, 0.9);
  },
  carbon: () => { const N = 16; return detailTexture((u, v) => { const i = Math.floor(u * N), j = Math.floor(v * N), x = fract(u * N), y = fract(v * N), over = (((i + j) % 4) + 4) % 4 < 2, t = over ? y : x, fib = Math.sin((over ? y : x) * 6.283 * 7) * 0.05; return [Math.sin(t * Math.PI) + fib, over ? 0.72 : 0.3, 0.42]; }, 0.75); },
  fabric: () => { const N = 64, n = tileNoise(9, 2); return detailTexture((u, v) => { const x = fract(u * N), y = fract(v * N * 0.5 + (Math.floor(u * N) % 2) * 0.5); return [Math.sin(x * Math.PI) * 0.6 + Math.sin(y * Math.PI) * 0.4, 0.38 + 0.2 * Math.sin(x * Math.PI) + n(u, v) * 0.1, 0.5]; }, 0.55); },
  webbing: () => { const N = 28; return detailTexture((u, v) => { const i = Math.floor(u * N), x = fract(u * N), y = fract(v * N + (i % 2) * 0.5), h = Math.sin(x * Math.PI) * Math.pow(Math.sin(y * Math.PI), 0.5); return [h, 0.25 + h * 0.4, 0.5]; }, 0.8); },
  skin: () => { const w = tileWorley(60, 8), n = tileNoise(9, 3), m = tileNoise(40, 6); return detailTexture((u, v) => { const [a, b] = w(u, v), e = Math.min(1, (b - a) * 2.2); return [e * 0.6 + m(u, v) * 0.4, 0.44 + n(u, v) * 0.12, 0.45 + (1 - e) * 0.16 + (n(v, u) - 0.5) * 0.2]; }, 0.7); },
};
const cache = new Map();
const detail = (k) => { if (!cache.has(k)) cache.set(k, makers[k]()); return cache.get(k); };

// ---------- library ----------
// d: [texture, tiles per unit, bump, albedo amount, roughness amount]
const LIB = {
  skin: { color: 0xffffff, roughness: 0.5, sheen: 0.35, sheenRoughness: 0.5, sheenColor: 0xff8866, specularIntensity: 0.55, env: 0.75, d: ['skin', 0.9, 0.3, 0.35, 0.5] },
  hair: { color: 0xffffff, roughness: 0.55, sheen: 0.15, sheenColor: 0xffd9a0, specularIntensity: 0.4, env: 0.8 },
  eye: { color: 0xffffff, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, env: 0.9 },
  bone: { color: 0x8d9092, roughness: 0.55, metalness: 0.35, d: ['metal', 0.35, 0.3, 0.6, 0.5] },
  steel: { color: 0x94989c, roughness: 0.38, metalness: 1, d: ['metal', 0.45, 0.16, 0.5, 0.6] },
  gun: { color: 0x5d6065, roughness: 0.4, metalness: 1, d: ['metal', 0.45, 0.18, 0.7, 0.6] },
  black: { color: 0x2a2c2f, roughness: 0.45, metalness: 0.6, d: ['metal', 0.3, 0.16, 0.7, 0.5] },
  brass: { color: 0x94743f, roughness: 0.3, metalness: 1, d: ['metal', 0.4, 0.3, 0.6, 0.6] },
  copper: { color: 0x7d4a26, roughness: 0.4, metalness: 0.6, clearcoat: 0.4, clearcoatRoughness: 0.3 },
  rubber: { color: 0x1b1c1e, roughness: 0.55, metalness: 0.1 },
  chromeRod: { color: 0xd4d8dc, roughness: 0.1, metalness: 1 },
  carbon: { color: 0x35383c, roughness: 0.36, metalness: 0.6, clearcoat: 0.6, clearcoatRoughness: 0.2, d: ['carbon', 1.15, 0.3, 1.0, 0] },
  leather: { color: 0x202124, roughness: 0.43, specularIntensity: 0.9, sheen: 0.15, sheenColor: 0x8894a0, d: ['leather', 0.8, 0.2, 0.7, 0.55] },
  leatherDark: { color: 0x131416, roughness: 0.55, d: ['leather', 0.8, 0.2, 0.7, 0.55] },
  fabric: { color: 0x22252a, roughness: 0.92, sheen: 0.4, sheenColor: 0x5a6068, sheenRoughness: 0.6, d: ['fabric', 0.5, 0.5, 1.2, 0] },
  webbing: { color: 0x2b2c2d, roughness: 0.82, d: ['webbing', 0.8, 0.7, 1.2, 0] },
  paintAmber: { color: 0xc98a1c, roughness: 0.5, metalness: 0.3 },
  paintRed: { color: 0xa8391c, roughness: 0.5, metalness: 0.3 },
  glassTeal: { color: 0x0e3f42, roughness: 0.12, metalness: 0.2, emissive: 0x1a8f92, emissiveIntensity: 0.5 },
  ledAmber: { color: 0x000000, roughness: 0.4, emissive: 0xffa64a, emissiveIntensity: 2.6 },
  ledCyan: { color: 0x000000, roughness: 0.4, emissive: 0x3fc8d4, emissiveIntensity: 1.1 },
};
export const MATERIAL_NAMES = Object.keys(LIB);

function build(name, tint) {
  const { d, env = 1, color, ...p } = LIB[name] ?? LIB.gun, m = new THREE.MeshPhysicalMaterial({ ...p, color: new THREE.Color(color).multiplyScalar(1.6), vertexColors: true, envMapIntensity: env });
  m.name = name;
  if (tint) { m.emissive = new THREE.Color(tint); m.emissiveIntensity = 0.3; }
  if (d) {
    const u = { dMap: { value: detail(d[0]) }, dK: { value: new THREE.Vector4(d[1], d[2], d[3], d[4]) } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP0; varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP0 = position; vN0 = normal;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP0; varying vec3 vN0; uniform sampler2D dMap; uniform vec4 dK; uniform mat3 normalMatrix;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 dN = normalize(vN0), dW = pow(abs(dN), vec3(5.0)); dW /= dW.x + dW.y + dW.z;
          vec4 dX = texture2D(dMap, vP0.zy * dK.x), dY = texture2D(dMap, vP0.xz * dK.x), dZ = texture2D(dMap, vP0.xy * dK.x);
          vec4 dS = dX * dW.x + dY * dW.y + dZ * dW.z;
          diffuseColor.rgb *= max(0.0, 1.0 + (dS.b - 0.5) * dK.z);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (dS.a - 0.5) * dK.w, 0.05, 1.0);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 dB = dW.x * vec3(0.0, dX.g - 0.5, dX.r - 0.5) + dW.y * vec3(dY.r - 0.5, 0.0, dY.g - 0.5) + dW.z * vec3(dZ.r - 0.5, dZ.g - 0.5, 0.0);
          normal = normalize(normalMatrix * normalize(dN + dB * 2.0 * dK.y)) * faceDirection;`);
    };
    m.customProgramCacheKey = () => `detail`;
  }
  return m;
}
const lib = new Map();
/** Shared material by name; 'tint' variants are used for highlighting. */
export const material = (name, tint = null) => { const k = `${name}|${tint}`; if (!lib.has(k)) lib.set(k, build(name, tint)); return lib.get(k); };

/** Fresnel shell for the x-ray view. */
export const ghost = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(0xcfe3ea) } },
  vertexShader: 'varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform vec3 c; varying vec3 n, v; void main() { float f = 1.0 - abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(c, 0.03 + 0.42 * pow(f, 2.5)); }',
});
