import React from 'react';
import { formatDate, formatNumber, formatWholeNumber } from '../../utils/format';
import { championStatLabels, championStatOrder } from '../../utils/championStats';
import { PokemonTableStat } from './PokemonTableStat';
import { RankPill } from '../common/RankPill';
import {
  EloCell,
  NameCell,
  PlayerCell,
  PokemonCell,
  PokemonTypeCell,
  typingForPokemon,
  TopSetsCell,
  TournamentCell,
  TournamentWinnerCell,
  UsageCell,
  WinRateCell,
} from './tableCells';

const numericCell = (formatter = formatNumber) => {
  function NumericCell({ getValue }) {
    return <strong>{formatter(getValue())}</strong>;
  }

  return NumericCell;
};

export function buildColumns(category, statRanges, pokedex = false) {
  if (category === 'tournaments') {
    return [
      { id: 'tournamentRank', header: 'Rank', enableSorting: false, enableGlobalFilter: false },
      {
        accessorKey: 'name',
        header: 'Tournament',
        cell: TournamentCell,
        filterFn: 'includesString',
      },
      {
        accessorKey: 'date',
        header: 'Date',
        cell: ({ getValue }) => <strong className="tournament-table-date">{formatDate(getValue())}</strong>,
      },
      {
        accessorKey: 'players',
        header: 'Size',
        cell: numericCell(),
      },
      {
        id: 'winner',
        accessorFn: (row) => row.winner?.name ?? '',
        header: 'Winner',
        cell: TournamentWinnerCell,
        enableSorting: false,
      },
    ];
  }

  if (category === 'pokemon') {
    return [
      pokedex ? {
        accessorKey: 'dexNumber', header: 'No.', sortDescFirst: false,
        cell: ({ getValue }) => <RankPill>#{getValue()}</RankPill>,
      } : {
        id: 'pokemonRank',
        header: 'Rank',
        enableSorting: false,
        enableGlobalFilter: false,
      },
      {
        accessorKey: 'name',
        header: 'Pokemon',
        cell: PokemonCell,
        filterFn: 'includesString',
      },
      {
        id: 'typing',
        accessorFn: (row) => typingForPokemon(row).join(' '),
        header: 'Type',
        cell: PokemonTypeCell,
        enableSorting: false,
      },
      {
        id: 'usagePercent',
        accessorFn: (row) => row.usagePercent ?? undefined,
        header: 'Usage',
        sortUndefined: 'last',
        cell: (context) => <UsageCell {...context} category={category} />,
      },
      {
        id: 'winRate',
        accessorFn: (row) => pokedex ? row.record?.winRate ?? undefined : row.record?.winRate ?? 0,
        header: 'Winrate',
        sortUndefined: 'last',
        cell: (context) => <WinRateCell {...context} showRecord={false} />,
      },
      ...championStatOrder.map((stat) => ({
        id: `champion-${stat}`,
        accessorFn: (row) => (pokedex ? row.baseStats : row.championsStats)?.[stat],
        header: championStatLabels[stat],
        sortUndefined: 'last',
        cell: ({ getValue }) => <PokemonTableStat value={getValue()} range={statRanges?.[stat]} />,
      })),
      {
        id: 'topSets',
        header: 'Top Set',
        enableSorting: false,
        cell: TopSetsCell,
      },
    ];
  }

  if (category === 'players') {
    return [
      {
        accessorKey: 'name',
        header: 'Player',
        cell: PlayerCell,
        filterFn: 'includesString',
      },
      {
        accessorKey: 'pranksterElo',
        header: 'Prankster ELO',
        cell: EloCell,
      },
      {
        id: 'winRate',
        accessorFn: (row) => row.record?.winRate ?? 0,
        header: 'Winrate',
        cell: WinRateCell,
      },
      {
        accessorKey: 'tournaments',
        header: 'Tournaments',
        cell: numericCell(),
      },
      {
        accessorKey: 'averageSize',
        header: 'Average size',
        cell: numericCell(formatWholeNumber),
      },
    ];
  }

  return [
    {
      accessorKey: 'name',
      header: category === 'moves' ? 'Attack' : 'Item',
      cell: (context) => <NameCell {...context} category={category} />,
      filterFn: 'includesString',
    },
    {
      accessorKey: 'usagePercent',
      header: 'Usage',
      cell: (context) => <UsageCell {...context} category={category} />,
    },
    {
      accessorKey: 'count',
      header: category === 'moves' ? 'Pokemon' : 'Records',
      cell: numericCell(),
    },
    {
      id: 'winRate',
      accessorFn: (row) => row.record?.winRate ?? 0,
      header: 'Winrate',
      cell: WinRateCell,
    },
  ];
}
