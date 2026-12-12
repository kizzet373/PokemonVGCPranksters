import React from 'react';
import { pokemonStatPercent } from './pokemonStatScale';

export function PokemonTableStat({ value, range }) {
  const percent = pokemonStatPercent(value, range);
  return <strong className="pokemon-table-stat" style={percent === undefined ? undefined : {
    '--pokemon-stat-color': `color-mix(in oklab, #ff8a8a, #adf5a0 ${percent}%)`,
  }}>{value ?? '-'}</strong>;
}
