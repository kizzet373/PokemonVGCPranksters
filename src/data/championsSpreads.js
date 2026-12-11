export const spreadStats = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

export function spreadSpeciesId(value) {
  const id = String(value ?? '').toLowerCase()
    .replace(/\u2640/g, '-f').replace(/\u2642/g, '')
    .replace(/-male$/i, '').replace(/-female$/i, '-f').replace(/-breed$/i, '')
    .replace(/[^a-z0-9]/g, '');

  return { basculegionm: 'basculegion', indeedeem: 'indeedee', meowsticm: 'meowstic', oricoriobaile: 'oricorio' }[id] ?? id;
}

export function topSetSpreadKey(set) {
  return JSON.stringify([set?.ability ?? null, set?.item ?? null, [...(set?.attacks ?? [])].sort()]);
}

export function spreadSourcesForScope(sources, scope) {
  if (!scope?.month || !scope?.format) return {};

  return Object.fromEntries(['showdown', 'ladder'].map((type) => [type, sources
    .filter((entry) => entry.type === type && entry.format === scope.format.toLowerCase()
      && entry.month <= scope.month)
    .sort((a, b) => b.month.localeCompare(a.month))[0]]));
}

export function getObservedSpread(reports, pokemon, aliases = []) {
  const ids = [...new Set([pokemon?.id, ...aliases, pokemon?.name].map(spreadSpeciesId).filter(Boolean))];
  const find = (report) => ids.map((id) => report?.species?.[id]).find(Boolean);
  const pair = find(reports?.showdown);

  if (pair) {
    const [nature, points, spreadPercent] = pair;
    return { nature, points, spreadPercent, source: reports.showdown };
  }

  const ladder = find(reports?.ladder);
  const tournament = find(reports?.tournament);
  const topSet = pokemon?.topSets?.[0];
  const tournamentNature = topSet && tournament?.[topSetSpreadKey(topSet)];
  const [nature, naturePercent] = tournamentNature ?? ladder?.[0] ?? [];
  const [points, spreadPercent] = ladder?.[1] ?? [];

  return nature || points ? {
    nature, naturePercent, points, spreadPercent,
    source: points || !tournamentNature ? reports.ladder : reports.tournament,
    natureSource: tournamentNature ? reports.tournament : reports.ladder,
  } : null;
}
