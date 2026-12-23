// Builds every assembly from its SDF description and writes public/model/<name>.glb
//   npm run bake                 all assemblies
//   npm run bake -- head armL    only the named ones
//   RES=2 npm run bake           coarse draft
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { writeFileSync, mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const ALL = ['head', 'torso', 'jacket', 'chest', 'armL', 'armR'];
const { jobs, resetKit } = await import('../model/kit.js');
const load = async (name) => (await import(`../model/parts/${name}.js`)).default;

if (!isMainThread) {
  const lists = new Map();
  parentPort.on('message', async ({ name, i }) => {
    if (!lists.has(name)) { jobs.mode = 'collect'; jobs.list = []; resetKit(); (await load(name))(); lists.set(name, jobs.list); }
    const t = performance.now(), { label, fn } = lists.get(name)[i];
    try {
      const g = fn(), r = {};
      for (const a of ['position', 'normal', 'color']) r[a] = Float32Array.from(g.attributes[a].array);
      r.index = Uint32Array.from(g.index.array);
      parentPort.postMessage({ name, i, label, r, ms: performance.now() - t }, Object.values(r).map((a) => a.buffer));
    } catch (e) { parentPort.postMessage({ name, i, label, error: e.message }); }
  });
} else {
  const out = fileURLToPath(new URL('../public/model/', import.meta.url)), t0 = performance.now();
  mkdirSync(out, { recursive: true });
  const names = process.argv.slice(2).length ? process.argv.slice(2) : ALL, queue = [], results = {}, errors = [], slow = [];
  for (const name of names) { jobs.mode = 'collect'; jobs.list = []; resetKit(); (await load(name))(); results[name] = []; jobs.list.forEach((_, i) => queue.push({ name, i })); }
  await Promise.all(Array.from({ length: Math.min(queue.length, Math.max(1, availableParallelism() - 1)) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url)), next = () => { const q = queue.shift(); if (q) w.postMessage(q); else { w.terminate(); done(); } };
    w.on('message', (m) => { if (m.error) errors.push(`${m.name} #${m.i} ${m.label}: ${m.error}`); else results[m.name][m.i] = m.r; slow.push(m); next(); });
    w.on('error', fail); next();
  })));
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

  const warn = console.warn; console.warn = (...a) => { if (!String(a[0]).includes('normalized normal')) warn(...a); };
  globalThis.FileReader = class { // the exporter only needs this reader
    readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); }
  };
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  for (const name of names) {
    Object.assign(jobs, { mode: 'build', results: results[name], next: 0 }); resetKit();
    const root = (await load(name))(); let tris = 0, nodes = 0;
    root.traverse((o) => { if (o.isMesh) tris += o.geometry.index.count / 3; else nodes++; });
    const buf = await new GLTFExporter().parseAsync(root, { binary: true });
    writeFileSync(`${out}${name}.glb`, Buffer.from(buf));
    console.log(`${name.padEnd(7)} ${(buf.byteLength / 1e6).toFixed(2)} MB  ${Math.round(tris / 1000)}k tris  ${nodes} nodes`);
  }
  slow.sort((a, b) => b.ms - a.ms);
  console.log(`done in ${((performance.now() - t0) / 1000).toFixed(1)} s, slowest: ${slow.slice(0, 5).map((m) => `${m.label} ${(m.ms / 1000).toFixed(1)}s`).join(', ')}`);
}
