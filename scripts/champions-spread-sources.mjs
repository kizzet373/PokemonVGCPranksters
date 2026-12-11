import { Generations } from '@smogon/calc';
import { spreadSpeciesId } from '../src/data/championsSpreads.js';

const generation = Generations.get(9);
export const natureIds = new Set([...generation.natures].map(({ id }) => id));

export function validPoints(points) {
  return Array.isArray(points) && points.length === 6
    && points.every((value) => Number.isInteger(value) && value >= 0 && value <= 32)
    && points.reduce((total, value) => total + value, 0) <= 66;
}

export function roundPercent(percent) {
  return Number(percent.toFixed(1));
}

export function megaIdForSet(name, item) {
  const id = spreadSpeciesId(name);
  const forms = Object.entries(generation.items.get(spreadSpeciesId(item))?.megaStone ?? {});
  const match = forms.find(([base, mega]) => id === spreadSpeciesId(base) || id === spreadSpeciesId(mega));
  return match ? spreadSpeciesId(match[1]) : null;
}

export function collectSharedSpreads(teams, throughMonth) {
  const bySpecies = new Map();
  const seen = new Set();

  for (const team of teams) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(team.date) || team.date.slice(0, 7) > throughMonth) continue;
    const keys = [team.paste && `paste:${team.paste}`, team.code && `code:${team.code}`].filter(Boolean);
    if (keys.some((key) => seen.has(key))) continue;
    const sets = Array.isArray(team.sets) ? team.sets : [];
    if (!sets.length) continue;
    for (const key of keys) seen.add(key);

    for (const [name, item, , , rawNature, , points] of sets.filter(Array.isArray)) {
      const nature = spreadSpeciesId(rawNature);
      // Unspecified points in an open team sheet can be encoded as all zeroes.
      if (!natureIds.has(nature) || !validPoints(points) || !points.some(Boolean)) continue;
      const id = megaIdForSet(name, item) ?? spreadSpeciesId(name);
      if (!id) continue;
      if (!bySpecies.has(id)) bySpecies.set(id, new Map());

      const spreads = bySpecies.get(id);
      const key = `${nature}:${points.join('/')}`;
      const entry = spreads.get(key) ?? { nature, points, count: 0, date: '' };
      entry.count += 1;
      if (team.date > entry.date) entry.date = team.date;
      spreads.set(key, entry);
    }
  }

  return Object.fromEntries([...bySpecies].sort(([a], [b]) => a.localeCompare(b)).map(([id, spreads]) => {
    const entries = [...spreads.values()];
    const total = entries.reduce((sum, entry) => sum + entry.count, 0);
    const { nature, points, count } = entries.sort((a, b) => b.count - a.count || b.date.localeCompare(a.date))[0];
    return [id, [nature, points, roundPercent(100 * count / total), count, total]];
  }));
}

export function inferMegaSpread(sortedSpreads, megaPercent) {
  const [first, second] = sortedSpreads;
  if (!first || !second || !Number.isFinite(megaPercent) || megaPercent <= 0 || megaPercent > 100) return null;

  // Even if every non-Mega build used the top spread, it must still beat the next spread among Mega builds.
  return first.percent - (100 - megaPercent) - second.percent > 0.2 ? first.statPoints : null;
}
