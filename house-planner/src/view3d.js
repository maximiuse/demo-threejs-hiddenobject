// 3D-просмотр: сцена, свет, камера и управление. Кадры рисуются только при изменениях — телефон не греется.
import * as THREE from '../lib/three.min.js';
import { OrbitControls } from '../lib/three.min.js';
import { CEILING } from './layout.js';
import { buildHouse, GROUND } from './build3d/house.js';
import { setAnisotropy } from './build3d/materials.js';

const MODES = {
  outside: { azimuth: 0.5, polar: 1.3, minPolar: 0.5, maxPolar: 1.5 },
  inside: { azimuth: 0.3, polar: 0.72, minPolar: 0.12, maxPolar: 1.18 },
};
const FOV = 30;

export class View3D {
  constructor(host, { onTurned } = {}) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setAnisotropy(this.renderer.capabilities.getMaxAnisotropy());
    host.append(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120);
    this.sky = new THREE.HemisphereLight('#ffffff', '#dcdad5', 2.1);
    this.sun = new THREE.DirectionalLight('#fff6e8', 1.9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2 }));
    this.ground.position.y = GROUND;
    this.ground.receiveShadow = true;
    this.scene.add(this.sky, this.sun, this.sun.target, this.ground);
    // Срез по потолку для вида Inside. Плоскость есть всегда, меняется только высота: смена числа плоскостей
    // заставила бы three.js пересобирать шейдеры при каждом переключении вида
    this.clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
    this.renderer.clippingPlanes = [this.clip];

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enablePan: false, enableDamping: true, dampingFactor: 0.12, rotateSpeed: 0.8, zoomSpeed: 0.8 });
    this.controls.addEventListener('change', () => this.#invalidate());
    this.controls.addEventListener('start', () => {
      this.turning = null;
      onTurned?.();
    });
    this.mode = 'outside';
    this.key = '';
    this.resizer = new ResizeObserver(() => this.#resize());
    this.resizer.observe(host);
    this.renderer.domElement.addEventListener('webglcontextrestored', () => this.#invalidate());
  }

  show(state, layout, catalog, mode) {
    const next = buildHouse(state, layout, catalog);
    if (this.house) {
      this.scene.remove(this.house.root);
      this.house.root.traverse((o) => o.geometry?.dispose());
    }
    this.house = next;
    this.layout = layout;
    this.scene.add(next.root);
    this.mode = mode;
    const inside = mode === 'inside';
    next.outside.visible = !inside;
    this.clip.constant = inside ? CEILING : 1000;
    this.ground.visible = !inside;

    // Камеру переставляем, только когда сменился вид или габариты, — отделку удобно сравнивать с одного места
    const key = [mode, state.size, ...(inside ? [] : [state.roof, state.terrace])].join();
    if (key !== this.key) {
      const sameMode = this.key.startsWith(`${mode},`);
      this.key = key;
      this.#frame(sameMode);
    }
    this.#invalidate();
  }

  /** Повернуть дом на 45° влево (−1) или вправо (+1). */
  turn(dir) {
    const from = this.controls.getAzimuthalAngle();
    const to = (this.turning?.to ?? from) - (dir * Math.PI) / 4;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.#place(to, this.controls.getPolarAngle(), this.#fit(to, this.controls.getPolarAngle()));
      this.#invalidate();
      return;
    }
    this.turning = { from, to, r0: this.controls.getDistance(), start: performance.now() };
    this.#invalidate();
  }

  resetCamera() {
    this.turning = null;
    this.#frame(false);
    this.#invalidate();
  }

  dispose() {
    this.resizer.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  #bounds() {
    const { L, depth, terrace, roof } = this.layout;
    const inside = this.mode === 'inside';
    const ov = inside ? 0 : roof.overhang;
    const z1 = Math.max(depth + ov, !terrace ? this.layout.W + 0.6 : inside ? 0 : terrace.z1 + 0.6);
    return new THREE.Box3(new THREE.Vector3(-ov, GROUND, -ov), new THREE.Vector3(L + ov, inside ? CEILING : roof.top + 0.2, z1));
  }

  #frame(keepAngle) {
    const m = MODES[this.mode];
    const c = this.controls;
    c.minPolarAngle = m.minPolar;
    c.maxPolarAngle = m.maxPolar;
    const box = this.#bounds();
    box.getCenter(c.target);
    const size = box.getSize(new THREE.Vector3());
    const r = Math.hypot(size.x, size.z) / 2 + 1.5;
    this.sun.target.position.copy(c.target);
    this.sun.position.copy(c.target).add(new THREE.Vector3(-0.32, 0.95, 0.75).multiplyScalar(this.mode === 'inside' ? 16 : 18));
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 2, far: 40 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.color.set(this.mode === 'inside' ? '#ffffff' : '#fff6e8');
    this.sky.intensity = this.mode === 'inside' ? 2.75 : 2.05;
    this.sun.intensity = this.mode === 'inside' ? 1.0 : 2.0;
    // У Г-образного дома вход виден слева от крыла
    const azimuth = keepAngle ? c.getAzimuthalAngle() : this.layout.wing && this.mode === 'outside' ? -m.azimuth : m.azimuth;
    const polar = keepAngle ? c.getPolarAngle() : m.polar;
    const d = this.#fit(azimuth, polar);
    c.minDistance = d * 0.3;
    c.maxDistance = d * 1.7;
    this.#place(azimuth, polar, d);
  }

  /** Расстояние, с которого дом целиком помещается в кадр с полями под кнопки. */
  #fit(azimuth, polar) {
    const box = this.#bounds();
    const back = new THREE.Vector3().setFromSphericalCoords(1, polar, azimuth);
    const right = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
    const up = back.clone().cross(right);
    const h = this.host.clientHeight || 1;
    const tanV = Math.tan((FOV * Math.PI) / 360);
    const tanH = tanV * this.camera.aspect * 0.93;
    const tanUse = tanV * Math.max(0.6, 1 - 130 / h);
    let d = 1;
    const p = new THREE.Vector3();
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      p.set(x, y, z).sub(this.controls.target);
      d = Math.max(d, p.dot(back) + Math.max(Math.abs(p.dot(right)) / tanH, Math.abs(p.dot(up)) / tanUse));
    }
    return d;
  }

  #place(azimuth, polar, distance) {
    this.camera.position.setFromSphericalCoords(distance, polar, azimuth).add(this.controls.target);
    this.controls.update();
  }

  #resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    const before = this.camera.aspect;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.layout && Math.abs(before - this.camera.aspect) > 0.01) this.#frame(true);
    this.#draw();
  }

  #invalidate() {
    this.pending ??= requestAnimationFrame((t) => {
      this.pending = null;
      this.#step(t);
    });
  }

  #step(now) {
    if (this.turning) {
      const { from, to, r0, start } = this.turning;
      const t = Math.min(1, Math.max(0, (now - start) / 380));
      const k = 1 - (1 - t) ** 3;
      const polar = this.controls.getPolarAngle();
      const azimuth = from + (to - from) * k;
      if (t >= 1) this.turning = null;
      this.#place(azimuth, polar, r0 + (this.#fit(to, polar) - r0) * k);
      if (this.turning) this.#invalidate();
    } else if (this.controls.update()) this.#invalidate();
    this.#draw();
  }

  #draw() {
    if (!this.house) return;
    // Внутри прячем наружные стены, которые оказались между камерой и комнатами
    const inside = this.mode === 'inside';
    for (const { group, normal, plane } of this.house.walls) {
      const side = normal[0] ? (this.camera.position.x - plane) * normal[0] : (this.camera.position.z - plane) * normal[1];
      group.visible = !inside || side < 0;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
