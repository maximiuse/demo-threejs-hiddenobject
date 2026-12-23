// Рисунки отделки на обычном canvas. Одни и те же и для 3D-текстур, и для образцов в панели.

function random(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return `rgb(${c.join(',')})`;
}

/** Доски вдоль оси v (vertical) или u. Швы по длине смещены, чтобы рисунок не выглядел сеткой. */
function boards(ctx, spec, w, h, along, length, grain, rnd) {
  const { colors, line, size } = spec;
  const vertical = along === 'v';
  const across = vertical ? w : h;
  const run = vertical ? h : w;
  const n = Math.round(across / size);
  const put = (a, r, da, dr) => (vertical ? ctx.fillRect(a, r, da, dr) : ctx.fillRect(r, a, dr, da));
  for (let i = 0; i < n; i++) {
    const cut = length ? rnd() * length : 0;
    const parts = length ? Math.round(run / length) : 1;
    const len = run / parts;
    for (let j = -1; j < parts; j++) {
      const from = length ? cut + j * len : 0;
      const base = colors[Math.floor(rnd() * colors.length)];
      const segments = length && j === parts - 1 ? [[from, run - from]] : [[Math.max(0, from), len + Math.min(0, from)]];
      // Доска, разрезанная краем плитки, должна совпасть цветом с обеих сторон
      if (j === -1) continue;
      if (length && j === parts - 1) segments.push([0, cut]);
      for (const [r, dr] of segments) {
        ctx.fillStyle = shade(base, 0.98 + rnd() * 0.04);
        put(i * size, r, size, dr);
        for (let g = 0; g < grain; g++) {
          ctx.fillStyle = `rgba(90,55,20,${0.03 + rnd() * 0.05})`;
          put((i + rnd()) * size, r, size * 0.035, dr);
        }
        if (length && r > 0) {
          ctx.fillStyle = line;
          put(i * size, r, size, 0.004);
        }
      }
    }
    ctx.fillStyle = line;
    put(i * size, 0, spec.pattern === 'decking' ? 0.011 : 0.006, run);
  }
}

const PATTERNS = {
  plain: () => ({ w: 1, h: 1, draw: (c, s) => { c.fillStyle = s.colors[0]; c.fillRect(0, 0, 1, 1); } }),
  boards: (s) => ({ w: s.size * 12, h: 3, draw: (c, _, w, h, rnd) => boards(c, s, w, h, 'v', 3, 5, rnd) }),
  panelling: (s) => ({ w: 3, h: s.size * 10, draw: (c, _, w, h, rnd) => boards(c, s, w, h, 'u', 0, 4, rnd) }),
  laminate: (s) => ({ w: 2.6, h: s.size * 12, draw: (c, _, w, h, rnd) => boards(c, s, w, h, 'u', 1.3, 4, rnd) }),
  decking: (s) => ({ w: 3, h: s.size * 10, draw: (c, _, w, h, rnd) => boards(c, s, w, h, 'u', 3, 3, rnd) }),
  sheets: (s) => ({ w: s.size * 2, h: 2.44, draw: (c, _, w, h, rnd) => boards(c, s, w, h, 'v', 0, 24, rnd) }),
  seam: (s) => ({
    w: s.size, h: 1,
    draw(c, _, w, h) {
      c.fillStyle = s.colors[0];
      c.fillRect(0, 0, w, h);
      c.fillStyle = s.line;
      c.fillRect(0, 0, 0.012, h);
      c.fillStyle = 'rgba(255,255,255,.22)';
      c.fillRect(0.012, 0, 0.014, h);
    },
  }),
  render: (s) => ({
    w: 1, h: 1,
    draw(c, _, w, h, rnd) {
      c.fillStyle = s.colors[0];
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)';
        c.fillRect(rnd(), rnd(), 0.012, 0.012);
      }
    },
  }),
  tiles: (s) => ({
    w: s.size * 4, h: s.size * 4,
    draw(c, _, w, h, rnd) {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        c.fillStyle = s.colors[Math.floor(rnd() * s.colors.length)];
        c.fillRect(i * s.size, j * s.size, s.size, s.size);
        c.fillStyle = s.line;
        c.fillRect(i * s.size, j * s.size, s.size, 0.006);
        c.fillRect(i * s.size, j * s.size, 0.006, s.size);
      }
    },
  }),
  terrazzo: (s) => ({
    w: s.size * 2, h: s.size * 2,
    draw(c, _, w, h, rnd) {
      c.fillStyle = s.colors[0];
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 620; i++) {
        const r = 0.004 + rnd() * 0.012;
        const x = r + rnd() * (w - 2 * r);
        const y = r + rnd() * (h - 2 * r);
        c.fillStyle = s.colors[1 + Math.floor(rnd() * (s.colors.length - 1))];
        c.beginPath();
        c.ellipse(x, y, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, 7);
        c.fill();
      }
      c.fillStyle = s.line;
      for (let i = 0; i < 2; i++) {
        c.fillRect(i * s.size, 0, 0.005, h);
        c.fillRect(0, i * s.size, w, 0.005);
      }
    },
  }),
  herringbone(s) {
    // Плашки 1 × 4, уложенные ёлочкой по сетке: рисунок повторяется каждые 8 клеток
    const k = 4;
    const side = s.size * 2 * k;
    return {
      w: side, h: side,
      draw(c, _, w, h, rnd) {
        const u = s.size;
        const plank = (x, y, pw, ph) => {
          c.fillStyle = s.colors[Math.floor(rnd() * s.colors.length)];
          for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
            const color = c.fillStyle;
            c.fillRect(x + ox, y + oy, pw, ph);
            c.fillStyle = s.line;
            c.fillRect(x + ox, y + oy, pw, 0.004);
            c.fillRect(x + ox, y + oy, 0.004, ph);
            c.fillStyle = color;
          }
        };
        for (let d = 0; d < 2 * k; d++) for (const o of [0, k * 2]) {
          plank((d + o) * u, d * u, k * u, u);
          plank((d + o) * u, (d + 1) * u, u, k * u);
        }
      },
    };
  },
};

const canvases = new Map();

/** Повторяемая плитка рисунка: { canvas, w, h } (w, h — размер в метрах). */
export function tile(spec, ppm = 200) {
  const key = JSON.stringify([spec, ppm]);
  if (!canvases.has(key)) {
    const p = PATTERNS[spec.pattern](spec);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(4, Math.round(p.w * ppm));
    canvas.height = Math.max(4, Math.round(p.h * ppm));
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / p.w, canvas.height / p.h);
    p.draw(ctx, spec, p.w, p.h, random(7919));
    canvases.set(key, { canvas, w: p.w, h: p.h });
  }
  return canvases.get(key);
}

const swatches = new Map();

/** Образец отделки для карточки (data URL). */
export function swatch(spec) {
  const key = JSON.stringify(spec);
  if (!swatches.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = spec.pattern === 'plain' ? spec.colors[0] : ctx.createPattern(tile(spec).canvas, 'repeat');
    if (spec.pattern !== 'plain') ctx.scale(1.6, 1.6);
    ctx.fillRect(0, 0, 520, 180);
    swatches.set(key, canvas.toDataURL('image/png'));
  }
  return swatches.get(key);
}
