/* "Your screen under the lens": reads contrast from the pixels of a screenshot and shows it
   the way other people may see it. The picture stays in the page, nothing is uploaded. */
const startScreen = ({ $, $$, calm, clamp, ratio, floor1, num1, job }) => {
  // Colour vision matrices: Machado, Oliveira and Fernandes, 2009, severity 1.0, linear RGB
  const MODES = {
    plain: { say: 'Move the lens over any text to read its contrast.' },
    red: { matrix: [.152286, 1.052583, -.204868, .114503, .786281, .099216, -.003882, -.048116, 1.051998], say: 'Protanopia: red cones don’t work. Reds go dark and blend with green and brown.' },
    green: { matrix: [.367322, .860646, -.227968, .280085, .672501, .047413, -.01182, .04294, .968881], say: 'Deuteranopia: green cones don’t work. If only colour tells paid from late, both look the same.' },
    blue: { matrix: [1.255528, -.076749, -.178779, -.078411, .930809, .147602, .004733, .691367, .3039], say: 'Tritanopia: blue cones don’t work. It’s rare. Blue drifts to green, yellow to pink.' },
    blur: { blur: .075, say: 'Low vision: detail goes first. Large text and strong contrast hold out longest.' },
    haze: { blur: .03, haze: .45, say: 'Cataract: a pale veil over everything. Light grey text is the first to vanish.' }
  };
  const shot = $('#shot'), pic = $('#pic'), say = $('#shotsay'), num = $('#shotnum'), verd = $('#shotverd'), file = $('#file'), drop = $('#scope');
  const src = document.createElement('canvas'), sx = src.getContext('2d', { willReadFrequently: true }), px = pic.getContext('2d');
  let mode = 'plain', natural = 1, own = false, dirty = true, key = '';
  let scale = 1, zoom = 1, W = 0, H = 0, R = 100;                 // CSS px per picture px: on the page, in the lens
  const L = { x: 0, y: 0, tx: 0, ty: 0 }, BOX = { w: 92, h: 38 };  // the frame that is measured, in lens px
  const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

  /* A sample invoice screen with typical slips */
  const sample = () => {
    const w = shot.parentElement.clientWidth < 560 ? 400 : 860, h = w === 400 ? 520 : 540, k = 2, c = sx, wide = w > 400, m = wide ? 48 : 24;
    src.width = w * k; src.height = h * k; c.setTransform(k, 0, 0, k, 0, 0);
    const t = (s, x, y, size, color, weight = 400, align = 'left') => { c.font = `${weight} ${size}px Outfit, Arial`; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y); };
    const box = (x, y, bw, bh, r, color) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, bw, bh, r); c.fill(); };
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, w, h);
    box(0, 0, w, 60, 0, '#2B2F6B'); t('Paperplane', m, 38, 21, '#FFFFFF', 600); t(wide ? 'Invoices     Clients     Help' : 'Menu', w - m, 37, 16, '#7F84C4', 400, 'right');
    t('Invoices', m, 118, 36, '#1C1E33', 600); t('Updated a moment ago', m, 146, 16, '#BFC3CF');
    [['Fern & Sons', '$1,240', 1], ['Harbour Café', '$310', 0], ['Studio Lark', '$2,085', 1], ['Oak Street Gym', '$96', 0]].forEach(([n, a, paid], i) => {
      const y = 172 + i * 54; box(m, y, w - m * 2, 46, 10, '#F3F4F8'); c.fillStyle = paid ? '#5E8C31' : '#C8553D'; c.beginPath(); c.arc(m + 22, y + 23, 7, 0, 7); c.fill();
      t(n, m + 42, y + 29, 17, '#33364D', 500); t(a, w - m - 18, y + 29, 17, '#33364D', 600, 'right'); if (wide) t('due in ' + (i * 5 + 3) + ' days', w * .56, y + 29, 16, '#9CA1B3');
    });
    box(m, 408, wide ? 220 : w - m * 2, 52, 26, '#F6BE4B'); t('Send a reminder', m + (wide ? 110 : (w - m * 2) / 2), 440, 18, '#FFFFFF', 600, 'center');
    t('Green is paid, red is late.', m, 496, 16, '#767B8F');
    natural = .5; own = false; fit(); L.x = L.tx = (m + 78) * k * scale; L.y = L.ty = 141 * k * scale;
  };

  const fit = () => {
    const room = shot.parentElement.clientWidth; if (!room) return;
    scale = Math.min(room / src.width, Math.min(innerHeight * .78, 680) / src.height, own ? 1.5 : 9);
    const oldW = W, oldH = H; W = Math.round(src.width * scale); H = Math.round(src.height * scale); zoom = clamp(Math.max(scale * 1.6, natural), scale * 1.6, scale * 6); R = clamp(W * .16, 78, 118);
    const d = Math.min(devicePixelRatio || 1, 2); shot.style.width = W + 'px'; shot.style.height = H + 'px'; pic.width = W * d; pic.height = H * d;
    px.imageSmoothingQuality = 'high'; px.drawImage(src, 0, 0, pic.width, pic.height);
    if (oldW) { L.x = L.tx = L.tx * W / oldW; L.y = L.ty = L.ty * H / oldH; }
    dirty = true;
  };

  /* The most common colour in the frame is the background. The text is the colour furthest from it
     that covers more than a few stray pixels, so blended letter edges don't count. */
  const measure = () => {
    const w = Math.max(4, Math.round(BOX.w / zoom)), h = Math.max(4, Math.round(BOX.h / zoom)), x = clamp(Math.round(L.tx / scale - w / 2), 0, Math.max(0, src.width - w)), y = clamp(Math.round(L.ty / scale - h / 2), 0, Math.max(0, src.height - h));
    const d = sx.getImageData(x, y, Math.min(w, src.width), Math.min(h, src.height)).data, n = d.length / 4, bins = new Map();
    for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4; let b = bins.get(k); if (!b) bins.set(k, b = [0, 0, 0, 0]); b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; }
    const cs = [...bins.values()].sort((a, b) => b[0] - a[0]).map(b => ({ n: b[0], c: [b[1] / b[0], b[2] / b[0], b[3] / b[0]].map(Math.round) }));
    const bg = cs[0].c; let ink = null, best = 1.15;
    for (const c of cs) { if (c.n < Math.max(3, n * .006)) break; const r = ratio(c.c, bg); if (r > best) { best = r; ink = c.c; } }
    if (!ink) { num.textContent = '–'; verd.textContent = 'One flat colour here. Find some text.'; shot.style.setProperty('--a', hex(bg)); shot.style.setProperty('--b', hex(bg)); $('#shotpair').textContent = hex(bg); return; }
    num.textContent = num1(floor1(best)) + ':1';
    verd.textContent = best >= 4.5 ? 'Passes for any text.' : best >= 3 ? 'Fine for large text, too weak for small.' : 'Fails. Many people can’t read this.';
    $('#shotpair').textContent = `${hex(ink)} on ${hex(bg)}`; $('#swa').style.background = hex(ink); $('#swb').style.background = hex(bg);
  };

  const paint = c => {
    c.fillStyle = '#0D2E30'; c.fillRect(-R * 2, -R * 2, R * 4, R * 4); c.imageSmoothingQuality = 'high';
    // Draw only the part of the picture that the lens can show
    const half = R * Glass.SPAN / 2 / zoom, ix = L.x / scale, iy = L.y / scale, a = Math.max(0, ix - half), b = Math.max(0, iy - half), e = Math.min(src.width, ix + half), f = Math.min(src.height, iy + half);
    if (e > a && f > b) c.drawImage(src, a, b, e - a, f - b, (a - ix) * zoom, (b - iy) * zoom, (e - a) * zoom, (f - b) * zoom);
    if (mode === 'plain') { c.lineWidth = 4; c.strokeStyle = '#FFFFFF'; c.strokeRect(-BOX.w / 2, -BOX.h / 2, BOX.w, BOX.h); c.lineWidth = 2; c.strokeStyle = '#0D2E30'; c.strokeRect(-BOX.w / 2, -BOX.h / 2, BOX.w, BOX.h); }
  };

  /* Same lens without WebGL: plain circle, colours changed pixel by pixel */
  class Flat {
    constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d', { willReadFrequently: true }); }
    size(r) { const s = Math.round(r * Glass.SPAN); this.r = r; if (this.canvas.width !== s) { this.canvas.width = this.canvas.height = s; this.canvas.style.width = this.canvas.style.height = s + 'px'; } }
    draw(fn, { blur = 0, haze = 0, matrix } = {}) {
      const { ctx: c, r, canvas: { width: s } } = this; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, s, s); c.save(); c.translate(s / 2, s / 2); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip();
      if (blur) c.filter = `blur(${blur * r * .6}px)`; fn(c); c.filter = 'none'; if (haze) { c.fillStyle = `rgba(219,209,179,${haze})`; c.fillRect(-r, -r, r * 2, r * 2); } c.restore();
      if (matrix) { const im = c.getImageData(0, 0, s, s), d = im.data; for (let i = 0; i < d.length; i += 4) { const v = [d[i], d[i + 1], d[i + 2]].map(q => (q / 255) ** 2.2); for (let j = 0; j < 3; j++) d[i + j] = 255 * clamp(matrix[j * 3] * v[0] + matrix[j * 3 + 1] * v[1] + matrix[j * 3 + 2] * v[2], 0, 1) ** (1 / 2.2); } c.putImageData(im, 0, 0); }
      c.beginPath(); c.arc(s / 2, s / 2, r - 2, 0, 7); c.lineWidth = 4; c.strokeStyle = '#0D2E30'; c.stroke();
    }
  }
  const canvas = () => { const c = document.createElement('canvas'); c.className = 'orb'; c.setAttribute('aria-hidden', 'true'); return c; };
  let orb; try { orb = new Glass(canvas()); } catch { orb = new Flat(canvas()); }
  const useFlat = () => { orb.canvas.remove(); orb = new Flat(canvas()); shot.append(orb.canvas); dirty = true; };
  orb.canvas.addEventListener('webglcontextlost', useFlat); shot.append(orb.canvas);

  const frame = () => {
    const k = calm ? 1 : .22, vx = (L.tx - L.x) * k, vy = (L.ty - L.y) * k; L.x += vx; L.y += vy;
    const now = `${L.x.toFixed(1)} ${L.y.toFixed(1)}`; if (now === key && !dirty) return; key = now; dirty = false;
    const half = R * Glass.SPAN / 2, m = MODES[mode]; orb.size(R, Math.min(devicePixelRatio || 1, 2));
    orb.canvas.style.transform = `translate(${L.x - half}px,${L.y - half}px)`;
    orb.draw(paint, { tilt: calm ? [0, 0] : [clamp(vx / 14, -1, 1), clamp(vy / 14, -1, 1)], blur: m.blur, haze: m.haze, matrix: m.matrix });
  };
  job(shot, frame);

  const to = (x, y) => { L.tx = clamp(x, 0, W); L.ty = clamp(y, 0, H); measure(); };
  const point = e => { const b = shot.getBoundingClientRect(); to(e.clientX - b.left, e.clientY - b.top); };
  let held = false;
  shot.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || held) point(e); });
  shot.addEventListener('pointerdown', e => { held = e.target === orb.canvas; if (held && e.pointerType !== 'mouse') shot.setPointerCapture(e.pointerId); });
  shot.addEventListener('click', point);
  for (const t of ['pointerup', 'pointercancel']) shot.addEventListener(t, () => { held = false; });
  shot.addEventListener('keydown', e => { const s = e.shiftKey ? 40 : 10, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (!d) return; e.preventDefault(); to(L.tx + d[0], L.ty + d[1]); });

  $$('#modes button').forEach((b, i, all) => b.onclick = () => { all.forEach(o => o.setAttribute('aria-pressed', o === b)); mode = b.value; say.textContent = MODES[mode].say; dirty = true; });

  const load = async f => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { say.textContent = 'That isn’t a picture. Try a PNG, JPG or WebP screenshot.'; return; }
    const url = URL.createObjectURL(f), img = new Image();
    try {
      img.src = url; await img.decode(); if (!img.naturalWidth) throw 0;
      const w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, 6000 / Math.max(w, h), Math.sqrt(14e6 / (w * h)));
      src.width = Math.max(1, Math.round(w * k)); src.height = Math.max(1, Math.round(h * k)); sx.setTransform(1, 0, 0, 1, 0, 0); sx.fillStyle = '#fff'; sx.fillRect(0, 0, src.width, src.height); sx.drawImage(img, 0, 0, src.width, src.height);
      const tall = h / w; natural = k * (w <= 700 ? 1 : tall > 1.6 && tall < 2.6 ? .4 : w > 1600 ? .5 : .8);
      own = true; W = H = 0; fit(); L.x = W / 2; L.y = H / 2; to(W / 2, H * .3); shot.classList.add('own'); $('#resample').hidden = false;
      say.textContent = 'Your screen is in. ' + (mode === 'plain' ? 'Move the lens over any text to read its contrast.' : MODES[mode].say);
    } catch { say.textContent = 'This picture wouldn’t open. Save it as PNG or JPG and try again.'; }
    URL.revokeObjectURL(url);
  };
  $('#pick').onclick = () => file.click(); file.onchange = () => { load(file.files[0]); file.value = ''; };
  $('#resample').onclick = () => { shot.classList.remove('own'); W = H = 0; sample(); measure(); $('#resample').hidden = true; $('#pick').focus({ preventScroll: true }); say.textContent = MODES[mode].say; };
  const files = e => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragover', e => { if (!files(e)) return; e.preventDefault(); drop.classList.toggle('over', drop.contains(e.target)); });
  addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
  addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); drop.classList.remove('over'); if (drop.contains(e.target)) load(e.dataTransfer.files[0]); });
  addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])][0]; if (!f || !f.type.startsWith('image/')) return; load(f); drop.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' }); });
  addEventListener('nix:resize', () => { if (own) fit(); else { W = H = 0; sample(); } measure(); });
  sample(); measure();
};
