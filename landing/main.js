{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const num1 = (n, d = 1) => n.toFixed(d);

/* Contrast, by the WCAG formula */
const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const floor1 = n => Math.floor(n * 10 + 1e-6) / 10;          // 4.49 must not be shown as 4.5

/* Kinetic type: letters near the pointer gain weight, their neighbours make room */
const probe = document.createElement('span');
probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:560 200px Outfit;letter-spacing:0';
const em = t => { probe.textContent = t; document.body.append(probe); const w = probe.getBoundingClientRect().width / 200; probe.remove(); return w; };
const LINE = .86, BASE = 560;
class Kinetic {
  constructor(rows, avail) {
    this.avail = avail; this.mirror = null;
    this.rows = rows.map(el => {
      const t = el.textContent, chars = [...t]; el.textContent = '';
      const l = chars.map((c, k) => {
        const i = document.createElement('i'); i.textContent = c === ' ' ? '\u00a0' : c;
        // Letters sit in separate boxes, so put the kerning and tight tracking back by hand
        if (k) i.style.setProperty('--k', (em(chars[k - 1] + c) - em(chars[k - 1]) - em(c) - .035).toFixed(4) + 'em');
        el.append(i); return { i, v: 0 };
      });
      return { el, l, em: em(t) - .035 * (chars.length - 1) };
    });
    this.fit();
  }
  fit() {
    const w = this.rows[0].el.clientWidth, n = this.rows.length;
    const wide = w / (Math.max(...this.rows.map(r => r.em)) * 1.07);
    // Prefer to fit the height, but on short phones let the page grow before the headline shrinks
    this.fs = Math.min(wide, Math.max(this.avail() / (n * LINE), innerWidth <= 900 ? wide * .8 : 0));
    this.rows.forEach((r, i) => { for (const el of [r.el, this.mirror?.[i]]) el?.style.setProperty('--fs', this.fs + 'px'); });
    this.rows.forEach(r => { r.y = r.el.offsetTop + this.fs * LINE / 2; r.l.forEach(g => { g.x = g.i.getBoundingClientRect().left + g.i.offsetWidth / 2; }); });
  }
  draw(px, py, base = BASE) {
    this.rows.forEach((r, ri) => r.l.forEach((g, i) => {
      const d = Math.hypot(px - g.x, (py - r.y) * 1.15) / (this.fs * 1.05), v = Math.round(mix(base, 900, Math.exp(-d * d)));
      if (g.v === v) return; g.v = v; g.i.style.fontWeight = v;
      const m = this.mirror?.[ri].children[i]; if (m) { m.style.fontWeight = v; m.dataset.w = v; }
    }));
  }
}

/* Frame loop: a job runs only while its section is on screen */
const jobs = [];
const job = (el, fn) => { const j = { fn, on: false }; jobs.push(j); new IntersectionObserver(e => { j.on = e[e.length - 1].isIntersecting; }, { rootMargin: '15%' }).observe(el); };
const mouse = { x: innerWidth * .7, y: innerHeight * .4, t: -1e9 };
addEventListener('pointermove', e => { if (!e.clientX && !e.clientY) return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = performance.now(); }, { passive: true });
addEventListener('pointerdown', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = performance.now(); }, { passive: true });

const start = () => {
/* Hero and lens */
const hero = $('.hero'), inn = $('#heroin'); let last = '';
const x = document.createElement('div'); x.className = 'xray'; x.setAttribute('aria-hidden', 'true'); x.inert = true;
const footH = () => $('.foot', inn).offsetHeight;
const hk = new Kinetic($$('.kin', inn), () => innerHeight - 84 - 24 - 24 - footH() - (innerWidth <= 900 ? $('.lead', inn).offsetHeight + 24 : 0));
x.innerHTML = `<div class="in">${inn.innerHTML}</div>`;
$$('a', x).forEach(a => a.removeAttribute('href')); $('.vh', x).remove(); $$('[id]', x).forEach(e => e.removeAttribute('id'));
hero.append(x); hk.fit();
/* Glass lens where WebGL works, the flat DOM copy everywhere else */
let glass = null, scene = null, slow = 0, frames = 0, lastFrame = 0, tilt = [0, 0];
const flat = () => { glass?.canvas.remove(); glass = null; hero.classList.remove('glass'); hk.mirror = $$('.kin', x); hk.rows.forEach(r => r.l.forEach(g => { g.v = 0; })); hk.fit(); last = ''; };
const density = () => Math.min(devicePixelRatio || 1, 2);
let sharp = density();
try {
  const c = document.createElement('canvas'); c.className = 'orb'; c.setAttribute('aria-hidden', 'true');
  glass = new Glass(c); hero.append(c); hero.classList.add('glass'); scene = new HeroLens(hero, inn, hk);
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); flat(); });
} catch { glass = null; hk.mirror = $$('.kin', x); hk.fit(); }
const born = performance.now(), intro = !calm && document.visibilityState === 'visible' && scrollY < 200;
const L = { x: innerWidth * .74, y: innerHeight * .36, r: 0 }, PAPER = [245, 245, 244], cr = $('#cr', inn), verdict = $('#verdict', inn);
let tint = [13, 46, 48];
const tell = c => { const r = ratio(c, PAPER); cr.textContent = num1(floor1(r)) + ':1'; verdict.textContent = 'headline contrast, ' + (r >= 4.5 ? 'passes' : r >= 3 ? 'large text only' : 'fails'); };
let introDone = !intro;
job(hero, now => {
  if (document.documentElement.classList.contains('vibed')) return;
  const age = (now - born) / 1000;
  let sq = 0;
  if (!introDone) {                                            // ink ramps from 1:1 up to working contrast
    const t = clamp(age / 1.3, 0, 1), e = 1 - (1 - t) ** 3, ink = PAPER.map((v, i) => mix(v, tint[i], e));
    inn.style.setProperty('--hink', `rgb(${ink.map(Math.round)})`); tell(ink);
    sq = 1 - e;
    if (t === 1) { introDone = true; inn.style.setProperty('--hink', `rgb(${tint})`); }
  }
  const top = hero.getBoundingClientRect().top, R = clamp(Math.min(innerWidth, innerHeight) * .235, 82, 230);
  let tx = L.x, ty = L.y;
  if (now - mouse.t < 4000) { tx = mouse.x; ty = mouse.y - top; }
  else if (!calm && age < 5.5 && mouse.t < 0) { const a = clamp((age - .8) / 4.2, 0, 1); tx = innerWidth * (.5 + .3 * Math.cos(a * 6.283 + .5)); ty = innerHeight * (.42 + .2 * Math.sin(a * 6.283 + .5)); }
  const k = calm ? 1 : .13;
  L.x += (tx - L.x) * k; L.y += (ty - L.y) * k; L.r += ((!intro || age > .7 ? R : 0) - L.r) * (calm ? 1 : .09);
  const key = `${L.x.toFixed(1)} ${L.y.toFixed(1)} ${L.r.toFixed(1)} ${sq} ${hk.fs}`;
  const vx = L.x - (L.px ?? L.x), vy = L.y - (L.py ?? L.y); L.px = L.x; L.py = L.y;
  tilt = tilt.map((v, i) => mix(v, clamp([vx, vy][i] / 14, -1, 1), .15));
  if (key === last && Math.hypot(...tilt) < .004) { lastFrame = 0; return; } last = key;
  hk.draw(L.x, L.y, mix(BASE, 200, sq));
  if (!glass) { x.style.setProperty('--x', L.x + 'px'); x.style.setProperty('--y', L.y + 'px'); x.style.setProperty('--r', L.r + 'px'); return; }
  // If drawing can't keep up, first drop the resolution, then go back to the flat lens
  if (lastFrame && now - lastFrame < 400 && ++frames > 12) { slow = mix(slow, now - lastFrame, .06); if (slow > 45 && frames > 70) { frames = 0; slow = 0; if (sharp > 1) sharp = 1; else { flat(); return; } } }
  lastFrame = now;
  const half = R * Glass.SPAN / 2; glass.size(R, sharp);
  glass.canvas.style.transform = `translate(${L.x - half}px,${L.y - half}px) scale(${Math.max(L.r / R, .001)})`;
  glass.draw(c => scene.paint(c, L.x, L.y, half), { tilt });
});

// The lens shows a copy of the hero, so keep its tray in step
const mirrorTray = () => { scene?.measure(); last = ''; const t = $('.tray', x); t.innerHTML = $('.tray', inn).innerHTML; $$('[id]', t).forEach(e => e.removeAttribute('id')); };
$$('#inks button').forEach((b, i, all) => b.onclick = () => {
  all.forEach(o => o.setAttribute('aria-pressed', o === b));
  tint = b.style.getPropertyValue('--c').trim().match(/\w\w/g).map(v => parseInt(v, 16)); introDone = true; inn.style.setProperty('--hink', `rgb(${tint})`); tell(tint); mirrorTray();
});

/* Statement: words gain weight as you scroll */
const wave = $('#wave');
wave.innerHTML = wave.textContent.trim().split(/\s+/).map(w => `<span>${w}</span>`).join(' ');
const ws = $$('span', wave); let wn = -1;
if (calm) ws.forEach(s => s.classList.add('on'));
else job(wave, () => { const b = wave.getBoundingClientRect(), n = Math.round(clamp((innerHeight * .82 - b.top) / (b.height + innerHeight * .22), 0, 1) * ws.length); if (n !== wn) { wn = n; ws.forEach((s, i) => s.classList.toggle('on', i < n)); } });

/* Services: a row gains weight and colour at mid-screen or under the pointer */
const serv = $$('.serv h3').map(el => ({ el, w: 450, hot: false }));
serv.forEach(s => { s.el.parentNode.onpointerenter = () => s.hot = true; s.el.parentNode.onpointerleave = () => s.hot = false; });
if (calm) serv.forEach(s => s.el.style.setProperty('--wt', 600));
else job($('.serv'), () => serv.forEach(s => {
  const b = s.el.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - innerHeight * .5) / (innerHeight * .22);
  s.el.parentNode.classList.toggle('near', s.hot || Math.abs(b.top + b.height / 2 - innerHeight * .5) < s.el.parentNode.offsetHeight * .58);
  const n = s.w + (mix(450, 700, s.hot ? 1 : Math.exp(-d * d)) - s.w) * .14;
  if (Math.abs(n - s.w) > .3) { s.w = n; s.el.style.setProperty('--wt', Math.round(n)); }
}));

/* The lens opens up into the vibe code section */
const vibe = $('.vibe');
if (!calm) job(vibe, () => {
  const t = vibe.getBoundingClientRect().top / innerHeight, p = clamp((1 - t) / .62, 0, 1);
  if (p >= 1) { vibe.style.clipPath = ''; return; }
  const cy = innerHeight * .3; vibe.style.clipPath = `circle(${mix(innerWidth * .06, Math.hypot(innerWidth / 2, innerHeight * 1.05), p ** 1.7)}px at 50% ${cy}px)`;
});

/* Defect hunt */
const BUGS = [
  ['Greeting without a name', 'The data never came and there is no fallback. Nobody designed the empty state.'],
  ['Pale text', 'Contrast is about 1.7:1, the minimum is 4.5:1. In sunlight or with low vision the line disappears.'],
  ['Made-up number', 'Models love to invent success. We swapped it for a useful fact: the next free slot.'],
  ['Tiny target', 'A 13 px icon with no name. A screen reader says “button”, a thumb misses it.'],
  ['Field without a label', 'The placeholder vanishes with the first keystroke. A label has to stay.'],
  ['Silent error', 'Just a red border. Nobody learns what is wrong or how to fix it.'],
  ['Twin buttons', 'Both say “Continue” and lead to different places. A button should name its action.']];
const mock = $('#mock'), log = $('#log'), say = $('#say'), found = $('#found'); let got = [];
const drawLog = () => {
  log.innerHTML = BUGS.map((_, i) => i < got.length ? `<li><b>${BUGS[got[i]][0]}</b>${BUGS[got[i]][1]}</li>` : '<li class="no"><b>Not found yet</b></li>').join('');
  found.textContent = got.length; mock.classList.toggle('done', got.length === 7);
};
const hit = el => { const n = +el.dataset.b; if (got.includes(n)) return; got.push(n); el.classList.add('fixed'); el.setAttribute('aria-label', 'Fixed: ' + BUGS[n][0].toLowerCase()); };
const names = $$('.bug', mock).map(b => [b, b.getAttribute('aria-label')]);
mock.addEventListener('click', e => {
  const b = e.target.closest('.bug');
  if (b) { const was = got.length; hit(b); say.textContent = got.length === 7 ? 'All seven nixed. On a real project we would go through the code and every flow too.' : got.length > was ? BUGS[+b.dataset.b][0] + '. Fixed.' : 'That one is already fixed.'; drawLog(); }
  else { say.textContent = 'Nothing wrong here. Keep looking.'; mock.classList.remove('miss'); void mock.offsetWidth; mock.classList.add('miss'); }
});
$('#all').onclick = () => { $$('.bug', mock).forEach(hit); say.textContent = 'All seven are fixed. Start over to compare.'; drawLog(); };
$('#again').onclick = () => { got = []; names.forEach(([b, t]) => { b.classList.remove('fixed'); b.setAttribute('aria-label', t); }); say.textContent = 'Start with the greeting.'; drawLog(); };
drawLog();

/* Contrast lab */
const hsl = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
const lt = $('#lt'), lb = $('#lb'), hu = $('#hu'), field = $('#field'), num = $('#num'), lis = $$('#verd li'); let mine = false;
const pairOf = (t = +lt.value) => [hsl(+hu.value, .92, t / 100), hsl(+hu.value, .92, lb.value / 100)];
const drawLab = () => {
  const [ink, bg] = pairOf(), r = ratio(ink, bg), s = clamp(Math.log(r) / Math.log(21), 0, 1);
  field.style.setProperty('--fi', hex(ink)); field.style.setProperty('--fb', hex(bg));
  num.textContent = num1(floor1(r)) + ':1'; num.style.setProperty('--wt', Math.round(mix(150, 850, s)));
  [3, 4.5, 7].forEach((n, i) => { const ok = r >= n; lis[i].className = ok ? 'ok' : ''; $('span', lis[i]).textContent = ok ? 'pass' : 'fail'; });
  $('#pair').textContent = `${hex(ink)} on ${hex(bg)}`;
};
[lt, lb, hu].forEach(i => i.oninput = () => { mine = true; drawLab(); });
let drag = false; const setX = e => { mine = true; lt.value = clamp((e.clientX / innerWidth - .06) / .88, 0, 1) * 100; drawLab(); };
field.onpointerdown = e => { drag = true; if (e.pointerType === 'mouse') setX(e); }; addEventListener('pointerup', () => drag = false); addEventListener('pointercancel', () => drag = false);
field.onpointermove = e => { if (drag) setX(e); };
$('#fix').onclick = () => {
  mine = true; const from = +lt.value; let best = null;
  for (let v = 0; v <= 100; v++) if (ratio(...pairOf(v)) >= 4.5 && (best === null || Math.abs(v - from) < Math.abs(best - from))) best = v;
  if (best === null) return;
  if (calm) { lt.value = best; return drawLab(); }
  const t0 = performance.now(); const go = n => { const t = clamp((n - t0) / 600, 0, 1); lt.value = Math.round(mix(from, best, 1 - (1 - t) ** 3)); drawLab(); if (t < 1) requestAnimationFrame(go); }; requestAnimationFrame(go);
};
drawLab();
if (!calm) { let lv = -1; job(field, () => { if (mine) return; const b = field.getBoundingClientRect(), v = Math.round(mix(66, 100, clamp((innerHeight - b.top) / (innerHeight * 1.1), 0, 1))); if (v !== lv) { lv = v; lt.value = v; drawLab(); } }); }

/* Factory: each gate wipes the word and the card to the next state */
const fab = $('.fab'), run = $('#run'), stage = $('#stage'), gates = $$('.gate'), lisF = $$('li', stage), words = $$('.word', stage), belt = $('#belt'); let F = {};
const fitFab = () => {
  if (calm) return;
  const W = stage.clientWidth, C = $('.card', stage).offsetWidth, S = Math.max(W * .82, C * 2.1);
  const T = W + 80 + 3 * S;
  F = { W, C, S, T, left: (W - C) / 2, pad: parseFloat(getComputedStyle(words[0]).paddingLeft) };
  run.style.setProperty('--len', `${innerHeight + T * (W < 700 ? 1.15 : .8)}px`);
  words.forEach(w => {
    w.style.setProperty('--fs', '100px'); const r = document.createRange(); r.selectNodeContents(w);
    const fs = Math.min(innerHeight * .4 / .72, 94 * (W - 2 * F.pad) / r.getBoundingClientRect().width); w.style.setProperty('--fs', fs + 'px');
    w.style.top = Math.max(76, 76 + innerHeight * .26 + C * .3 - fs * .72) + 'px';
  });
  belt.innerHTML = '<i></i>'.repeat(Math.ceil((W + 120) / 42) + 1); fkey = -1;
};
let fkey = -1;
if (!calm) {
  fab.classList.add('go'); fitFab();
  job(run, () => {
    const b = run.getBoundingClientRect(), p = clamp(-b.top / (b.height - innerHeight), 0, 1); if (p === fkey) return; fkey = p;
    const gx = gates.map((g, i) => { const v = F.W + 40 + i * F.S - p * F.T; g.style.transform = `translateX(${v}px)`; return v; });
    let now = 0; gx.forEach((v, i) => { if (v < F.W / 2) now = i + 1; });
    lisF.forEach((li, i) => {
      const l = i ? gx[i - 1] : -99, r = i < 4 ? gx[i] : F.W + 99;
      words[i].style.clipPath = `inset(-10% ${clamp(F.W - r, 0, F.W)}px -10% ${clamp(l, 0, F.W)}px)`;
      li.children[1].style.clipPath = `inset(0 ${clamp(F.left + F.C - r, 0, F.C)}px 0 ${clamp(l - F.left, 0, F.C)}px round 22px)`;
      li.classList.toggle('now', i === now);
    });
    belt.style.setProperty('--rot', -p * F.T / 16 + 'rad');
  });
}

/* Prototype 1: dial */
const dial = $('#dial'), ticks = $('#ticks'), deg = $('#deg'); let val = 21;
ticks.innerHTML = Array.from({ length: 33 }, (_, i) => `<line y1="-112" y2="-${i % 4 ? 126 : 140}" transform="rotate(${-135 + i * 270 / 32})"/>`).join('');
const setDial = v => {
  val = clamp(Math.round(v * 2) / 2, 14, 30); const p = (val - 14) / 16;
  $('#knob').style.transform = `rotate(${-135 + p * 270}deg)`; [...ticks.children].forEach((t, i) => t.classList.toggle('on', i === Math.round(p * 32)));
  deg.textContent = num1(val, val % 1 ? 1 : 0) + '°'; deg.style.setProperty('--wt', Math.round(mix(250, 850, p))); dial.setAttribute('aria-valuenow', val); dial.setAttribute('aria-valuetext', num1(val, val % 1 ? 1 : 0) + ' °C');
};
const ang = e => { const b = dial.getBoundingClientRect(); return Math.atan2(e.clientX - b.left - b.width / 2, -(e.clientY - b.top - b.height / 2)) * 180 / Math.PI; };
let grab = null, raw = 21;
dial.onpointerdown = e => { dial.setPointerCapture(e.pointerId); grab = ang(e); raw = val; };
dial.onpointermove = e => { if (grab === null) return; const a = ang(e); let d = a - grab; if (d > 180) d -= 360; if (d < -180) d += 360; grab = a; raw = clamp(raw + d / 270 * 16, 14, 30); setDial(raw); };
dial.onpointerup = dial.onpointercancel = () => grab = null;
dial.onkeydown = e => { const s = { ArrowUp: .5, ArrowRight: .5, ArrowDown: -.5, ArrowLeft: -.5, PageUp: 2, PageDown: -2 }[e.key]; if (s) setDial(val + s); else if (e.key === 'Home') setDial(14); else if (e.key === 'End') setDial(30); else return; e.preventDefault(); };
setDial(21);

/* Prototype 2: hold to delete */
const hold = $('#hold'), ht = $('#holdt'), hh = $('#holdh'); let hp = 0, down = false, gone = false, hr = 0, block = false;
const hstep = () => { let t0 = performance.now(); cancelAnimationFrame(hr); const f = n => { const dt = n - t0; t0 = n; hp = clamp(hp + (down ? dt / 1500 : -dt / 350), 0, 1); hold.style.setProperty('--p', gone ? 0 : hp); hh.style.setProperty('--wt', gone ? 600 : Math.round(mix(600, 200, hp)));
  if (hp >= 1 && !gone) { gone = true; down = false; hp = 0; block = true; hold.style.setProperty('--p', 0); hold.classList.add('gone'); ht.textContent = 'Bring it back'; hh.textContent = 'Deleted'; return; }
  if (down || hp > 0) hr = requestAnimationFrame(f); }; hr = requestAnimationFrame(f); };
const press = () => { block = false; if (!gone) { down = true; hstep(); } }, lift = () => { if (down) { down = false; hstep(); } };
hold.onpointerdown = press; hold.onpointerup = hold.onpointerleave = hold.onpointercancel = lift; hold.oncontextmenu = e => e.preventDefault();
hold.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) press(); }; hold.onkeyup = e => { if (e.key === ' ' || e.key === 'Enter') lift(); }; hold.onblur = lift;
hold.onclick = () => { if (gone && !block) { gone = false; hold.classList.remove('gone'); ht.textContent = 'Hold to delete'; hh.textContent = 'Not deleted'; hh.style.setProperty('--wt', 600); } block = false; };

/* Prototype 3: swipe deck */
const P = { p: '#F6B1CF', o: '#0D2E30', b: '#A3349B', r: '#FA5D1E', w: '#fff' };
const ART = [
  `<rect width="210" height="280" fill="${P.b}"/><circle cx="105" cy="118" r="74" fill="${P.w}"/><path d="M105 44a74 74 0 0 1 0 148z" fill="${P.r}"/><rect x="24" y="222" width="162" height="34" rx="17" fill="${P.p}"/>`,
  `<rect width="210" height="280" fill="${P.w}"/><rect x="22" y="24" width="120" height="26" fill="${P.o}"/><rect x="22" y="58" width="166" height="26" fill="${P.o}"/><rect x="22" y="104" width="78" height="78" fill="${P.r}"/><rect x="110" y="104" width="78" height="78" fill="${P.p}"/><rect x="22" y="192" width="78" height="66" fill="${P.p}"/><rect x="110" y="192" width="78" height="66" fill="${P.b}"/>`,
  `<rect width="210" height="280" fill="${P.o}"/><path d="M0 190q52-90 105-30t105-60v180H0z" fill="${P.r}"/><path d="M0 230q60-50 110-14t100-34v98H0z" fill="${P.p}"/><circle cx="150" cy="64" r="28" fill="${P.w}"/>`,
  `<rect width="210" height="280" fill="${P.r}"/><rect x="22" y="22" width="166" height="148" rx="74" fill="${P.o}"/><circle cx="82" cy="96" r="15" fill="${P.w}"/><circle cx="128" cy="96" r="15" fill="${P.w}"/><rect x="22" y="190" width="166" height="20" fill="${P.w}"/><rect x="22" y="222" width="108" height="20" fill="${P.w}"/>`];
const deck = $('#deck'), tally = $('#tally'); let yes = 0, all = 0;
deck.innerHTML = ART.map(a => `<div><svg viewBox="0 0 210 280" aria-hidden="true">${a}</svg></div>`).join('');
const lay = () => [...deck.children].reverse().forEach((c, i) => { c.style.transition = calm ? 'none' : 'transform .5s var(--ease)'; c.style.transform = `translateY(${i * 9}px) rotate(${[0, 4, -5, 7][i]}deg) scale(${1 - i * .03})`; });
let flying = false;
const fling = dir => { if (flying) return; flying = true; const c = deck.lastElementChild; all++; if (dir > 0) yes++; tally.textContent = `${yes} of ${all}`; tally.style.setProperty('--wt', Math.round(400 + 400 * yes / all)); c.style.transition = calm ? 'none' : 'transform .32s ease-in'; c.style.transform = `translate(${dir * 130}%,-6%) rotate(${dir * 24}deg)`; setTimeout(() => { deck.prepend(c); flying = false; lay(); }, calm ? 0 : 330); };
let sw = null;
deck.onpointerdown = e => { if (flying) return; deck.setPointerCapture(e.pointerId); sw = { x: e.clientX, d: 0 }; };
deck.onpointermove = e => { if (!sw) return; sw.d = e.clientX - sw.x; const c = deck.lastElementChild; c.style.transition = 'none'; c.style.transform = `translateX(${sw.d}px) rotate(${sw.d * .09}deg)`; };
deck.onpointerup = () => { if (!sw) return; const d = sw.d; sw = null; Math.abs(d) > 60 ? fling(Math.sign(d)) : lay(); }; deck.onpointercancel = () => { sw = null; lay(); };
$('#yes').onclick = () => fling(1); $('#no').onclick = () => fling(-1); lay();

/* Portraits (see faces.js): eyes and head turn slightly towards the pointer */
const fe = $$('.face').map((el, i) => { el.innerHTML = FACES[i]; return { el, eyes: $('.pu', el), front: $('.fr', el), x: 0, y: 0 }; });
job($('#faces'), () => { const bs = fe.map(f => f.el.getBoundingClientRect()); fe.forEach((f, i) => {
  const b = bs[i], dx = mouse.x - b.left - b.width / 2, dy = mouse.y - b.top - b.height * .5, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 260), k = calm ? 1 : .09;
  const nx = f.x + (dx / d * m - f.x) * k, ny = f.y + (dy / d * m - f.y) * k; if (Math.abs(nx - f.x) + Math.abs(ny - f.y) < .002) return; f.x = nx; f.y = ny;
  f.eyes.setAttribute('transform', `translate(${(nx * 3).toFixed(2)} ${(ny * 2.4).toFixed(2)})`); f.front.setAttribute('transform', `translate(${(nx * 2.4).toFixed(2)} ${(ny * 1.6).toFixed(2)})`);
}); });

/* Contact */
const endh = $('#endh'), ek = new Kinetic($$('.kin', endh), () => innerHeight * .54), E1 = { x: innerWidth * .3, y: 0 }; let el2 = '';
job(endh, () => { const b = endh.getBoundingClientRect(); E1.x += (mouse.x - E1.x) * (calm ? 1 : .12); E1.y += (mouse.y - b.top - E1.y) * (calm ? 1 : .12); const k = E1.x.toFixed(0) + ' ' + E1.y.toFixed(0) + ek.fs; if (k !== el2) { el2 = k; ek.draw(E1.x, E1.y + endh.offsetTop); } });
const chips = $$('#chips button'), letter = $('#letter'), copied = $('#copied'), hint = copied.innerHTML;
const write = () => { const c = chips.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent), l = c.length > 1 ? c.slice(0, -1).join(', ') + ' and ' + c.at(-1) : c[0]; letter.textContent = `Hi NIX! ${l ? `We need ${l}.` : 'We’re not sure what we need yet.'} Here’s a link to the screen that worries us. When could you take a look?`; copied.innerHTML = hint; };
chips.forEach(b => b.onclick = () => { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); write(); }); write();
$('#copy').onclick = async () => { try { await navigator.clipboard.writeText(letter.textContent); copied.textContent = 'Copied. Send it to hello@nixdesign.example'; } catch { getSelection().selectAllChildren(letter); copied.textContent = 'Couldn’t copy, so we selected the text for you. Send it to hello@nixdesign.example'; } };

/* Header menu and timeline */
let auditing = false;
const more = $('.more');
more.onclick = e => { if (e.target.closest('a,button')) more.open = false; };
addEventListener('pointerdown', e => { if (!more.contains(e.target)) more.open = false; });
addEventListener('keydown', e => { if (e.key === 'Escape' && more.open) { more.open = false; $('summary', more).focus(); } });
const nav = $('#nav'), line = $('#line'), head = $('b', line), stops = $$('a', line), secs = $$('main > section[id]');
const topOf = el => el.getBoundingClientRect().top + scrollY;
const paint = () => {
  let cur = secs[0]; for (const s of secs) if (s.getBoundingClientRect().top <= innerHeight * .35) cur = s;
  if (!calm) nav.style.setProperty('--rot', scrollY * .12 + 'deg');
  $$('nav a', nav).forEach(a => a.classList.toggle('on', a.hash === '#' + cur.id));
  // The playhead moves evenly between chapter labels, whatever the length of each chapter
  const run = $('#run').getBoundingClientRect(), y = scrollY + innerHeight * .35, marks = [...stops.map(a => topOf($(a.hash))), topOf($('#contact'))];
  const xs = [...stops.map(a => a.offsetLeft + a.offsetWidth / 2), line.offsetWidth - 22];
  let k = 0; while (k < 3 && y >= marks[k + 1]) k++;
  head.style.transform = `translateX(${mix(xs[k], xs[k + 1], clamp((y - marks[k]) / (marks[k + 1] - marks[k]), 0, 1))}px)`;
  stops.forEach((a, i) => a.classList.toggle('on', i === k));
  const pinned = !calm && run.top < innerHeight * .4 && run.bottom > innerHeight * .75;   // the factory has its own belt there
  line.classList.toggle('show', y > marks[0] && y < marks[4] && !pinned && !auditing && !document.documentElement.classList.contains('vibed'));
};
addEventListener('scroll', paint, { passive: true }); paint();

/* Self-audit: measures the colours the browser actually renders */
const over = $('#over'), bar = $('#bar');
const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
const ground = e => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > .5) return c.slice(0, 3); } return [255, 255, 255]; };
const measurePage = () => {
  const out = []; let min = 99, n = 0, bad = 0, small = 0, tgt = 0;
  for (const e of $$('body *')) {
    if (e.closest('[data-exhibit],.xray,.vh,#over,#bar,#nixbar,.skip,script,svg') || !e.checkVisibility({ visibilityProperty: true })) continue;
    const text = e.matches('.kin') || (!e.closest('.kin') && [...e.childNodes].some(c => c.nodeType === 3 && c.data.trim()));
    const box = e.getBoundingClientRect();
    if (e.matches('button,a,input,[role=slider]') && !e.closest('p')) { tgt++; if (box.height < 43.5 || box.width < 43.5) small++; }
    if (!text || !box.width || e.closest('#wave') && e.tagName === 'SPAN') { if (!e.matches('#wave')) continue; }
    const r = ratio(rgb(getComputedStyle(e.id === 'wave' && e.firstElementChild || e).color).slice(0, 3), ground(e)); n++; min = Math.min(min, r); if (r < 4.5) bad++;
    if (!e.closest('#nav')) out.push(`<i style="left:${box.left + scrollX}px;top:${box.top + scrollY}px;width:${box.width}px;height:${box.height}px"><b>${num1(floor1(r))}:1</b></i>`);
  }
  return { out, min, n, bad, small, tgt };
};
const audit = () => {
  const { out, min, n, bad, small, tgt } = measurePage();
  over.innerHTML = out.join('');
  $('p', bar).innerHTML = `<b>${n} text elements checked.</b> Weakest contrast is ${num1(floor1(min))}:1, ${bad} below 4.5:1. Targets under 44 px: ${small} of ${tgt}. The demos, broken on purpose, don’t count.`;
};
const setAudit = v => { auditing = v; if (v) audit(); over.hidden = bar.hidden = !v; $$('[data-check]').forEach(b => b.setAttribute('aria-pressed', v)); paint(); };
$$('[data-check]').forEach(b => b.onclick = () => setAudit(!auditing));
$('#off').onclick = () => { setAudit(false); $('.check').focus({ preventScroll: true }); };
addEventListener('keydown', e => { if (e.key === 'Escape' && auditing) setAudit(false); });

/* Resize. Phone browsers change height as the address bar hides, so small height changes are ignored */
let rw = innerWidth, rh = innerHeight, rt;
const refit = () => { hk.fit(); scene?.measure(); ek.fit(); fitFab(); last = el2 = ''; paint(); if (auditing) audit(); };
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (rw === innerWidth && Math.abs(rh - innerHeight) < 130) return; rw = innerWidth; rh = innerHeight; if (!document.documentElement.classList.contains('vibed')) refit(); dispatchEvent(new Event('nix:resize')); }, 120); });

const loop = n => { for (const j of jobs) if (j.on) j.fn(n); requestAnimationFrame(loop); };
requestAnimationFrame(loop);

/* Shared with the other scripts */
const nix = { $, $$, calm, clamp, mix, ratio, floor1, num1, job, measurePage, refit, paint, setAudit };
startScreen(nix); startVibes(nix); startAgents(nix);
};
const F1 = document.fonts;
Promise.race([Promise.all([F1.load('560 40px Outfit', 'NIX')]), new Promise(r => setTimeout(r, 3000))]).then(start, start);
}
