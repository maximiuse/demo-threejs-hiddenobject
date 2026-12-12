// Генерация примеров и раскладов.
import { mulberry32, hashString, randInt, pick, shuffle } from './rng.js';
import { solve } from './solver.js';

export const LEVELS_PER_DIFFICULTY = 30;

export const DIFFICULTIES = {
  start: {
    id: 'start',
    name: 'Старт',
    desc: 'Примеры до 40: сложение, вычитание, простое умножение',
    answers: 4, per: 4, slots: 3, cols: 4, down: [0, 1, 1, 2],
    range: [8, 40],
  },
  easy: {
    id: 'easy',
    name: 'Разминка',
    desc: 'Сложение и вычитание до 100, таблица умножения',
    answers: 4, per: 4, slots: 3, cols: 4, down: [0, 1, 2, 3],
    range: [12, 60],
  },
  medium: {
    id: 'medium',
    name: 'Тренировка',
    desc: 'Двузначные числа, умножение, деление, два действия',
    answers: 5, per: 5, slots: 3, cols: 5, down: [0, 1, 2, 3, 4],
    range: [24, 144],
  },
  hard: {
    id: 'hard',
    name: 'Мастер',
    desc: 'Порядок действий, скобки, квадраты и проценты',
    answers: 6, per: 6, slots: 3, cols: 5, down: [1, 2, 3, 4, 5],
    range: [30, 200],
  },
};

const MINUS = '−';
const TIMES = '×';
const DIV = '÷';

// Пары множителей a*b = n, где lo <= a <= aMax и lo <= b <= bMax.
function factorPairs(n, lo, aMax, bMax) {
  const res = [];
  for (let a = lo; a <= aMax; a++) {
    if (n % a === 0) {
      const b = n / a;
      if (b >= lo && b <= bMax) res.push([a, b]);
    }
  }
  return res;
}

// Пример в столбик из двух чисел: "a" / "op b".
function binary(a, op, b) {
  return { op, text: `${a}${op}${b}`, lines: [String(a), `${op} ${b}`] };
}

// --- Генераторы операций. Каждый возвращает пример с ответом T или null. ---

const ops = {
  add(rng, T, min = 2) {
    if (T < min * 2) return null;
    const a = randInt(rng, min, T - min);
    return binary(a, '+', T - a);
  },
  sub(rng, T, min = 2, maxB = 50, maxA = 99) {
    const hi = Math.min(maxB, maxA - T);
    if (hi < min) return null;
    const b = randInt(rng, min, hi);
    return binary(T + b, MINUS, b);
  },
  mul(rng, T, lo = 2, aMax = 10, bMax = 10) {
    const pairs = factorPairs(T, lo, aMax, bMax);
    if (!pairs.length) return null;
    let [a, b] = pick(rng, pairs);
    if (rng() < 0.5) [a, b] = [b, a];
    return binary(a, TIMES, b);
  },
  div(rng, T, bMax = 9, aMax = 100) {
    const b = randInt(rng, 2, bMax);
    const a = T * b;
    if (a > aMax) return null;
    return binary(a, DIV, b);
  },
  // a×b ± c
  mulPlus(rng, T, fMax = 12, cMax = 30) {
    const c = randInt(rng, 2, Math.min(cMax, T - 4));
    if (c < 2) return null;
    const pairs = factorPairs(T - c, 2, fMax, fMax);
    if (!pairs.length) return null;
    const [a, b] = pick(rng, pairs);
    return { op: 'mix', text: `${a}${TIMES}${b}+${c}`, lines: [`${a}${TIMES}${b}`, `+ ${c}`] };
  },
  mulMinus(rng, T, fMax = 12, cMax = 30) {
    const c = randInt(rng, 2, cMax);
    const pairs = factorPairs(T + c, 2, fMax, fMax);
    if (!pairs.length) return null;
    const [a, b] = pick(rng, pairs);
    return { op: 'mix', text: `${a}${TIMES}${b}${MINUS}${c}`, lines: [`${a}${TIMES}${b}`, `${MINUS} ${c}`] };
  },
  // (a ± b) × c
  paren(rng, T) {
    const cs = [];
    for (let c = 2; c <= 9; c++) if (T % c === 0 && T / c >= 5) cs.push(c);
    if (!cs.length) return null;
    const c = pick(rng, cs);
    const s = T / c;
    if (rng() < 0.5) {
      const a = randInt(rng, 2, s - 2);
      return { op: 'paren', text: `(${a}+${s - a})${TIMES}${c}`, lines: [`(${a}+${s - a})`, `${TIMES} ${c}`] };
    }
    const b = randInt(rng, 2, 25);
    return { op: 'paren', text: `(${s + b}${MINUS}${b})${TIMES}${c}`, lines: [`(${s + b}${MINUS}${b})`, `${TIMES} ${c}`] };
  },
  // a² ± d
  square(rng, T) {
    const opts = [];
    for (let a = 4; a <= 15; a++) {
      const d = T - a * a;
      if (d !== 0 && Math.abs(d) <= 60) opts.push([a, d]);
    }
    if (!opts.length) return null;
    const [a, d] = pick(rng, opts);
    const tail = d > 0 ? `+ ${d}` : `${MINUS} ${-d}`;
    return { op: 'square', text: `${a}²${d > 0 ? '+' : MINUS}${Math.abs(d)}`, lines: [`${a}²`, tail] };
  },
  // p% от N
  percent(rng, T) {
    const opts = [];
    for (const p of [5, 10, 20, 25, 40, 50, 75, 150]) {
      if ((T * 100) % p === 0) {
        const N = (T * 100) / p;
        if (N <= 1000 && N !== T) opts.push([p, N]);
      }
    }
    if (!opts.length) return null;
    const [p, N] = pick(rng, opts);
    return { op: 'percent', text: `${p}% от ${N}`, lines: [`${p}%`, `от ${N}`] };
  },
  // a ÷ b + c
  divPlus(rng, T) {
    const c = randInt(rng, 2, Math.min(40, T - 3));
    if (c < 2) return null;
    const q = T - c;
    const b = randInt(rng, 3, 9);
    const a = q * b;
    if (a > 999) return null;
    return { op: 'mix', text: `${a}${DIV}${b}+${c}`, lines: [`${a}${DIV}${b}`, `+ ${c}`] };
  },
};

// Набор операций и их веса для каждого уровня сложности.
const recipes = {
  start: [
    [3, (r, T) => ops.add(r, T, 2)],
    [3, (r, T) => ops.sub(r, T, 2, 20, 40)],
    [2, (r, T) => ops.mul(r, T, 2, 10, 10)],
  ],
  easy: [
    [3, (r, T) => ops.add(r, T, 2)],
    [3, (r, T) => ops.sub(r, T, 2, 50, 99)],
    [2, (r, T) => ops.mul(r, T, 2, 10, 10)],
    [1, (r, T) => ops.div(r, T, 9, 100)],
  ],
  medium: [
    [2, (r, T) => ops.add(r, T, 11)],
    [2, (r, T) => ops.sub(r, T, 11, 89, 250)],
    [2, (r, T) => ops.mul(r, T, 2, 12, 30)],
    [2, (r, T) => ops.div(r, T, 12, 600)],
    [1, (r, T) => ops.mulPlus(r, T, 12, 30)],
    [1, (r, T) => ops.mulMinus(r, T, 12, 30)],
  ],
  hard: [
    [2, (r, T) => ops.mulPlus(r, T, 15, 60)],
    [2, (r, T) => ops.mulMinus(r, T, 15, 60)],
    [2, (r, T) => ops.paren(r, T)],
    [1, (r, T) => ops.square(r, T)],
    [2, (r, T) => ops.percent(r, T)],
    [1, (r, T) => ops.divPlus(r, T)],
    [1, (r, T) => ops.mul(r, T, 3, 9, 99)],
    [1, (r, T) => ops.div(r, T, 9, 999)],
  ],
};

function weightedPick(rng, list) {
  const total = list.reduce((s, [w]) => s + w, 0);
  let x = rng() * total;
  for (const item of list) {
    x -= item[0];
    if (x < 0) return item[1];
  }
  return list[list.length - 1][1];
}

// Подбирает `count` разных примеров с ответом T. null, если не вышло.
export function makeExpressions(rng, diffId, T, count) {
  const recipe = recipes[diffId];
  const byText = new Map();
  for (let attempt = 0; attempt < 400 && byText.size < count * 3; attempt++) {
    const e = weightedPick(rng, recipe)(rng, T);
    if (e && !byText.has(e.text)) byText.set(e.text, e);
  }
  const all = [...byText.values()];
  if (all.length < count) return null;
  // Стараемся взять примеры разных видов, а не только сложение.
  shuffle(rng, all);
  const chosen = [];
  const usedOps = new Set();
  for (const e of all) {
    if (chosen.length < count && !usedOps.has(e.op)) { chosen.push(e); usedOps.add(e.op); }
  }
  for (const e of all) {
    if (chosen.length < count && !chosen.includes(e)) chosen.push(e);
  }
  if (usedOps.size < 2) return null;
  return chosen;
}

// Первые уровни каждой сложности — на одну стопку короче.
export function answersFor(diffId, level) {
  const d = DIFFICULTIES[diffId];
  return level <= 10 ? d.answers - 1 : d.answers;
}

function pickAnswers(rng, diff, count) {
  const [lo, hi] = diff.range;
  const result = [];
  let guard = 0;
  while (result.length < count && guard++ < 1000) {
    const T = randInt(rng, lo, hi);
    if (!result.some((r) => r.value === T)) {
      const exprs = makeExpressions(rng, diff.id, T, diff.per);
      if (exprs) result.push({ value: T, exprs });
    }
  }
  return result;
}

// Строит раздачу: карты, колонки, колода. Не проверяет решаемость.
export function buildDeal(diffId, seed, count = DIFFICULTIES[diffId].answers) {
  const diff = DIFFICULTIES[diffId];
  const rng = mulberry32(seed);
  const answers = pickAnswers(rng, diff, count);
  const cards = [];
  for (const a of answers) {
    cards.push({ id: cards.length, kind: 'answer', value: a.value, need: diff.per });
    for (const e of a.exprs) {
      cards.push({ id: cards.length, kind: 'expr', value: a.value, text: e.text, lines: e.lines });
    }
  }
  const order = shuffle(rng, cards.map((c) => c.id));
  const cols = diff.down.map((downCount) => {
    const col = [];
    for (let i = 0; i < downCount; i++) col.push([order.pop(), false]);
    col.push([order.pop(), true]);
    return col;
  });
  return {
    diff: diffId,
    seed,
    cards,
    cols,
    stock: order, // последний элемент — верх колоды
    slots: diff.slots,
    answers: answers.length,
  };
}

// Раздача, которую гарантированно можно пройти.
export function createDeal(diffId, baseSeed, count = DIFFICULTIES[diffId].answers) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const seed = (baseSeed + attempt * 7919) >>> 0;
    const deal = buildDeal(diffId, seed, count);
    if (deal.answers === count && solve(deal)) return deal;
  }
  throw new Error('Не удалось построить решаемый расклад');
}

export function levelSeed(diffId, level) {
  return hashString(`svetylik:${diffId}:${level}`);
}
