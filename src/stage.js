import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SceneAOPass } from './aoPass.js';

/** Photo studio: soft boxes baked into the environment, one shadow casting key light. */
function studio(renderer) {
  const s = new THREE.Scene(), room = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })), p = room.geometry.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const v = 0.1 + 0.3 * Math.pow(Math.max(0, p.getY(i) / 20 * 0.5 + 0.5), 1.6); c.push(v, v * 1.02, v * 1.05); }
  room.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); s.add(room);
  const soft = (x, y, z, w, h, k, col = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  soft(-9, 7, 9, 6, 7, 3.6); soft(10, 4, 7, 3, 10, 3.6); soft(0, 14, 0, 10, 7, 3.4); soft(-13, 1, -5, 3, 12, 4, 0xeaf3ff); soft(12, 2, -8, 3, 12, 4, 0xeaf3ff); soft(0, 3, -14, 10, 3, 2); soft(0, -9, 10, 9, 3, 0.7, 0xffe8d0);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.015).texture; g.dispose(); return t;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x686d70); scene.environment = studio(renderer); scene.environmentIntensity = 0.85;
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  const key = new THREE.DirectionalLight(0xfff4e8, 2.3); key.position.set(-9, 20, 16); key.target.position.set(0, 6, 0); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 5, far: 50 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(0xdcebff, 1.5); rim.position.set(12, 13, -14); scene.add(key, key.target, rim);
  const controls = new OrbitControls(camera, canvas); Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 4, maxDistance: 90 });

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })), ao = new SceneAOPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.28, 0.45, 1.0);
  composer.addPass(ao); composer.addPass(bloom); composer.addPass(new OutputPass());

  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(devicePixelRatio, 2); if (!w || !h) return; renderer.setPixelRatio(d); renderer.setSize(w, h, false); composer.setPixelRatio(d); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(canvas); resize();
  return { renderer, scene, camera, controls, composer, ao, bloom, key };
}
