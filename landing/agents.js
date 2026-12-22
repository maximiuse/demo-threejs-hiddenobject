/* Two agents and a designer argue over the statement. Plays once, takes under five seconds. */
const startAgents = ({ $, $$, calm }) => {
  const box = $('.state'), wave = $('#wave'), thread = $('#thread'), notes = $$('li', thread), gap = $('#gap');
  const cur = Object.fromEntries($$('.cur', box).map(c => [c.dataset.who, c]));
  const vibed = () => document.documentElement.classList.contains('vibed');
  const word = $$('span', wave).find(s => s.textContent.startsWith('faster'));
  let played = false, done = false;
  const at = el => { const b = el.getBoundingClientRect(), o = box.getBoundingClientRect(); return { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height }; };
  const move = (who, x, y, ms = 700) => { const c = cur[who]; c.style.transitionDuration = calm ? '0s' : ms + 'ms,.25s'; c.style.transform = `translate(${Math.round(Math.min(x, box.clientWidth - c.offsetWidth - 12))}px,${Math.round(y)}px)`; };
  const show = (...els) => els.forEach(e => e.classList.add('in'));
  const park = () => { const n = notes.map(at); ['copy', 'space', 'ana'].forEach((w, i) => move(w, n[i].x + n[i].w + (box.clientWidth > 700 ? 14 : -34), n[i].y + n[i].h - (box.clientWidth > 700 ? 26 : 12))); };
  const finish = () => { done = true; show(...notes, ...Object.values(cur)); notes[0].classList.add('cut'); word.classList.remove('sel'); gap.classList.remove('in'); park(); };

  const play = async () => {
    const t0 = performance.now(), till = ms => new Promise(r => setTimeout(r, Math.max(0, t0 + ms - performance.now())));
    const w = at(word), p = at(wave), lh = parseFloat(getComputedStyle(wave).lineHeight);
    move('space', -140, p.y + lh, 0); move('copy', box.clientWidth * .5, p.y + p.h + 260, 0); move('ana', box.clientWidth - 90, p.y + p.h + 240, 0); void box.offsetWidth;
    show(cur.space); move('space', p.x + 14, p.y + lh * 2 - 6, 650);
    await till(350); show(cur.copy); move('copy', w.x + w.w * .7, w.y + w.h * .8, 750);
    await till(650); gap.style.cssText = `left:${p.x - 9}px;top:${p.y + lh}px;height:${lh}px`; gap.firstElementChild.textContent = Math.round(lh) + ' px'; show(gap);
    await till(1150); word.classList.add('sel');
    await till(1500); show(notes[0]);
    await till(2250); { const n = at(notes[1]); move('space', n.x + n.w + (box.clientWidth > 700 ? 14 : -34), n.y + n.h - (box.clientWidth > 700 ? 26 : 12), 600); } gap.classList.remove('in');
    await till(2750); show(notes[1]);
    await till(3150); { const n = at(notes[0]); show(cur.ana); move('ana', n.x + n.w * .55, n.y + n.h * .5, 700); }
    await till(3950); notes[0].classList.add('cut'); word.classList.remove('sel');
    await till(4200); show(notes[2]); finish();
  };
  if (calm) { finish(); addEventListener('load', park); }
  new IntersectionObserver((e, o) => { if (!e.some(v => v.isIntersecting) || vibed()) return; if (calm) { park(); return; } if (played) return; played = true; o.disconnect(); play(); }, { threshold: .7 }).observe(thread);
  addEventListener('nix:resize', () => { if (done && !vibed()) park(); });
  addEventListener('nix:back', () => { if (done) park(); });
};
