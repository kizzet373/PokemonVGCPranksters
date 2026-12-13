import { championStatOrder } from '../../utils/championStats.js';

export const DESKTOP_TABLE_ROW_HEIGHT = 83;
export const MOBILE_CARD_HEIGHT = 196;
const DEFAULT_COLUMN_MAX_WIDTH = 240;
const DEFAULT_COLUMN_MIN_WIDTH = 72;
const ACTION_COLUMN_WIDTH = 48;
const CHARACTER_WIDTH = 8;
const CELL_INLINE_PADDING = 32;
const SORT_ICON_INLINE_WIDTH = 36;
const CHAMPION_STAT_WIDTH = 42;
const DEX_NUMBER_WIDTH = 56;
const TOURNAMENT_COLUMN_WIDTHS = { tournamentRank: 56, name: 176, date: 100, players: 76, winner: 550 };
export const TOURNAMENT_DESKTOP_MIN_WIDTH = Object.values(TOURNAMENT_COLUMN_WIDTHS).reduce((sum, width) => sum + width, ACTION_COLUMN_WIDTH);

const COLUMN_WIDTH_LIMITS = {
  averageSize: 156,
  count: 136,
  date: 118,
  name: 320,
  players: 112,
  pranksterElo: 156,
  topSets: 260,
  typing: 128,
  tournaments: 168,
  usagePercent: 150,
  winRate: 172,
};

const COLUMN_FIXED_WIDTHS = {
  'pokemon:pokemonRank': 56,
  'pokemon:name': 182,
  'pokemon:typing': 88,
  'pokemon:usagePercent': 116,
  'pokemon:winRate': 105,
  'pokemon:topSets': 196,
};

export const POKEMON_DESKTOP_MIN_WIDTH = Object.values(COLUMN_FIXED_WIDTHS).reduce((total, width) => total + width,
  ACTION_COLUMN_WIDTH + championStatOrder.length * CHAMPION_STAT_WIDTH);
const COLUMN_WIDTH_MINIMUMS = {
  'items:name': 250,
  'moves:name': 250,
};

export const tableCategoryConfig = {
  pokemon: {
    actionLabel: 'Open sets',
    defaultMinimum: 10,
    defaultSort: 'usagePercent',
    detailType: 'pokemon',
    mobileSorts: ['usagePercent', 'winRate'],
  },
  items: {
    actionLabel: 'Open usage details',
    defaultMinimum: 10,
    defaultSort: 'usagePercent',
    detailType: 'usage',
    mobileSorts: ['usagePercent', 'winRate'],
  },
  moves: {
    actionLabel: 'Open usage details',
    defaultMinimum: 10,
    defaultSort: 'usagePercent',
    detailType: 'usage',
    mobileSorts: ['usagePercent', 'winRate'],
  },
  players: {
    actionLabel: 'Open player profile',
    defaultMinimum: 2,
    defaultSort: 'pranksterElo',
    detailType: 'player',
    mobileSorts: ['pranksterElo', 'winRate', 'tournaments'],
  },
  tournaments: {
    actionLabel: 'Open tournament standings',
    defaultMinimum: 0,
    defaultSort: 'date',
    detailType: 'tournament',
    mobileSorts: ['players', 'date'],
  },
};

export const tableConfigFor = (category) => tableCategoryConfig[category] ?? tableCategoryConfig.pokemon;

function columnMaxWidth(columnId) {
  return COLUMN_WIDTH_LIMITS[columnId] ?? DEFAULT_COLUMN_MAX_WIDTH;
}

function columnMinWidth(category, columnId) {
  return COLUMN_WIDTH_MINIMUMS[`${category}:${columnId}`] ?? DEFAULT_COLUMN_MIN_WIDTH;
}

function clampWidth(width, category, columnId) {
  return Math.min(Math.max(width, columnMinWidth(category, columnId)), columnMaxWidth(columnId));
}

function textWidth(text, category, columnId) {
  return clampWidth(String(text ?? '').length * CHARACTER_WIDTH + CELL_INLINE_PADDING, category, columnId);
}

function headerWidth(text, category, columnId) {
  return clampWidth(String(text ?? '').length * CHARACTER_WIDTH + CELL_INLINE_PADDING + SORT_ICON_INLINE_WIDTH, category, columnId);
}

function recordText(record) {
  if (!record) {
    return '';
  }

  const wins = record.wins ?? 0;
  const losses = record.losses ?? 0;
  const draws = record.draws ?? 0;

  return `${wins}W - ${losses}L${draws ? ` - ${draws}D` : ''}`;
}

function topSetText(row) {
  const set = row.topAbilityItems?.[0] ?? row.topSets?.[0];

  if (!set) {
    return '';
  }

  return [set.ability, set.item, `${set.pokemonUsagePercent ?? set.usagePercent ?? ''}%`].filter(Boolean).join(' ');
}

function winnerText(row) {
  const winner = row.winner;

  if (!winner) {
    return '';
  }

  const team = (winner.team ?? []).map((pokemon) => `${pokemon.name} ${pokemon.item}`).join(' ');

  return `${winner.name} ${winner.country ?? ''} ${team}`;
}

function columnText(category, columnId, row) {
  if (columnId === 'name') {
    return row.name;
  }

  if (columnId === 'typing') {
    return (row.typing ?? []).join(' ');
  }

  if (columnId === 'usagePercent') {
    return `${row.usagePercent ?? ''}% ${row.count ?? ''}`;
  }

  if (columnId === 'winRate') {
    return `${row.record?.winRate ?? ''}%${category === 'pokemon' ? '' : ` ${recordText(row.record)}`}`;
  }

  if (columnId === 'topSets') {
    return topSetText(row);
  }

  if (columnId === 'winner') {
    return winnerText(row);
  }

  if (category === 'tournaments' && columnId === 'date') {
    return row.date;
  }

  return row[columnId];
}

export function desktopGridTemplate({ category, columns, rows, hasActionColumn }) {
  const columnTracks = columns.map((column) => {
    const columnId = column.id ?? column.accessorKey;
    if (category === 'tournaments' && TOURNAMENT_COLUMN_WIDTHS[columnId]) {
      const width = TOURNAMENT_COLUMN_WIDTHS[columnId];
      return columnId === 'winner' ? `minmax(${width}px, 1fr)` : width;
    }
    if (columnId.startsWith('champion-')) return CHAMPION_STAT_WIDTH;
    const fixedWidth = columnId === 'dexNumber' ? DEX_NUMBER_WIDTH : COLUMN_FIXED_WIDTHS[`${category}:${columnId}`];

    if (fixedWidth) {
      return category === 'pokemon' && (columnId === 'name' || columnId === 'topSets') ? `minmax(${fixedWidth}px, 1fr)` : fixedWidth;
    }

    const minimumHeaderWidth = headerWidth(column.header ?? columnId, category, columnId);
    const contentWidth = rows.reduce(
      (maxWidth, row) => Math.max(maxWidth, textWidth(columnText(category, columnId, row.original), category, columnId)),
      minimumHeaderWidth,
    );

    return contentWidth;
  });

  if (hasActionColumn) {
    columnTracks.push(ACTION_COLUMN_WIDTH);
  }

  return columnTracks
    .map((width, index) => {
      if (typeof width === 'string') return width;
      return category !== 'pokemon' && category !== 'tournaments' && index === columnTracks.length - 1 ? `minmax(${width}px, 1fr)` : `${width}px`;
    })
    .join(' ');
}
