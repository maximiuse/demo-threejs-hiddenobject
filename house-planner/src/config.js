// Загрузка конфигов. Пути считаются от расположения самого модуля, поэтому планировщик можно положить в любую папку сайта.
const ROOT = new URL('../', import.meta.url);

export async function loadConfig(root = ROOT) {
  const read = async (name) => {
    const res = await fetch(new URL(`config/${name}.json`, root), { cache: 'no-cache' });
    if (!res.ok) throw new Error(`config/${name}.json: HTTP ${res.status}`);
    return res.json();
  };
  const [catalog, prices, app, texts] = await Promise.all(['catalog', 'prices', 'app', 'texts'].map(read));
  return { catalog, prices, app, texts };
}

export function option(catalog, group, id) {
  return catalog.groups[group]?.options.find((o) => o.id === id);
}

/** Материал отделки по выбранной опции. */
export function material(catalog, state, group) {
  if (group === 'entrance') {
    const o = option(catalog, 'entrance', state.entrance);
    return option(catalog, 'cladding', o.use ?? state.cladding).material;
  }
  return option(catalog, group, state[group]).material;
}
