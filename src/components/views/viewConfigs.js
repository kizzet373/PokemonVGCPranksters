import { categoryConfig } from '../../config/categories';
import {
  loadPlayerIndex,
  loadPlayerReport,
  loadTournamentReport,
  loadUsageReport,
} from '../../data/reportDataClient';
import { formatNumber, formatTournamentFormat, formatWholeNumber } from '../../utils/format';

function buildUsageMetrics(label) {
  return ({ activeScope, rows, stats }) => [
    { label: 'Tournaments', value: formatNumber(activeScope.totals.tournaments) },
    { label: 'Teams', value: formatNumber(activeScope.totals.recordsWithTeams) },
    { label: 'Pokemon sets', value: formatNumber(activeScope.totals.pokemonSets) },
    { label: `Total ${label}`, value: stats ? formatNumber(rows.length) : '...' },
  ];
}

function buildPlayerMetrics({ activeScope }) {
  return [
    { label: 'Tournaments', value: activeScope ? formatNumber(activeScope.totals.tournaments) : '...' },
    { label: 'Ranked Players', value: activeScope ? formatNumber(activeScope.totals.players) : '...' },
    { label: 'Average Size', value: activeScope ? formatWholeNumber(activeScope.totals.averageTournamentSize) : '...' },
    { label: 'Total Games', value: activeScope ? formatNumber(activeScope.totals.totalGamesPlayed) : '...' },
  ];
}

function buildTournamentMetrics({ rows, stats, tournamentFormat }) {
  const playerTotal = rows.reduce((total, tournament) => total + (tournament.players ?? 0), 0);
  const formatLabel = tournamentFormat ? formatTournamentFormat(tournamentFormat) : 'All Formats';

  return [
    { label: 'Tournaments', value: stats ? formatNumber(rows.length) : '...' },
    { label: 'Players', value: stats ? formatNumber(playerTotal) : '...' },
    { label: 'Average Tournament Size', value: stats && rows.length ? formatWholeNumber(playerTotal / rows.length) : '...' },
    { label: 'Format', value: formatLabel },
  ];
}

function loadUsageStats(category) {
  return async (scope, { separateMegas = false } = {}) => {
    return loadUsageReport(scope, category, { separateMegas });
  };
}

async function loadPlayerStats(scope) {
  const index = await loadPlayerIndex();
  const playerScope = index.scopes.find(({ id }) => id === scope.id);
  if (!playerScope) throw new Error('Missing player report for this scope');
  return loadPlayerReport(playerScope);
}

async function loadTournamentStats(scope) {
  return loadTournamentReport(scope);
}

function getRows(dataKey) {
  return (stats) => stats?.[dataKey] ?? [];
}

function usageViewConfig(category) {
  const config = categoryConfig[category];

  return {
    ...config,
    getMetrics: buildUsageMetrics(config.label),
    getRows: getRows(config.dataKey),
    loadStats: loadUsageStats(category),
  };
}

export const viewConfigs = {
  pokemon: usageViewConfig('pokemon'),
  items: usageViewConfig('items'),
  moves: usageViewConfig('moves'),
  players: {
    ...categoryConfig.players,
    getMetrics: buildPlayerMetrics,
    getRows: getRows(categoryConfig.players.dataKey),
    loadStats: loadPlayerStats,
  },
  tournaments: {
    ...categoryConfig.tournaments,
    getMetrics: ({ rows, stats }) => buildTournamentMetrics({ rows, stats, tournamentFormat: stats?.tournamentFormat }),
    getRows: getRows(categoryConfig.tournaments.dataKey),
    loadStats: loadTournamentStats,
  },
};
