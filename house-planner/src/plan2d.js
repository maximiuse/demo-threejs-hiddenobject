// Чертёж этажа: SVG по той же планировке, что и 3D. Геометрия масштабируется, подписи и линии — в пикселях экрана.
import { WALL } from './layout.js';

const INK = '#1b2830';
const LINE = '#30414b';
const SOFT = '#8fa0aa';
const GLASS = '#3f86b8';
const PICK = '#1f7a5a';
const n = (v) => +v.toFixed(3);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const TURN = { S: 0, E: -90, N: 180, W: 90 };

const box = (x, y, w, h, r = 0, extra = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r ? ` rx="${r}"` : ''} ${extra}/>`;
const line = (x1, y1, x2, y2, extra = '') => `<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}" ${extra}/>`;
const circle = (x, y, r, extra = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" ${extra}/>`;

/** Условные знаки. Центр — (0, 0), спинка сверху, лицо вниз. */
const SYMBOLS = {
  shower: (w, d) => box(-w / 2, -d / 2, w, d) + line(-w / 2, -d / 2, w / 2, d / 2) + line(w / 2, -d / 2, -w / 2, d / 2) + circle(0, 0, 0.05, 'fill="#fff"'),
  bathtub: (w, d) => box(-w / 2, -d / 2, w, d, 0.05) + box(-w / 2 + 0.07, -d / 2 + 0.07, w - 0.14, d - 0.14, 0.22) + circle(w / 2 - 0.22, 0, 0.03),
  basin: (w, d) => box(-w / 2, -d / 2, w, d, 0.02) + `<ellipse cx="0" cy="0.03" rx="0.19" ry="0.13"/>` + circle(0, -d / 2 + 0.06, 0.02),
  toilet: (w, d) => box(-w / 2, -d / 2, w, 0.17, 0.03) + `<ellipse cx="0" cy="${n(-d / 2 + 0.17 + (d - 0.17) / 2)}" rx="0.17" ry="${n((d - 0.17) / 2)}"/>`,
  towel: (w, d) => box(-w / 2, -d / 2, w, d, 0.02),
  washer: (w, d) => box(-w / 2, -d / 2, w, d, 0.03) + circle(0, 0, 0.19) + circle(0, 0, 0.12),
  boiler: (w, d) => box(-w / 2, -d / 2, w, d, 0.02) + circle(0, 0, 0.21),
  fridge: (w, d) => box(-w / 2, -d / 2, w, d, 0.02) + line(-w / 2, d / 2 - 0.06, w / 2, d / 2 - 0.06)
    + [0, 60, 120].map((a) => `<g transform="rotate(${a})">${line(0, -0.08, 0, 0.08)}</g>`).join(''),
  sink: (w, d) => box(-w / 2, -d / 2, w, d) + box(-0.26, -0.17, 0.52, 0.36, 0.05) + circle(0, -0.23, 0.028),
  dishwasher: (w, d) => box(-w / 2, -d / 2, w, d) + line(-w / 2, d / 2 - 0.08, w / 2, d / 2 - 0.08) + line(-w / 2, -d / 2, w / 2, d / 2 - 0.08),
  cooker: (w, d) => box(-w / 2, -d / 2, w, d) + [[-0.13, -0.12], [0.13, -0.12], [-0.13, 0.12], [0.13, 0.12]].map(([x, y]) => circle(x, y, 0.078)).join(''),
  table: (w, d) => box(-w / 2, -d / 2, w, d, 0.04),
  chair: (w, d) => box(-w / 2, -d / 2, w, d, 0.07) + line(-w / 2 + 0.04, -d / 2 + 0.07, w / 2 - 0.04, -d / 2 + 0.07),
  sofa(w, d, f) {
    const depth = f.corner ? 0.95 : d;
    const arm = 0.14;
    const back = 0.2;
    const sw = (w - 2 * arm) / f.seats;
    const y = -d / 2;
    const outline = f.corner
      ? `<path d="M${n(-w / 2)} ${n(y)}H${n(w / 2)}V${n(d / 2)}H${n(w / 2 - arm - sw)}V${n(y + depth)}H${n(-w / 2)}Z" stroke-linejoin="round"/>`
      : box(-w / 2, y, w, d, 0.08);
    const seats = Array.from({ length: f.seats }, (_, i) => {
      const last = f.corner && i === f.seats - 1;
      return box(-w / 2 + arm + i * sw, y + back, sw + (last ? arm - 0.04 : 0), (last ? d : depth) - back - 0.04, 0.04);
    });
    return outline + seats.join('');
  },
  coffee: (w, d) => box(-w / 2, -d / 2, w, d, 0.05),
  tv: (w, d) => box(-w / 2, -d / 2, w, d, 0.02) + box(-0.5, -0.03, 1, 0.06, 0, `fill="${LINE}"`),
  bookcase: (w, d) => box(-w / 2, -d / 2, w, d) + [-0.25, 0, 0.25].map((k) => line(k * w, -d / 2, k * w, d / 2)).join(''),
  armchair: (w, d) => box(-w / 2, -d / 2, w, d, 0.1) + box(-w / 2 + 0.13, -d / 2 + 0.18, w - 0.26, d - 0.2, 0.05),
  plant: (w) => circle(0, 0, w / 2) + [0, 45, 90, 135].map((a) => `<g transform="rotate(${a})">${line(0, -w / 2 + 0.04, 0, w / 2 - 0.04)}</g>`).join(''),
  bed(w, d, f) {
    const k = f.double ? 2 : 1;
    const pw = (w - 0.12) / k;
    return box(-w / 2, -d / 2, w, d, 0.05)
      + Array.from({ length: k }, (_, i) => box(-w / 2 + 0.06 + i * pw + 0.04, -d / 2 + 0.1, pw - 0.08, 0.36, 0.07)).join('')
      + line(-w / 2, -d / 2 + 0.62, w / 2, -d / 2 + 0.62);
  },
  bedside: (w, d) => box(-w / 2, -d / 2, w, d, 0.02) + circle(0, 0, 0.08),
  wardrobe: (w, d) => box(-w / 2, -d / 2, w, d) + line(-w / 2, 0, w / 2, 0, 'stroke-dasharray="4 3"') + [-0.35, -0.2, -0.05, 0.12, 0.27, 0.4].map((k) => line(k * w, -0.18, k * w + 0.03, 0.18)).join(''),
  desk: (w, d) => box(-w / 2, -d / 2, w, d, 0.02) + box(-0.17, -0.1, 0.34, 0.24, 0.02),
};

/** Масштаб чертежа: s — пикселей в метре, (ox, oy) — где на экране точка (0, 0) плана. */
export function planFrame({ L, W, depth, wing, terrace }, { width, height, pad = { top: 70, right: 24, bottom: 20, left: 24 } }) {
  const small = width < 560;
  const font = small ? 11 : 14;
  const dim = small ? 26 : 38;
  const low = Math.max(depth, W + 1.0, terrace ? terrace.z1 + 0.3 : 0);
  const rows = wing ? 2 : 1;
  const free = { w: width - pad.left - pad.right - dim * (wing ? 2 : 1), h: height - pad.top - pad.bottom - dim * rows };
  const s = Math.max(8, Math.min(free.w / L, free.h / low, 130));
  return { s, ox: pad.left + dim + (free.w - L * s) / 2, oy: pad.top + (free.h - low * s) / 2, small, font, dim, low };
}

/**
 * Рисует план в размере width × height. pad — отступы под кнопки, selected — id выделенного предмета,
 * ghost — прямоугольник под указателем, labelsFrom — планировка, по которой стоят подписи (чтобы не прыгали при перетаскивании).
 */
export function planSvg(layout, texts, format, view) {
  const { width, height, selected, ghost, labelsFrom = layout } = view;
  const { L, W, depth, wing, wingX, terrace, walls, rooms, furniture } = layout;
  const { s, ox, oy, small, font, dim, low } = planFrame(layout, view);
  const X = (x) => ox + x * s;
  const Y = (z) => oy + z * s;

  const g = [];
  if (terrace) {
    const t = terrace;
    const boards = [];
    for (let z = t.z0 + 0.2; z < t.z1 - 0.05; z += 0.2) boards.push(line(t.x0, z, t.x1, z, 'stroke="#d9cbb5" stroke-width="1"'));
    g.push(box(t.x0, t.z0, t.x1 - t.x0, t.z1 - t.z0, 0, 'fill="#f4ecdf" stroke="#b79c74" stroke-width="1.5"'), ...boards);
    g.push(box(layout.door.mid - 0.65, t.z1, 1.3, 0.3, 0, 'fill="#f4ecdf" stroke="#b79c74" stroke-width="1.5"'));
  }
  g.push(`<path d="M${layout.outline.map(([x, z]) => `${n(x)} ${n(z)}`).join('L')}Z" fill="${INK}"/>`);
  for (const r of rooms) g.push(box(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0, 0, 'fill="#fff"'));
  const arcs = [];
  for (const w of walls) for (const o of w.openings) arcs.push(opening(g, w, o));

  const items = furniture.map((f) => {
    const turned = f.face === 'E' || f.face === 'W';
    const [w, d] = turned ? [f.z1 - f.z0, f.x1 - f.x0] : [f.x1 - f.x0, f.z1 - f.z0];
    return `<g transform="translate(${n((f.x0 + f.x1) / 2)} ${n((f.z0 + f.z1) / 2)}) rotate(${TURN[f.face]})">${SYMBOLS[f.type](w, d, f)}</g>`;
  });

  const marks = [];
  const mark = selected && targets(layout).find((t) => t.id === selected);
  if (mark) marks.push(box(mark.x0, mark.z0, mark.x1 - mark.x0, mark.z1 - mark.z0, 0, `fill="${PICK}" fill-opacity=".14" stroke="${PICK}" stroke-width="2.5"`));
  if (ghost) marks.push(box(ghost.x0, ghost.z0, ghost.x1 - ghost.x0, ghost.z1 - ghost.z0, 0, `fill="none" stroke="${PICK}" stroke-width="1.5" stroke-dasharray="5 4"`));

  const labels = rooms.map((r) => roomLabel(r, labelsFrom, texts.rooms[r.id], format((r.x1 - r.x0) * (r.z1 - r.z0)), { s, font, X, Y }));
  if (terrace) {
    const t = terrace;
    const area = format((t.x1 - t.x0) * (t.z1 - t.z0));
    // Подпись террасы — сбоку от входной двери, где больше места
    const leftSide = layout.door.lo - t.x0 > t.x1 - layout.door.hi - 0.9;
    const cx = leftSide ? (t.x0 + layout.door.lo) / 2 : (layout.door.hi + 0.9 + t.x1) / 2;
    const roomy = Math.max(layout.door.lo - t.x0, t.x1 - layout.door.hi - 0.9) * s > texts.rooms.terrace.length * font * 0.6;
    if (roomy) labels.push(textAt(X(cx), Y((t.z0 + t.z1) / 2), [texts.rooms.terrace], area, font));
  }

  const dims = [];
  const metres = (v) => `${v.toFixed(1)} m`;
  let by = Y(low) + dim * 0.55;
  if (wing) {
    dims.push(measure(X(0), by, X(wingX), by, metres(wingX), font), measure(X(wingX), by, X(L), by, metres(wing.width), font));
    dims.push(measure(X(L) + dim * 0.6, Y(0), X(L) + dim * 0.6, Y(depth), metres(depth), font));
    by += dim;
  }
  dims.push(measure(X(0), by, X(L), by, metres(L), font));
  dims.push(measure(X(0) - dim * 0.6, Y(0), X(0) - dim * 0.6, Y(W), metres(W), font));

  const title = `${texts.views.plan}: ${rooms.map((r) => `${texts.rooms[r.id]} ${format((r.x1 - r.x0) * (r.z1 - r.z0))}`).join(', ')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
<style>.hp-geo *{vector-effect:non-scaling-stroke}</style>
<g class="hp-geo" transform="translate(${n(ox)} ${n(oy)}) scale(${n(s)})">
<g>${g.join('')}</g>
<g fill="none" stroke="${SOFT}" stroke-width="1.3">${arcs.join('')}</g>
<g fill="#fff" stroke="${LINE}" stroke-width="${small ? 1.2 : 1.6}">${items.join('')}</g>
${marks.join('')}</g>
${dims.join('')}${labels.join('')}
</svg>`;
}

/** Всё, что можно двигать: { id, type, прямоугольник, normal — наружу у проёма внешней стены }. */
function targets(layout) {
  const openings = layout.walls.flatMap((w) => w.openings.map((o) => ({
    id: o.id, type: o.kind, normal: w.normal, axis: w.axis,
    ...(w.axis === 'x' ? { x0: o.lo, x1: o.hi, z0: w.z0, z1: w.z1 } : { x0: w.x0, x1: w.x1, z0: o.lo, z1: o.hi }),
  })));
  return [...openings, ...layout.furniture];
}

/** Прозрачный слой поверх чертежа: за эти области тянут. Он не перерисовывается во время перетаскивания, иначе палец «теряет» предмет. */
export function planHandles(layout, texts, view, selected) {
  const { s, ox, oy } = planFrame(layout, view);
  const min = 30; // меньше пальцем не попасть
  const area = (t) => (t.x1 - t.x0) * (t.z1 - t.z0);
  const list = targets(layout).sort((a, b) => !!b.axis - !!a.axis || area(b) - area(a)); // мелкое — сверху
  const rects = list.map((t) => {
    let [x, y, w, h] = [ox + t.x0 * s, oy + t.z0 * s, (t.x1 - t.x0) * s, (t.z1 - t.z0) * s];
    const grow = (size) => Math.max(0, min - size);
    // Проём внешней стены расширяем наружу, чтобы не перекрыть мебель у окна
    const [gx, gy] = [grow(w), grow(h)];
    const [nx, nz] = t.normal ?? [0, 0];
    x -= nx ? (nx < 0 ? gx : 0) : gx / 2;
    y -= nz ? (nz < 0 ? gy : 0) : gy / 2;
    w += gx;
    h += gy;
    return box(x, y, w, h, 3, `data-id="${t.id}" class="${t.axis ? `hp-along-${t.axis}` : ''}" role="button" tabindex="0" aria-pressed="${t.id === selected}" aria-label="${esc(texts.items[t.type])}"`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" class="hp-handles" width="${view.width}" height="${view.height}" fill="transparent" role="group" aria-label="${esc(texts.edit.hint)}">${rects.join('')}</svg>`;
}

/** Проём в стене (в g) и дуга открывания двери (возвращается). */
function opening(g, w, o) {
  const x = w.axis === 'x';
  const [a, b] = x ? [w.z0, w.z1] : [w.x0, w.x1];
  const rect = (lo, hi, p, q, extra) => (x ? box(lo, p, hi - lo, q - p, 0, extra) : box(p, lo, q - p, hi - lo, 0, extra));
  if (o.kind === 'window') {
    g.push(rect(o.lo, o.hi, a - 0.012, b + 0.012, `fill="#fff" stroke="${INK}" stroke-width="1.4"`));
    g.push(rect(o.lo, o.hi, (a + b) / 2 - 0.018, (a + b) / 2 + 0.018, `fill="${GLASS}"`));
    return '';
  }
  g.push(rect(o.lo, o.hi, a - 0.004, b + 0.004, o.inner ? 'fill="#fff"' : `fill="#fff" stroke="${INK}" stroke-width="1.4"`));
  const size = o.hi - o.lo;
  const hinge = o.hinge === 'lo' ? o.lo : o.hi;
  const end = o.hinge === 'lo' ? o.hi : o.lo;
  const at = b;
  const P = (t, q) => (x ? `${n(t)} ${n(q)}` : `${n(q)} ${n(t)}`);
  const sweep = (o.hinge === 'lo') === x ? 0 : 1;
  return `<path d="M${P(hinge, at)}L${P(hinge, at + size)}A${n(size)} ${n(size)} 0 0 ${sweep} ${P(end, at)}"/>`;
}

function measure(x0, y0, x1, y1, text, font) {
  const flat = y0 === y1;
  const t = 6;
  const ticks = flat
    ? `M${n(x0)} ${n(y0 - t)}V${n(y0 + t)}M${n(x1)} ${n(y0 - t)}V${n(y0 + t)}`
    : `M${n(x0 - t)} ${n(y0)}H${n(x0 + t)}M${n(x0 - t)} ${n(y1)}H${n(x0 + t)}`;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  // Число стоит в разрыве линии, поэтому не занимает отдельную строку
  return `<path d="M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}${ticks}" fill="none" stroke="#51626c" stroke-width="1.3"/>
<text x="${n(cx)}" y="${n(cy)}" text-anchor="middle" dominant-baseline="central" font-size="${font + 1}" font-weight="650" fill="${INK}" stroke="var(--hp-plan-bg, #edf1f4)" stroke-width="10" paint-order="stroke"${flat ? '' : ` transform="rotate(-90 ${n(cx)} ${n(cy)})"`}>${esc(text)}</text>`;
}

function textAt(cx, cy, lines, area, font) {
  const lh = font * 1.2;
  const y0 = cy - (lines.length * lh) / 2;
  const rows = lines.map((t, i) => `<text x="${n(cx)}" y="${n(y0 + i * lh)}" font-size="${font}" font-weight="650" fill="${INK}">${esc(t)}</text>`);
  rows.push(`<text x="${n(cx)}" y="${n(y0 + lines.length * lh)}" font-size="${font - 1}" fill="#5a6b75">${esc(area)}</text>`);
  return `<g text-anchor="middle" dominant-baseline="central" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${rows.join('')}</g>`;
}

/** Ставит подпись на самое свободное место комнаты; длинную при необходимости переносит на две строки. */
function roomLabel(r, layout, name, area, { s, font, X, Y }) {
  const words = name.split(' ');
  const cut = Math.ceil(words.length / 2);
  const variants = [[name]];
  if (words.length > 1) variants.push([words.slice(0, cut).join(' '), words.slice(cut).join(' ')]);
  const solids = layout.furniture.filter((f) => f.room === r.id);
  const doors = layout.walls.filter((w) => !w.outer).flatMap((w) => w.openings.map((o) => (w.axis === 'z'
    ? { x0: w.x1, x1: w.x1 + 0.8, z0: o.lo, z1: o.hi } : { x0: o.lo, x1: o.hi, z0: w.z1, z1: w.z1 + 0.8 })));
  const common = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
  const [mx, mz] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
  let best = null;
  variants.forEach((lines, v) => {
    const w = (Math.max(...lines.map((t) => t.length)) * font * 0.56 + 6) / s;
    const h = ((lines.length + 1) * font * 1.2 + 2) / s;
    for (let x = r.x0 + w / 2; x <= Math.max(r.x0 + w / 2, r.x1 - w / 2) + 1e-6; x += 0.1) {
      for (let z = r.z0 + h / 2; z <= Math.max(r.z0 + h / 2, r.z1 - h / 2) + 1e-6; z += 0.1) {
        const b = { x0: x - w / 2, x1: x + w / 2, z0: z - h / 2, z1: z + h / 2 };
        const over = Math.max(0, b.x1 - r.x1) + Math.max(0, b.z1 - r.z1);
        const cost = over * 40 + solids.reduce((sum, f) => sum + common(b, f), 0) * 30 + doors.reduce((sum, f) => sum + common(b, f), 0) * 8
          + Math.hypot(x - mx, z - mz) * 0.15 + v * 0.2;
        if (!best || cost < best.cost) best = { cost, x, z, lines };
      }
    }
  });
  return textAt(X(best.x), Y(best.z), best.lines, area, font);
}
