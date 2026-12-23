// Расчёт цены. Все ставки — в config/prices.json.
import { option } from './config.js';
import { isActive } from './state.js';

/** Цена опции без округления валюты: число или сумма ставок × количества из layout.qty. */
export function rawPrice(spec, qty) {
  if (typeof spec === 'number') return spec;
  return Object.entries(spec ?? {}).reduce((sum, [unit, rate]) => sum + rate * (unit === 'fixed' ? 1 : qty[unit] ?? 0), 0);
}

export function makePricing(prices) {
  const vat = prices.vatRate;
  const step = prices.roundTo || 0.01;
  const cents = (v) => Math.round(v * 100) / 100;
  const digits = (n) => new Intl.NumberFormat(prices.locale, { style: 'currency', currency: prices.currency, minimumFractionDigits: n, maximumFractionDigits: n });
  const whole = digits(0);
  const exact = digits(2);

  /** Цена опции с НДС. */
  const optionPrice = (group, id, qty) => {
    const v = Math.round(rawPrice(prices.options[group][id], qty) / step) * step;
    return cents(prices.pricesIncludeVat ? v : v * (1 + vat));
  };

  return {
    optionPrice,
    format: (v) => (Number.isInteger(cents(v)) ? whole : exact).format(v),

    /** Строки сметы и итоги. */
    quote(state, catalog, qty) {
      const lines = [];
      for (const step of catalog.steps) {
        for (const group of step.groups) {
          if (!isActive(catalog, group, state)) continue;
          for (const id of [state[group]].flat()) {
            const o = option(catalog, group, id);
            const price = optionPrice(group, id, qty);
            lines.push({ step: step.id, group, id, title: catalog.groups[group].title, name: o.name, price, empty: id === 'none' });
          }
        }
      }
      const total = cents(lines.reduce((s, l) => s + l.price, 0));
      const net = cents(total / (1 + vat));
      return { lines, total, net, vat: cents(total - net), vatRate: vat };
    },
  };
}
