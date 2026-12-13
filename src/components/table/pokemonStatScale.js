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
  if (value === 100) return 50;
  if (!Number.isFinite(value) || !range || range.min === range.max) return undefined;
  if (value < 100) {
    const distance = 100 - Math.min(range.min, value);
    return Math.max(0, 50 - (100 - value) / distance * 50);
  }
  const distance = Math.max(range.max, value) - 100;
  return Math.min(100, 50 + (value - 100) / distance * 50);
}
