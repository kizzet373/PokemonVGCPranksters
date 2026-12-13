import { championStatOrder } from '../utils/championStats.js';

export const pokemonRangeFields = [
  ...championStatOrder.map((key) => ({ key, ceiling: 300 })),
  { key: 'usagePercent', ceiling: 100, percentage: true },
  { key: 'winRate', ceiling: 100, percentage: true },
];

export const emptyPokemonFilters = { types: [], ranges: {} };

export function countPokemonFilters({ types, ranges }) {
  return types.length + Object.values(ranges).filter(({ min, max }) => min !== '' || max !== '').length;
}

export function matchesPokemonFilters(row, { types, ranges }, typing = row.typing ?? []) {
  if (!types.every((type) => typing.includes(type))) return false;

  return Object.entries(ranges).every(([key, { min, max }]) => {
    if (min === '' && max === '') return true;
    const value = key === 'usagePercent' ? row.usagePercent : key === 'winRate' ? row.record?.winRate : (row.championsStats ?? row.baseStats)?.[key];
    return Number.isFinite(value) && (min === '' || value >= Number(min)) && (max === '' || value <= Number(max));
  });
}
