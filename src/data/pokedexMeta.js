import { formKey } from './pokemonSearch.js';

function dexAliases(entry) {
  return [entry.id, entry.championsId, entry.name, entry.id.replace(/-(male|female)-mega$/, (_, sex) => `-${sex[0]}-mega`),
    entry.id.replace(/^gourgeist-super$/, 'gourgeist-super-size')].map(formKey);
}

export function withPokedexMeta(dex, report, statsByName) {
  const byAlias = new Map();
  for (const entry of dex) {
    for (const key of dexAliases(entry)) {
      if (key && !byAlias.has(key)) byAlias.set(key, entry.id);
    }
  }

  const metaById = new Map();
  for (const row of report) {
    const id = formKey(row.id);
    const name = formKey(row.name);
    const stats = statsByName.get(name);
    const dexId = byAlias.get(id) ?? byAlias.get(formKey(stats?.pokeApiName)) ?? byAlias.get(name);
    if (!dexId || (metaById.has(dexId) && (metaById.get(dexId).count ?? 0) >= (row.count ?? 0))) continue;
    metaById.set(dexId, row);
  }

  return dex.map((entry) => {
    const meta = metaById.get(entry.id);
    if (!meta) return entry;
    const { count, usagePercent, record, topSets, topAbilityItems } = meta;
    return { ...entry, count, usagePercent, record, topSets, topAbilityItems, meta };
  });
}
