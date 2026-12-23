// Lightweight copies of the baked assemblies for the landing page: fewer triangles, meshopt compression.
//   npm run web      public/model/*.glb  ->  src/landing/model/*.glb
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { reorder, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { statSync } from 'node:fs';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const KEEP = { hair: 0.2, skin: 0.3, fabric: 0.25, leather: 0.35, leatherDark: 0.35 }, ERROR = { hair: 0.02 }; // share of triangles per material, the rest keeps 0.55
const file = (dir, n) => new URL(`../${dir}/${n}.glb`, import.meta.url).pathname;
let sum = 0, tris = 0;
for (const name of ['head', 'torso', 'jacket', 'chest', 'armL', 'armR']) {
  const doc = await io.read(file('public/model', name));
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), col = prim.getAttribute('COLOR_0'), n = pos.getCount(), mat = prim.getMaterial()?.getName() ?? '';
    const P = new Float32Array(n * 3), A = new Float32Array(n * 6), v = [];
    for (let i = 0; i < n; i++) { pos.getElement(i, v); P.set(v.slice(0, 3), i * 3); nor.getElement(i, v); A.set(v.slice(0, 3), i * 6); if (col) { col.getElement(i, v); A.set(v.slice(0, 3), i * 6 + 3); } }
    const idx = Uint32Array.from(prim.getIndices().getArray()); tris += idx.length / 3;
    if (idx.length < 900) continue;
    const goal = Math.floor((idx.length * (KEEP[mat] ?? 0.55)) / 3) * 3, w = 0.35;
    const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, A, 6, [w, w, w, w, w, w], null, goal, ERROR[mat] ?? 0.006, []);
    const used = new Int32Array(n).fill(-1); let k = 0; for (const i of out) if (used[i] < 0) used[i] = k++;
    for (const sem of prim.listSemantics()) { const a = prim.getAttribute(sem), s = a.getElementSize(), src = a.getArray(), dst = new src.constructor(k * s); for (let i = 0; i < n; i++) if (used[i] >= 0) for (let c = 0; c < s; c++) dst[used[i] * s + c] = src[i * s + c]; prim.setAttribute(sem, a.clone().setArray(dst)); }
    prim.setIndices(prim.getIndices().clone().setArray(Uint32Array.from(out, (i) => used[i])));
  }
  await doc.transform(prune(), reorder({ encoder: MeshoptEncoder, target: 'size' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  let left = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) left += p.getIndices().getCount() / 3;
  await io.write(file('src/landing/model', name), doc); const size = statSync(file('src/landing/model', name)).size; sum += size;
  console.log(`${name.padEnd(7)} ${(size / 1e6).toFixed(2)} MB  ${Math.round(left / 1000)}k tris`);
}
console.log(`total   ${(sum / 1e6).toFixed(2)} MB`);
