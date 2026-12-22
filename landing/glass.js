/* Glass lens, drawn in WebGL.
   Give it a square 2D canvas of what lies under the lens and it adds refraction,
   colour fringes, highlights and a shadow. The square spans 2.6 lens radii, so the
   rim has something to bend. The constructor throws if WebGL is not available. */
class Glass {
  static SPAN = 2.6;
  static PLAIN = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  constructor(canvas) {
    this.canvas = canvas;
    this.under = document.createElement('canvas');
    this.ctx = this.under.getContext('2d', { alpha: false });
    const gl = this.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) throw new Error('No WebGL');
    const shader = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 a; varying vec2 p; void main(){ p = vec2(a.x, -a.y) * 1.3; gl_Position = vec4(a, 0., 1.); }'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, Glass.FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a');
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.at = n => gl.getUniformLocation(prog, n);
    this.u = { tilt: this.at('tilt'), px: this.at('px'), blur: this.at('blur'), haze: this.at('haze'), cb: this.at('cb') };
  }

  /* radius in CSS px, density in device px per CSS px */
  size(radius, density) {
    const side = Math.round(radius * Glass.SPAN * density);
    this.radius = radius; this.density = density;
    if (this.canvas.width === side) return;
    this.canvas.width = this.canvas.height = this.under.width = this.under.height = side;
    this.canvas.style.width = this.canvas.style.height = radius * Glass.SPAN + 'px';
    this.gl.viewport(0, 0, side, side);
  }

  /* paint(ctx) draws in CSS px, with the centre of the lens at 0,0 */
  draw(paint, { tilt = [0, 0], blur = 0, haze = 0, matrix = Glass.PLAIN } = {}) {
    const { gl, u, ctx, under } = this, half = under.width / 2;
    ctx.setTransform(this.density, 0, 0, this.density, half, half);
    paint(ctx);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, under);
    gl.uniform2f(u.tilt, tilt[0], tilt[1]);
    gl.uniform1f(u.px, Glass.SPAN / under.width);
    gl.uniform1f(u.blur, blur); gl.uniform1f(u.haze, haze);
    // GLSL wants columns, the matrices are written as rows
    const m = matrix; gl.uniformMatrix3fv(u.cb, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

Glass.FRAG = `
precision highp float;
varying vec2 p;                 // position in lens radii, y points down
uniform sampler2D t;
uniform vec2 tilt;
uniform float px, blur, haze;
uniform mat3 cb;

vec3 tap(vec2 q) { return texture2D(t, q / 2.6 + .5).rgb; }

vec3 look(vec2 q) {
  if (blur <= 0.) return tap(q);
  vec3 s = tap(q); float n = 1.;
  for (int i = 0; i < 28; i++) {
    float f = float(i), a = f * 2.39996, d = sqrt((f + .5) / 28.);
    float w = 1. - d * .55;
    s += tap(q + vec2(cos(a), sin(a)) * d * blur) * w; n += w;
  }
  return s / n;
}

void main() {
  vec2 c = p - tilt * .02;
  float r = length(c);
  float body = 1. - smoothstep(1. - px * 1.5, 1., r);
  float shade = .34 * (1. - smoothstep(.72, 1.24, length(p - vec2(.02, .1) + tilt * .05)));

  vec2 dir = c / max(r, .0001);
  float edge = smoothstep(.7, 1., r);            // flat top, rounded rim
  float bend = edge * edge * edge * .62;
  vec2 base = c * .985 + tilt * .012;

  vec3 col;                                       // each colour bends a little differently
  if (edge > 0. && blur <= 0.) {
    vec3 sum = vec3(0.), w = vec3(0.);            // many small steps, so the fringe is a soft rainbow
    for (int i = 0; i < 12; i++) {
      float f = float(i) / 11.;
      vec3 k = clamp(1.25 - 2.2 * abs(vec3(f) - vec3(.15, .5, .85)), 0., 1.);
      sum += tap(base - dir * bend * (.93 + .14 * f)) * k; w += k;
    }
    col = sum / w;
  } else col = look(base - dir * bend);

  vec3 lin = pow(col, vec3(2.2));
  col = pow(clamp(cb * lin, 0., 1.), vec3(1. / 2.2));
  col = mix(col, vec3(.86, .82, .70), haze);

  vec3 n = normalize(vec3(dir * edge * 1.5 + tilt * .35, 1.15 - edge * .8));
  vec3 light = normalize(vec3(-.55, -.72, .62));
  vec3 bounce = normalize(vec3(.6, .75, .45));
  float spec = pow(max(dot(reflect(-light, n), vec3(0., 0., 1.)), 0.), 26.);
  float warm = pow(max(dot(reflect(-bounce, n), vec3(0., 0., 1.)), 0.), 14.);
  float lit = dot(n.xy, light.xy);

  col *= 1. - edge * edge * .30 * smoothstep(-.35, .6, -lit);   // the far side of the rim is darker
  col += edge * .16 * smoothstep(.1, .8, lit);
  col += spec * .95 + warm * .28;

  float sheen = smoothstep(.95, .2, length(c - vec2(-.38, -.52))) * (1. - edge);
  col += sheen * .10;
  float line = smoothstep(.968, .985, r) * (1. - smoothstep(.985, 1., r));
  col = mix(col, vec3(1.), line * (.30 + .45 * smoothstep(-.2, .9, lit)));

  gl_FragColor = vec4(clamp(col, 0., 1.) * body + vec3(.05, .18, .19) * shade * (1. - body), body + shade * (1. - body));
}`;
