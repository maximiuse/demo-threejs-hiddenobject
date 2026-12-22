/* Draws the x-ray version of the hero on a 2D canvas, so the glass lens has something to refract.
   Positions come from the real page. Letters are read on every frame because they change weight,
   everything else is measured once and again after a resize. */
{
const INK = '#0D2E30', SUN = '#F5D451';

/* Splits an element's text into the lines the browser actually laid out */
const linesOf = (el, ox, oy) => {
  const out = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    const css = getComputedStyle(n.parentElement); let cur = null;
    if (css.display === 'none') continue;
    for (const m of n.data.matchAll(/\S+/g)) {
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      const b = range.getBoundingClientRect(); if (!b.width) continue;
      if (cur && Math.abs(cur.top - b.top) < 3) cur.text += ' ' + m[0];
      else out.push(cur = { text: m[0], x: b.left - ox, top: b.top, y: b.top - oy, h: b.height, font: `${css.fontWeight} ${css.fontSize} Outfit` });
    }
  }
  return out;
};

class HeroLens {
  constructor(hero, inner, kinetic) { Object.assign(this, { hero, inner, kinetic }); this.measure(); }

  measure() {
    const o = this.hero.getBoundingClientRect(), q = (s, r = this.inner) => [...r.querySelectorAll(s)];
    const box = el => { const b = el.getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height }; };
    const text = el => linesOf(el, o.left, o.top);
    this.fs = this.kinetic.rows[0].el.getBoundingClientRect().height / .86;
    this.lines = []; this.boxes = []; this.tags = []; this.dots = [];
    for (const el of q('.lead,.foot .btn,.tray')) {
      const b = box(el), pill = el.matches('.lead') ? 0 : Math.min(32, b.h / 2);
      this.boxes.push({ ...b, r: pill, dash: true, pad: 4 }); this.tags.push({ x: b.x - 4, y: b.y - 9, text: el.dataset.n, up: true });
      this.lines.push(...text(el));
    }
    for (const el of q('.inks i')) this.dots.push({ ...box(el), on: el.parentElement.getAttribute('aria-pressed') === 'true' });
    const card = q('.card')[0];
    if (card.offsetWidth) {
      const c = box(card);
      this.boxes.push({ ...c, r: 22, width: 3 }, ...q('b,small', card).map(el => ({ ...box(el), dash: true, pad: 2 })), ...q('i', card).map(el => ({ ...box(el), r: 10 })), ...q('em', card).map(el => ({ ...box(el), r: 99 })));
      this.lines.push(...text(card));
      for (const u of q('u', card)) {
        const s = u.style, right = parseFloat(s.right), x = s.left ? c.x + c.w * parseFloat(s.left) / 100 : c.x + c.w * (1 - right / 100);
        const y = s.top ? c.y + c.h * parseFloat(s.top) / 100 : c.y + c.h * (1 - parseFloat(s.bottom) / 100) - 22;
        this.tags.push({ x, y, text: u.textContent, right: !s.left });
      }
    }
  }

  /* cx, cy: lens centre in hero coordinates. span: how far from it anything can show */
  paint(ctx, cx, cy, span) {
    const near = b => b.x < cx + span && b.x + b.w > cx - span && b.y < cy + span && b.y + b.h > cy - span;
    ctx.fillStyle = SUN; ctx.fillRect(-span, -span, span * 2, span * 2);
    ctx.save(); ctx.translate(-cx, -cy);
    ctx.strokeStyle = ctx.fillStyle = INK; ctx.lineJoin = 'round'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    const o = this.hero.getBoundingClientRect(), labels = innerWidth > 600;
    for (const row of this.kinetic.rows) for (const g of row.l) {
      const b = g.i.getBoundingClientRect(), r = { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height };
      if (!near({ ...r, h: r.h * 1.3 })) continue;
      ctx.lineWidth = 1.5; ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.font = `${g.v} ${this.fs}px Outfit`; ctx.lineWidth = 3;
      const m = ctx.measureText('x'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
      ctx.strokeText(g.i.textContent, r.x, r.y + (r.h - up - down) / 2 + up);
      if (labels && g.i.textContent.trim()) this.tag(ctx, { x: r.x, y: r.y, text: String(g.v) });
    }
    for (const b of this.boxes) if (near(b)) {
      const p = b.pad || 0; ctx.lineWidth = b.width || 2; ctx.setLineDash(b.dash ? [6, 4] : []);
      ctx.beginPath(); ctx.roundRect(b.x - p, b.y - p, b.w + p * 2, b.h + p * 2, Math.min(b.r || 0, b.h / 2 + p)); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const l of this.lines) {
      if (l.y > cy + span || l.y + l.h < cy - span) continue;
      ctx.font = l.font; const m = ctx.measureText('x'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
      ctx.fillText(l.text, l.x, l.y + (l.h - up - down) / 2 + up);
    }
    for (const d of this.dots) { ctx.beginPath(); ctx.arc(d.x + d.w / 2, d.y + d.h / 2, d.w / 2, 0, 7); ctx.lineWidth = 2; d.on ? ctx.fill() : ctx.stroke(); }
    for (const t of this.tags) this.tag(ctx, t);
    ctx.restore();
  }

  tag(ctx, { x, y, text, right, up }) {
    ctx.font = '700 14px Outfit'; const w = ctx.measureText(text).width + 14, l = right ? x - w : x, t = up ? y - 22 : y;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(l, t, w, 22, 7); ctx.fill();
    ctx.fillStyle = SUN; ctx.fillText(text, l + 7, t + 16); ctx.fillStyle = INK;
  }
}
window.HeroLens = HeroLens;
}
