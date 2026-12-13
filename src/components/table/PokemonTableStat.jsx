import React from 'react';
import { pokemonStatPercent } from './pokemonStatScale';

export function PokemonTableStat({ value, range }) {
  const percent = pokemonStatPercent(value, range);
  const yellow = '#ffe477';
  const color = percent === undefined ? undefined : percent === 50 ? yellow : percent < 50
    ? `color-mix(in oklab, #ff8a8a, ${yellow} ${percent * 2}%)`
    : `color-mix(in oklab, ${yellow}, #8afc67 ${(percent - 50) * 2}%)`;
  return <strong className="pokemon-table-stat" style={percent === undefined ? undefined : {
    '--pokemon-stat-color': color,
  }}>{value ?? '-'}</strong>;
}
