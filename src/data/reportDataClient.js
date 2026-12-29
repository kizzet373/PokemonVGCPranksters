import championsMegaMetadata from './champions-mega-metadata.json';
import assetIndex from './asset-index.json';
import typeMatchups from './type-matchups.json';
import countryNames from './country-names.json';
import { publicDataUrl } from './publicDataUrl';
import { normalizeDataValues } from '../utils/dataNormalization';
import { spreadSourcesForScope } from './championsSpreads';
import { defaultMetaScope, isAllFormatsScope, matchesMetaScope } from './metaScopes';
import { withTournamentSpreads } from './tournamentSpreads';

const jsonCache = new Map();

function safeFileSegment(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

async function fetchJson(pathname, label = pathname, normalize = true) {
  if (jsonCache.has(pathname)) {
    return jsonCache.get(pathname);
  }

  const request = fetch(publicDataUrl(pathname)).then(async (response) => {
    if (!response.ok) throw new Error(`Failed to load ${label}`);
    const document = await response.json();
    return normalize ? normalizeDataValues(document) : document;
  }).catch((error) => {
    jsonCache.delete(pathname);
    throw error;
  });
  jsonCache.set(pathname, request);
  return request;
}

export async function loadUsageIndex() {
  return fetchJson('usage-stats/index.json', 'usage index');
}

export async function loadScopeMoveUsage(scope) {
  const published = await loadRawDocument('calc_move_usage').catch(() => null);
  if (published?.scopeId === scope.id) return published;
  const { pokemon } = await loadUsageReport(scope, 'pokemon', { separateMegas: true });
  const species = Object.fromEntries(pokemon.map((entry) => {
    const counts = new Map();
    for (const set of entry.topSets ?? []) {
      for (const move of set.attacks ?? []) {
        const id = move.replace(/[^a-z0-9]/g, '');
        counts.set(id, (counts.get(id) ?? 0) + set.count);
      }
    }
    return [entry.id.replace(/[^a-z0-9]/g, ''), [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id]) => id)];
  }));
  return { scopeId: scope.id, species };
}

export async function loadCommonSpeedReport(scope) {
  const [report, reference] = await Promise.all([
    fetchJson(`usage-stats/common-speed/${safeFileSegment(scope.id)}.json`, 'common Speed investments').catch(() => null),
    scope.format ? loadChampionsSpreads(scope).catch(() => null) : null,
  ]);
  if (!report && !reference) throw new Error('No common Speed report for this scope');
  return { ...report, reference };
}

export function loadTeamFilterReport(scope, size) {
  return fetchJson(`usage-stats/team-filters/${safeFileSegment(scope.id)}/${size}.json`, 'team composition filters', false);
}

export function loadTeamFilterPokemon(scope) {
  return fetchJson(`usage-stats/team-filters/${safeFileSegment(scope.id)}/pokemon.json`, 'team filter Pokemon', false);
}

export async function loadChampionsSpreads(scope) {
  const activeScope = isAllFormatsScope(scope) ? defaultMetaScope((await loadUsageIndex()).scopes) : scope;
  if (!activeScope?.format) return {};

  const { sources } = await fetchJson('champions-spreads/index.json', 'Champions spread index');
  const candidates = spreadSourcesForScope(sources, activeScope);
  const paths = {
    showdown: candidates.showdown?.path,
    ladder: candidates.ladder?.path,
    community: candidates.community?.path,
    tournament: `tournament/${activeScope.id}.json`,
  };
  return Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([type, path]) => [
    type,
    path ? await fetchJson(`champions-spreads/${path}`).catch(() => null) : null,
  ])));
}

export async function loadUsageReport(scope, category, { separateMegas = false } = {}) {
  const file = category === 'pokemon' && separateMegas
    ? scope.files.pokemonSeparateMegas ?? scope.files.pokemon
    : scope.files[category];

  if (!file) {
    throw new Error(`Missing usage shard ${file}`);
  }

  const report = await fetchJson(file, `${category} usage ${scope.id}`);

  if (category !== 'pokemon') {
    return report;
  }

  const pokemonStats = await loadRawDocument('pokemon_stats');
  const typingByName = new Map((pokemonStats.pokemon ?? []).map((pokemon) => [pokemon.name, pokemon.typing ?? []]));

  return {
    ...report,
    pokemon: (report.pokemon ?? []).map((pokemon) => ({
      ...pokemon,
      typing: pokemon.typing ?? typingByName.get(pokemon.name) ?? [],
    })),
  };
}

export async function loadPlayerIndex() {
  return fetchJson('prankster-elo/index.json', 'Prankster ELO index');
}

export async function loadPlayerReport(scope) {
  return fetchJson(scope.file, scope.label ?? scope.id);
}

async function loadTournamentSpreads() {
  return fetchJson('tournament-spreads.json', 'tournament spreads', false).then(({ tournaments }) => tournaments).catch(() => null);
}

export async function loadPlayerDetails(playerId) {
  const [details, spreads] = await Promise.all([
    fetchJson(`prankster-elo/players/${safeFileSegment(playerId)}.json`, `player ${playerId}`),
    loadTournamentSpreads(),
  ]);
  return { ...details, standings: (details.standings ?? []).map((standing) =>
    withTournamentSpreads(standing, standing.tournamentId, standing.placing, spreads, [details.player?.name, playerId])) };
}

export async function loadTournamentReport(scope) {
  const [tournamentsData, spreads] = await Promise.all([loadRawDocument('tournament_index'), loadTournamentSpreads()]);
  const tournaments = (tournamentsData.tournaments ?? [])
    .filter((tournament) => matchesMetaScope(tournament, scope))
    .map((tournament) => {
      if (!tournament.winner) return tournament;
      const winner = withTournamentSpreads(tournament.winner, tournament.id, 1, spreads);
      return { ...tournament, winner };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  const playerTotal = tournaments.reduce((total, tournament) => total + (tournament.players ?? 0), 0);

  return {
    schemaVersion: 1,
    scope,
    tournamentFormat: scope.format ?? '',
    totals: {
      tournaments: tournaments.length,
      players: playerTotal,
      averageTournamentSize: tournaments.length ? Number((playerTotal / tournaments.length).toFixed(4)) : 0,
    },
    tournaments,
  };
}

export async function loadStandings(tournamentId) {
  const standingsIndex = await loadRawDocument('standings_index');
  const entry = standingsIndex.byTournamentId?.[tournamentId];

  if (!entry?.file) {
    return null;
  }

  const [report, spreads] = await Promise.all([fetchJson(entry.file, `standings ${tournamentId}`), loadTournamentSpreads()]);
  return { ...report, standings: (report.standings ?? []).map((standing) =>
    withTournamentSpreads(standing, tournamentId, standing.placing, spreads)) };
}

export async function loadPokemonResults(scopeId, pokemonId, separateMegas) {
  const report = await fetchJson(`usage-stats/pokemon-results/${safeFileSegment(scopeId)}.json`, 'Pokemon top results', false);
  const rankings = separateMegas ? report.split : report.grouped;
  return (rankings[pokemonId] ?? []).map((index) => {
    const result = report.results[index];
    return { ...result, tournament: report.tournaments[result.tournamentId] };
  });
}

export async function loadPokemonMatchups(scopeId, separateMegas) {
  const report = await fetchJson(`usage-stats/matchups/${safeFileSegment(scopeId)}.json`, 'Pokemon matchups', false);
  return separateMegas ? report.split : report.grouped;
}

export async function loadRawDocument(documentType) {
  const fetchedDocuments = {
    pokemon_stats: 'pokemon-stats.json',
    champions_learnsets: 'champions-learnsets.json',
    calc_move_usage: 'usage-stats/calc-moves.json',
    standings_index: 'standings-index.json',
    tournament_index: 'regulation-m-a-tournaments.json',
    usage_index: 'usage-stats/index.json',
  };
  const bundledDocuments = {
    asset_index: assetIndex,
    champions_mega_metadata: championsMegaMetadata,
    country_names: countryNames,
    type_matchups: typeMatchups,
  };
  const fetchedPath = fetchedDocuments[documentType];

  if (fetchedPath) {
    return fetchJson(fetchedPath, documentType);
  }

  const document = bundledDocuments[documentType];

  if (!document) {
    throw new Error(`Missing raw document ${documentType}`);
  }

  return normalizeDataValues(document);
}
