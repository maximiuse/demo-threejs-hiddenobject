/* "Vibe-code this page": swaps the design for the generic AI look, then nixes it again.
   Original nodes are kept and put back as they were, so nothing has to be rebuilt. */
const startVibes = ({ $, $$, calm, measurePage, refit, paint, setAudit }) => {
  const root = document.documentElement, bar = $('#nixbar'), msg = $('p', bar), btn = $('button', bar), ruin = $('#ruin');
  const FEATURE = ['✨ Supercharge Your Workflow', 'Leverage the power of AI to unlock seamless experiences and take your business to the next level.'];
  const SLOP = [
    ['.logo span', 'NIX.ai ✨'], ['#wave', 'In today’s fast-paced digital landscape, we leverage cutting-edge AI to unlock seamless, next-level experiences. ✨'],
    ['.serv h2', 'Powerful Features ⚡'], ...[1, 2, 3].flatMap(i => [[`.serv li:nth-child(${i}) h3`, FEATURE[0]], [`.serv li:nth-child(${i}) p`, FEATURE[1]]]),
    ['.vibe h2', 'Elevate Your Vibe 💜'], ['.vibe .sub', 'Say goodbye to complexity and hello to effortless innovation.'],
    ['.field h2', 'Accessibility First ♿'], ['#scope h3', 'Unlock Your Visual Potential 🔍'], ['#scope .sub', 'Upload anything. Experience everything.'], ['.checks h3', 'Built for Everyone 🌍'],
    ['.fab h2', 'Build at the Speed of Thought 🚀'], ['.fab .intro .sub', 'It’s not just a factory. It’s a revolution.'],
    ['.proto h2', 'Endless Possibilities 🌈'], ['.proto .intro .sub', 'Your journey to amazing starts here.'],
    ['.team h2', 'Meet the Dream Team 🤝'], ['.team .intro .sub', 'Passionate innovators on a mission to empower undefined.'], ['#faces li:nth-child(2) h3', 'Tim undefined'], ['#faces li:nth-child(4) h3', '[object Object]'],
    ['.split .a h2', 'AI 🤖'], ['.split .h h2', 'You 🫵'], ['#endh', 'Ready to Get Started? 🎉'], ['#chl', 'Join 1,000,000+ happy users today!'], ['.end footer p', '© 2023 Your Company Name. Made with 💜 and AI.']
  ];
  let kept = [], busy = false, timer = 0;

  const swap = on => {
    // Hold on to the section being looked at: the two versions have different heights
    const secs = $$('main > section'), sec = secs.findLast(s => s.getBoundingClientRect().top <= innerHeight * .4) || secs[0], b = sec.getBoundingClientRect(), part = sec === secs[0] ? 0 : (innerHeight * .4 - b.top) / b.height;
    if (on) kept = SLOP.map(([s, t]) => { const el = $(s), nodes = [...el.childNodes]; const [, a, e] = t.match(/^(.*?)(\p{Extended_Pictographic}\uFE0F?)?$/u); el.replaceChildren(a); if (e) { const i = document.createElement('span'); i.className = 'emo'; i.textContent = e; el.append(i); } return [el, nodes]; });
    else { kept.forEach(([el, nodes]) => el.replaceChildren(...nodes)); kept = []; }
    root.classList.add('still'); root.classList.toggle('vibed', on);   // no transitions, or the check below reads half-way colours
    $('#slop').hidden = !on; bar.hidden = false; bar.classList.toggle('done', !on);
    refit();
    if (sec !== secs[0]) { const n = sec.getBoundingClientRect(); scrollTo({ top: scrollY + n.top + n.height * part - innerHeight * .4, behavior: 'instant' }); }
    else if (on) scrollTo({ top: 0, behavior: 'instant' });
    const m = measurePage();
    msg.innerHTML = on ? `<b>Shipped! 🎉</b> ${m.bad} of ${m.n} text elements are now below 4.5:1, and nobody knows what we do.` : `<b>Nixed.</b> ${m.bad} of ${m.n} text elements are below 4.5:1. The weakest is ${(Math.floor(m.min * 10 + 1e-6) / 10).toFixed(1)}:1.`;
    root.classList.remove('still');
    btn.textContent = on ? 'Nix it' : 'Close'; paint(); if (!on) dispatchEvent(new Event('nix:back'));
  };
  const close = () => {
    clearTimeout(timer); const had = bar.contains(document.activeElement); bar.hidden = true; if (!had) return;
    const s = $$('main > section').findLast(e => e.getBoundingClientRect().top <= innerHeight * .4); if (!s || s.id === 'top') ruin.focus({ preventScroll: true }); else { s.tabIndex = -1; s.focus({ preventScroll: true }); }
  };
  const after = on => { busy = false; delete root.dataset.sweep; btn.focus({ preventScroll: true }); clearTimeout(timer); if (!on) { const t = () => { if (bar.matches(':hover') || btn.matches(':focus-visible')) timer = setTimeout(t, 2000); else close(); }; timer = setTimeout(t, 7000); } };
  const go = on => {
    if (busy) return; busy = true; setAudit(false); clearTimeout(timer);
    if (calm || !document.startViewTransition) { swap(on); after(on); return; }
    bar.hidden = true; root.dataset.sweep = on ? 'ruin' : 'nix';
    const t = document.startViewTransition(() => swap(on)); t.ready.catch(() => {}); t.finished.then(() => after(on), () => after(on));
  };
  const vibed = () => root.classList.contains('vibed');
  ruin.onclick = () => go(true); btn.onclick = () => vibed() ? go(false) : close();
  addEventListener('keydown', e => { if (e.key === 'Escape' && !bar.hidden) vibed() ? go(false) : close(); });
  $$('[data-check]').forEach(b => b.addEventListener('click', () => { if (!vibed() && !bar.hidden) close(); }));
  addEventListener('nix:resize', () => { if (vibed()) refit(); });
};
