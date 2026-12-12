// Проверка: все уровни кампании строятся, решаемы и примеры посчитаны верно.
import { createDeal, levelSeed, answersFor, DIFFICULTIES, LEVELS_PER_DIFFICULTY } from '../js/generator.js';

function evaluate(text) {
  let t = text.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
  t = t.replace(/(\d+)²/g, '($1*$1)');
  t = t.replace(/(\d+)% от (\d+)/, '($1*$2/100)');
  return Function(`return (${t})`)();
}

let failed = 0;
for (const diff of Object.keys(DIFFICULTIES)) {
  const t0 = Date.now();
  let attemptsMax = 0;
  for (let level = 1; level <= LEVELS_PER_DIFFICULTY; level++) {
    const base = levelSeed(diff, level);
    const deal = createDeal(diff, base, answersFor(diff, level));
    if (deal.answers !== answersFor(diff, level)) { failed++; console.error(`${diff} #${level}: не то число ответов`); }
    attemptsMax = Math.max(attemptsMax, Math.round(((deal.seed - base) >>> 0) / 7919));
    for (const c of deal.cards) {
      if (c.kind !== 'expr') continue;
      const v = evaluate(c.text);
      if (v !== c.value) { failed++; console.error(`${diff} #${level}: ${c.text} = ${v}, ожидалось ${c.value}`); }
    }
    const ids = [...deal.stock, ...deal.cols.flat().map(([id]) => id)].sort((a, b) => a - b);
    if (ids.length !== deal.cards.length || ids.some((id, i) => id !== i)) { failed++; console.error(`${diff} #${level}: карты потеряны`); }
  }
  console.log(`${diff}: ${LEVELS_PER_DIFFICULTY} уровней за ${Date.now() - t0} мс, макс. перегенераций ${attemptsMax}`);
}
const sample = createDeal('start', levelSeed('start', 1), answersFor('start', 1));
console.log('Пример (Старт, ур. 1):', sample.cards.filter((c) => c.kind === 'expr').slice(0, 16).map((c) => `${c.text}=${c.value}`).join('  '));
if (failed) { console.error(`Ошибок: ${failed}`); process.exit(1); }
console.log('OK');
