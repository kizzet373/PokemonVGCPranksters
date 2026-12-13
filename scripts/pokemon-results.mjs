import { isMetricEligibleStanding } from './metric-filters.mjs';

const resultLimit = 12;

function compareResults(a, b) {
  return a.placing - b.placing || (b.tournament.players ?? 0) - (a.tournament.players ?? 0)
    || b.tournament.date.localeCompare(a.tournament.date) || a.tournament.id.localeCompare(b.tournament.id)
    || a.player.localeCompare(b.player);
}

export function createPokemonResults() {
  return { grouped: new Map(), split: new Map() };
}

export function addPokemonResults(reports, { tournament, standings = [] }, normalize, splitMega) {
  const { id, name, date, players, format } = tournament;
  const event = { id, name, date, players, format };

  for (const [standingIndex, standing] of standings.entries()) {
    const placing = Number(standing.placing);
    if (!Number.isInteger(placing) || placing < 1 || Number(standing.drop) > 0 || !isMetricEligibleStanding(standing)) continue;
    if (!standing.team?.length) continue;

    const grouped = standing.team.map(normalize);
    const split = grouped.map(splitMega);
    for (const [mode, team] of [['grouped', grouped], ['split', split]]) {
      const result = { tournament: event, standingIndex, placing, player: standing.name || standing.player || 'Unknown player', record: standing.record,
        team: team.map(({ id: memberId }) => memberId) };
      for (const pokemonId of new Set(team.map(({ id: memberId }) => memberId).filter(Boolean))) {
        for (const report of reports) {
          const bucket = report[mode];
          if (!bucket.has(pokemonId)) bucket.set(pokemonId, []);
          const best = bucket.get(pokemonId);
          if (best.length === resultLimit && compareResults(result, best.at(-1)) >= 0) continue;
          best.push(result);
          best.sort(compareResults);
          if (best.length > resultLimit) best.pop();
        }
      }
    }
  }
}

export function serializePokemonResults(reports) {
  const results = [];
  const ids = new Map();
  const tournaments = Object.create(null);
  const rankings = Object.fromEntries(Object.entries(reports).map(([mode, entries]) => [mode,
    Object.fromEntries([...entries].sort(([a], [b]) => a.localeCompare(b)).map(([id, best]) => [id, best.map((result) => {
      if (!ids.has(result)) {
        const { tournament, standingIndex, placing, player, record, team } = result;
        ids.set(result, results.length);
        tournaments[tournament.id] = tournament;
        results.push({ tournamentId: tournament.id, standingIndex, placing, player, record, team });
      }
      return ids.get(result);
    })])),
  ]));
  return { tournaments, results, ...rankings };
}
