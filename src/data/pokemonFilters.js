import { championStatOrder } from '../utils/championStats.js';

export const pokemonRangeFields = [
  ...championStatOrder.map((key) => ({ key, ceiling: 300 })),
  { key: 'usagePercent', ceiling: 100, percentage: true },
  { key: 'winRate', ceiling: 100, percentage: true },
];

export const emptyPokemonFilters = { types: [], ranges: {} };

export function readPokemonFilters(params, validTypes) {
  const types = [...new Set((params.get('types') ?? '').split(','))]
    .filter((type) => validTypes.includes(type)).slice(0, 2);
  const ranges = {};
  for (const { key, ceiling, percentage } of pokemonRangeFields) {
    const readBound = (bound) => {
      const raw = params.get(`${key}-${bound}`)?.trim() ?? '';
      const value = Number(raw);
      return raw && Number.isFinite(value) && value >= 0 && value <= ceiling
        && (percentage || Number.isInteger(value)) ? raw : '';
    };
    const min = readBound('min');
    const max = readBound('max');
    if ((min || max) && (min === '' || max === '' || Number(min) <= Number(max))) ranges[key] = { min, max };
  }
  return { types, ranges };
}

export function pokemonFilterParams({ types, ranges }) {
  return {
    types: types.join(','),
    ...Object.fromEntries(pokemonRangeFields.flatMap(({ key }) =>
      ['min', 'max'].map((bound) => [`${key}-${bound}`, ranges[key]?.[bound] ?? null]))),
  };
}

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
