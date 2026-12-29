import { isMetricEligibleStanding } from './metric-filters.mjs';

export function* pairingSyncQueue(buckets, preferredScopeId) {
  const preferred = [...(buckets.get(preferredScopeId) ?? [])].sort((a, b) => b.players - a.players);
  const other = new Map(buckets);
  other.delete(preferredScopeId);
  let nextPreferred = 0;
  while (nextPreferred < preferred.length || other.size) {
    if (nextPreferred < preferred.length) {
      yield* preferred.slice(nextPreferred, nextPreferred + 3);
      nextPreferred += 3;
    }
    if (other.size) {
      const [key, candidates] = other.entries().next().value;
      other.delete(key);
      const [first, ...rest] = candidates;
      if (rest.length) other.set(key, rest);
      yield first;
    }
  }
}

export function packLimitlessPairings(pairings) {
  return pairings.flatMap(({ player1, player2, winner }) => {
    if (!player1 || !player2 || player1 === player2) return [];
    const outcome = winner === player1 ? 1 : winner === player2 ? -1 : winner === 0 ? 0 : null;
    return outcome === null ? [] : [[String(player1), String(player2), outcome]];
  });
}

const nameKey = (name) => String(name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const roundResults = new Map([['W', 1], ['L', -1], ['T', 0], ['D', 0]]);

export function rosterMatchResults(standings, pairings, selectPokemon) {
  const eligible = standings.filter((entry) => isMetricEligibleStanding(entry) && entry.team?.length);
  const byId = new Map();
  const keyFor = pairings ? (entry) => String(entry.player ?? '') : (entry) => nameKey(entry.name);
  for (const entry of eligible) {
    const id = keyFor(entry);
    if (id) byId.set(id, byId.has(id) ? null : entry);
  }
  const candidates = pairings ?? eligible.flatMap((entry) => {
    const id = keyFor(entry);
    return Object.entries(entry.rounds ?? {}).flatMap(([round, match]) => {
      const other = nameKey(match?.name);
      const outcome = roundResults.get(match?.result);
      const reverse = byId.get(other)?.rounds?.[round];
      if (id >= other || outcome === undefined || nameKey(reverse?.name) !== id
          || roundResults.get(reverse?.result) !== -outcome) return [];
      return [[id, other, outcome]];
    });
  });
  const teams = new Map();
  function members(id) {
    if (!teams.has(id)) {
      const team = byId.get(id)?.team ?? [];
      teams.set(id, [...new Map(team.map((pokemon) => {
        const selected = selectPokemon(pokemon);
        return [selected.id, selected];
      })).values()].filter(({ id }) => id));
    }
    return teams.get(id);
  }
  return candidates.flatMap(([left, right, outcome]) => {
    if (left === right || ![-1, 0, 1].includes(outcome)) return [];
    const a = members(left);
    const b = members(right);
    return a.length && b.length ? [[a, b, outcome]] : [];
  });
}

export function createMatchupCounts() {
  return { tournaments: 0, matches: 0, pairs: new Map() };
}

export function countRosterMatchups(counts, matches, metaIds) {
  if (!matches.length) return;
  counts.tournaments += 1;
  counts.matches += matches.length;
  for (const [a, b, result] of matches) {
    const shared = new Set(a.filter(({ id }) => b.some((other) => other.id === id)).map(({ id }) => id));
    for (const [roster, opposing, outcome] of [[a, b, result], [b, a, -result]]) {
      for (const { id } of roster) {
        if (!metaIds.has(id)) continue;
        if (!counts.pairs.has(id)) counts.pairs.set(id, new Map());
        const matchups = counts.pairs.get(id);
        for (const { id: opponent } of opposing) {
          if (id === opponent || !metaIds.has(opponent) || (shared.has(id) && shared.has(opponent))) continue;
          if (!matchups.has(opponent)) matchups.set(opponent, [0, 0, 0]);
          matchups.get(opponent)[outcome === 1 ? 0 : outcome === -1 ? 1 : 2] += 1;
        }
      }
    }
  }
}

export const minimumDecidedMatches = 50;
const matchupLimit = 30;
const rate = ([, wins, losses]) => wins / (wins + losses);
const sample = ([, wins, losses]) => wins + losses;

export function serializeMatchupCounts({ tournaments, matches, pairs }, names) {
  const species = Object.fromEntries([...pairs].sort(([a], [b]) => a.localeCompare(b)).flatMap(([id, matchups]) => {
    const rows = [...matchups].map(([opponent, record]) => [opponent, ...record])
      .filter((row) => sample(row) >= minimumDecidedMatches);
    if (!rows.length) return [];
    const best = rows.sort((a, b) => rate(b) - rate(a) || sample(b) - sample(a) || a[0].localeCompare(b[0]))
      .slice(0, Math.min(matchupLimit, Math.ceil(rows.length / 2)));
    const bestIds = new Set(best.map(([opponent]) => opponent));
    const worst = rows.filter(([opponent]) => !bestIds.has(opponent))
      .sort((a, b) => rate(a) - rate(b) || sample(b) - sample(a) || a[0].localeCompare(b[0])).slice(0, matchupLimit);
    return [[id, { best, worst }]];
  }));
  const displayed = new Set(Object.values(species)
    .flatMap(({ best, worst }) => [...best, ...worst].map(([id]) => id)));
  const pokemon = Object.fromEntries([...displayed].sort().map((id) => [id, names.get(id)]));
  return { tournaments, matches, minimumDecidedMatches, pokemon, species };
}
