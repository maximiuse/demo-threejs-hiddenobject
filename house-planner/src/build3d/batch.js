// Накопитель геометрии: складывает грани по материалам в один меш на материал, чтобы дом рисовался за десятки, а не сотни вызовов.
import * as THREE from '../../lib/three.min.js';

const v = new THREE.Vector3();
const n3 = new THREE.Matrix3();

export class Batch {
  constructor({ cast = true, receive = true } = {}) {
    this.parts = new Map();
    this.matrix = new THREE.Matrix4();
    this.cast = cast;
    this.receive = receive;
  }

  /** Рисовать в местных координатах: поворот вокруг y и перенос. */
  at(x, y, z, angle = 0, fn) {
    const saved = this.matrix.clone();
    this.matrix.multiply(new THREE.Matrix4().makeRotationY(angle).setPosition(x, y, z));
    fn(this);
    this.matrix.copy(saved);
    return this;
  }

  #part(mat) {
    if (!this.parts.has(mat)) this.parts.set(mat, { p: [], n: [], u: [] });
    return this.parts.get(mat);
  }

  /** Четырёхугольник a-b-c-d против часовой стрелки, если смотреть на лицевую сторону. Текстура — в метрах от точки a. */
  quad(mat, a, b, c, d, uv) {
    const part = this.#part(mat);
    const [A, B, C, D] = [a, b, c, d].map((p) => new THREE.Vector3(...p));
    const ab = B.clone().sub(A);
    const ad = D.clone().sub(A);
    const normal = ab.clone().cross(C.clone().sub(A)).normalize();
    if (!normal.lengthSq()) normal.copy(ab).cross(ad).normalize();
    if (!uv) {
      const U = ab.normalize();
      const V = normal.clone().cross(U);
      uv = [A, B, C, D].map((p) => [v.copy(p).sub(A).dot(U), v.dot(V)]);
    }
    n3.getNormalMatrix(this.matrix);
    normal.applyMatrix3(n3).normalize();
    for (const p of [A, B, C, D]) p.applyMatrix4(this.matrix);
    [[A, 0], [B, 1], [C, 2], [A, 0], [C, 2], [D, 3]].forEach(([p, i]) => {
      part.p.push(p.x, p.y, p.z);
      part.n.push(normal.x, normal.y, normal.z);
      part.u.push(uv[i][0], uv[i][1]);
    });
  }

  /** Брус между двумя углами. */
  box(mat, x0, y0, z0, x1, y1, z1) {
    const q = (a, b, c, d, uv) => this.quad(mat, a, b, c, d, uv);
    const w = x1 - x0;
    const h = y1 - y0;
    const d = z1 - z0;
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [[0, 0], [w, 0], [w, h], [0, h]]);
    q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [[0, 0], [w, 0], [w, h], [0, h]]);
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [[0, 0], [d, 0], [d, h], [0, h]]);
    q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [[0, 0], [d, 0], [d, h], [0, h]]);
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [[0, 0], [w, 0], [w, d], [0, d]]);
    q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [[0, 0], [w, 0], [w, d], [0, d]]);
    return this;
  }

  /** Брус, стоящий на y, с центром в плане (x, z). */
  block(mat, x, y, z, w, h, d) {
    return this.box(mat, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2);
  }

  geometry(mat, geom, x = 0, y = 0, z = 0) {
    const g = (geom.index ? geom.toNonIndexed() : geom).translate(x, y, z).applyMatrix4(this.matrix);
    const part = this.#part(mat);
    for (const i of g.attributes.position.array) part.p.push(i);
    for (const i of g.attributes.normal.array) part.n.push(i);
    for (const i of g.attributes.uv.array) part.u.push(i);
    g.dispose();
    return this;
  }

  cylinder(mat, x, y, z, r, h, r2 = r, seg = 20) {
    return this.geometry(mat, new THREE.CylinderGeometry(r2, r, h, seg), x, y + h / 2, z);
  }

  build() {
    const group = new THREE.Group();
    for (const [mat, { p, n, u }] of this.parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = this.cast && !mat.transparent;
      mesh.receiveShadow = this.receive && !mat.transparent;
      if (mat.transparent) mesh.renderOrder = 1;
      group.add(mesh);
    }
    return group;
  }
}
