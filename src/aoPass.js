import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Renders the scene and darkens creases with half resolution ambient occlusion taken from its depth. */
export class SceneAOPass extends Pass {
  constructor(scene, camera, { radius = 0.6, intensity = 1.0 } = {}) {
    super();
    this.scene = scene; this.camera = camera; this.strength = intensity;
    this.beauty = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    const o = { type: THREE.UnsignedByteType, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o);
    const head = `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 pInv; uniform vec2 px;
      vec3 vp(vec2 uv) { vec4 p = pInv * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;
    const u = () => ({ tDepth: { value: this.beauty.depthTexture }, pInv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() } });
    this.ao = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...u(), radius: { value: radius }, pScale: { value: 1 } }, vertexShader: vert, fragmentShader: `${head} uniform float radius, pScale;
      void main() {
        if (texture2D(tDepth, vUv).x >= 1.0) { gl_FragColor = vec4(1.0); return; }
        vec3 p = vp(vUv), l = vp(vUv - vec2(px.x, 0.0)), r = vp(vUv + vec2(px.x, 0.0)), d = vp(vUv - vec2(0.0, px.y)), t = vp(vUv + vec2(0.0, px.y));
        vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(d.z - p.z) < abs(t.z - p.z) ? p - d : t - p, n = normalize(cross(dx, dy));
        float ph = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, sum = 0.0;
        vec2 sr = vec2(px.x / px.y, 1.0) * radius * pScale / -p.z;
        for (int i = 0; i < 16; i++) {
          float f = (float(i) + 0.5) / 16.0, an = ph + float(i) * 2.39996; vec3 q = vp(vUv + sr * f * vec2(cos(an), sin(an))) - p; float m = length(q);
          sum += max(0.0, dot(n, q) / (m + 1e-4) - 0.12) * smoothstep(radius * 1.6, radius * 0.4, m);
        }
        gl_FragColor = vec4(vec3(clamp(1.0 - sum / 16.0 * 2.6, 0.0, 1.0)), 1.0);
      }` });
    this.blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...u(), tAO: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: vert, fragmentShader: `${head} uniform sampler2D tAO; uniform vec2 dir;
      void main() { float z = vp(vUv).z, s = 0.0, w = 0.0; for (int i = -4; i <= 4; i++) { vec2 q = vUv + dir * px * float(i); float k = exp(-float(i * i) / 9.0) * exp(-abs(vp(q).z - z) * 9.0); s += texture2D(tAO, q).x * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.0); }` });
    this.mix = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tMap: { value: this.beauty.texture }, tAO: { value: this.a.texture }, k: { value: intensity } }, vertexShader: vert, fragmentShader: `varying vec2 vUv; uniform sampler2D tMap, tAO; uniform float k;
      void main() { vec4 c = texture2D(tMap, vUv); float a = mix(1.0, texture2D(tAO, vUv).x, k); a = mix(a, 1.0, smoothstep(1.2, 2.5, max(c.r, max(c.g, c.b)))); gl_FragColor = vec4(c.rgb * mix(vec3(a), vec3(1.0), 0.0), c.a); }` });
    this.quad = new FullScreenQuad();
  }
  setSize(w, h) { this.beauty.setSize(w, h); const x = Math.max(1, w >> 1), y = Math.max(1, h >> 1); this.a.setSize(x, y); this.b.setSize(x, y); for (const m of [this.ao, this.blur]) m.uniforms.px.value.set(1 / x, 1 / y); }
  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.beauty); renderer.clear(); renderer.render(this.scene, this.camera);
    const draw = (m, t) => { this.quad.material = m; renderer.setRenderTarget(t); this.quad.render(renderer); };
    for (const m of [this.ao, this.blur]) m.uniforms.pInv.value.copy(this.camera.projectionMatrixInverse);
    this.ao.uniforms.pScale.value = this.camera.projectionMatrix.elements[5] * 0.5;
    draw(this.ao, this.a);
    this.blur.uniforms.tAO.value = this.a.texture; this.blur.uniforms.dir.value.set(1, 0); draw(this.blur, this.b);
    this.blur.uniforms.tAO.value = this.b.texture; this.blur.uniforms.dir.value.set(0, 1); draw(this.blur, this.a);
    this.mix.uniforms.k.value = this.strength; draw(this.mix, this.renderToScreen ? null : writeBuffer);
  }
}
