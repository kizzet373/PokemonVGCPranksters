import { formKey } from './pokemonSearch.js';
import { getPokemonChampionStats } from '../utils/championStats.js';

function dexAliases(entry) {
  return [entry.id, entry.championsId, entry.name, entry.id.replace(/-(male|female)-mega$/, (_, sex) => `-${sex[0]}-mega`),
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

function matchReportRow(row, byAlias, statsByName) {
  const name = formKey(row.name);
  const stats = statsByName.get(name);
  const dexEntry = byAlias.get(formKey(row.id)) ?? byAlias.get(formKey(stats?.pokeApiName)) ?? byAlias.get(name);
  const championsStats = getPokemonChampionStats(row, stats?.baseStats ?? dexEntry?.baseStats);
  return { dexEntry, row: championsStats ? { ...row, championsStats } : row };
}

export function withMetaChampionStats(report, statsByName, dex) {
  const byAlias = indexPokedexAliases(dex);
  return report.map((row) => matchReportRow(row, byAlias, statsByName).row);
}

export function withPokedexMeta(dex, report, statsByName) {
  const byAlias = indexPokedexAliases(dex);
  const metaById = new Map();
  for (const reportRow of report) {
    const { dexEntry, row } = matchReportRow(reportRow, byAlias, statsByName);
    const dexId = dexEntry?.id;
    if (!dexId || (metaById.has(dexId) && (metaById.get(dexId).count ?? 0) >= (row.count ?? 0))) continue;
    metaById.set(dexId, row);
  }

  return dex.map((entry) => {
    const meta = metaById.get(entry.id);
    const championsStats = meta?.championsStats ?? getPokemonChampionStats(entry);
    const row = championsStats ? { ...entry, championsStats } : entry;
    if (!meta) return row;
    const { count, usagePercent, record, topSets, topAbilityItems } = meta;
    return { ...row, count, usagePercent, record, topSets, topAbilityItems, meta };
  });
}
