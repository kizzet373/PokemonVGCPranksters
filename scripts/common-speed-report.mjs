import { spreadSpeciesId } from '../src/data/championsSpreads.js';
import { readStatPoints } from '../src/data/tournamentSpreads.js';

export function countSpeedInvestment(counts, pokemon) {
  const points = readStatPoints(pokemon.statPoints)?.[5];
  const id = spreadSpeciesId(pokemon.id || pokemon.name);
  if (points === undefined || !id) return;
  const byPoints = counts.get(id) ?? new Map();
  const entry = byPoints.get(points) ?? { count: 0, natures: new Map() };
  entry.count += 1;
  if (pokemon.nature) {
    const nature = spreadSpeciesId(pokemon.nature);
    entry.natures.set(nature, (entry.natures.get(nature) ?? 0) + 1);
  }
  byPoints.set(points, entry);
  counts.set(id, byPoints);
}

export function serializeCommonSpeeds(counts) {
  return Object.fromEntries([...counts].sort(([a], [b]) => a.localeCompare(b)).map(([id, byPoints]) => {
    const [points, { count, natures }] = [...byPoints].sort(([a, A], [b, B]) => B.count - A.count || a - b)[0];
    const nature = [...natures].sort(([a, A], [b, B]) => B - A || a.localeCompare(b))[0]?.[0] ?? null;
    const total = [...byPoints.values()].reduce((sum, entry) => sum + entry.count, 0);
    return [id, [points, nature, count, total]];
  }));
}
