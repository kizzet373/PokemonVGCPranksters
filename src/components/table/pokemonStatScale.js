import { championStatOrder } from '../../utils/championStats.js';

export function getPokemonStatRanges(rows, minimumEntries) {
  const ranges = {};

  for (const row of rows) {
    if ((row.count ?? 0) < minimumEntries) continue;
    for (const stat of championStatOrder) {
      const value = row.championsStats?.[stat];
      if (!Number.isFinite(value)) continue;
      const range = ranges[stat] ??= { min: value, max: value };
      range.min = Math.min(range.min, value);
      range.max = Math.max(range.max, value);
    }
  }

  return ranges;
}

export function pokemonStatPercent(value, range) {
  if (!Number.isFinite(value) || !range || range.min === range.max) return undefined;
  return Math.max(0, Math.min(100, (value - range.min) / (range.max - range.min) * 100));
}
