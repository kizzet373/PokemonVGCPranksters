import { formKey } from './pokemonSearch.js';
import { getPokemonChampionStats } from '../utils/championStats.js';

function dexAliases(entry) {
  return [entry.id, entry.championsId, entry.name, String(entry.pokeApiId ?? ''), entry.id.replace(/-(male|female)-mega$/, (_, sex) => `-${sex[0]}-mega`),
    entry.id.replace(/^gourgeist-super$/, 'gourgeist-super-size')].map(formKey);
}

function indexPokedexAliases(dex) {
  const byAlias = new Map();
  for (const entry of dex) {
    for (const key of dexAliases(entry)) {
      if (key && !byAlias.has(key)) byAlias.set(key, entry);
    }
  }

  return byAlias;
}

export function mergePokemonCatalog(report, dex, statsByName) {
  const byAlias = indexPokedexAliases(dex);
  const covered = new Set();
  const reported = report.map((row) => {
    const name = formKey(row.name);
    const stats = statsByName.get(name);
    const catalog = byAlias.get(formKey(row.id)) ?? byAlias.get(formKey(stats?.pokeApiName)) ?? byAlias.get(name);
    if (catalog) covered.add(catalog.id);
    const championsStats = getPokemonChampionStats(row, stats?.baseStats ?? catalog?.baseStats);
    return { ...row, catalog, championsStats };
  });

  return [...reported, ...dex.filter(({ id }) => !covered.has(id)).map((entry) => ({
    ...entry,
    championsStats: getPokemonChampionStats(entry),
  }))];
}
