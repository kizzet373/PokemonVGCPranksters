import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Search } from 'lucide-react';
import { flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { categoryConfig } from '../../config/categories';
import { isFullScope } from '../../data/metaScopes';
import typeMatchups from '../../data/type-matchups.json';
import { getMoveType } from '../../utils/assets';
import { formatNumber, formatPascalCase, formatTournamentFormat } from '../../utils/format';
import { PlayerProfileModal, PokemonSetsModal, TournamentStandingsModal, UsageDetailModal } from '../modals';
import { buildColumns } from './columns';
import { MobileCardFields } from './MobileCards';
import { getPokemonStatRanges } from './pokemonStatScale';
import { desktopGridTemplate, DESKTOP_TABLE_ROW_HEIGHT, MOBILE_CARD_HEIGHT, POKEMON_DESKTOP_MIN_WIDTH, tableConfigFor } from './tableConfig';

function ExpandPill({ label }) {
  return (
    <span className="expand-pill" aria-label={label} role="img">
      <ChevronDown size={15} aria-hidden="true" />
    </span>
  );
}

export function DataTable({ category, data, scope, search, setSearch, toolbarControls = null, getSearchFilter, searchLabel }) {
  const tableConfig = tableConfigFor(category);
  const statRanges = useMemo(
    () => category === 'pokemon' ? getPokemonStatRanges(data, tableConfig.defaultMinimum) : undefined,
    [category, data, tableConfig.defaultMinimum],
  );
  const columns = useMemo(() => buildColumns(category, statRanges), [category, statRanges]);
  const isTournamentTable = category === 'tournaments';
  const hasMoveTypeFilter = category === 'moves';
  const tableScrollRef = useRef(null);
  const mobileScrollRef = useRef(null);
  const [sorting, setSorting] = useState([{ id: tableConfig.defaultSort, desc: true }]);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [formatFilter, setFormatFilter] = useState('all');
  const [moveTypeFilter, setMoveTypeFilter] = useState('all');
  const typeOptions = typeMatchups.types;
  const formatOptions = useMemo(() => {
    if (!isTournamentTable) {
      return [];
    }

    return [...new Set(data.map((row) => row.format).filter(Boolean))].sort((a, b) =>
      formatTournamentFormat(a).localeCompare(formatTournamentFormat(b)),
    );
  }, [data, isTournamentTable]);
  const searchFilter = useMemo(() => getSearchFilter?.(search), [getSearchFilter, search]);
  const filteredData = useMemo(
    () =>
      data.filter((row) => {
        const meetsMinimum = (row.count ?? row.tournaments ?? row.players ?? 0) >= tableConfig.defaultMinimum;
        const matchesFormat = !isTournamentTable || formatFilter === 'all' || row.format === formatFilter;
        const matchesMoveType = !hasMoveTypeFilter || moveTypeFilter === 'all' || getMoveType(row.name) === moveTypeFilter;

        return meetsMinimum && matchesFormat && matchesMoveType && (!searchFilter || searchFilter(row));
      }),
    [
      data,
      formatFilter,
      hasMoveTypeFilter,
      isTournamentTable,
      moveTypeFilter,
      searchFilter,
      tableConfig.defaultMinimum,
    ],
  );

  useEffect(() => {
    setSorting([{ id: tableConfig.defaultSort, desc: true }]);
    setFormatFilter('all');
    setMoveTypeFilter('all');
    setSelectedEntry(null);
  }, [category, data, tableConfig.defaultSort]);

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      globalFilter: getSearchFilter ? '' : search,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: 'includesString',
  });

  const rows = table.getRowModel().rows;
  const desktopSortOptions = table
    .getAllLeafColumns()
    .filter((column) => column.getCanSort())
    .map((column) => ({
      id: column.id,
      label: typeof column.columnDef.header === 'string' ? column.columnDef.header : column.id,
    }));
  const activeSort = sorting[0] ?? { id: tableConfig.defaultSort, desc: true };
  const sortOptions = tableConfig.mobileSorts
    ? tableConfig.mobileSorts.map((sortId) => desktopSortOptions.find((option) => option.id === sortId)).filter(Boolean)
    : desktopSortOptions;
  const mobileActiveSort = sortOptions.some((option) => option.id === activeSort.id) ? activeSort : {
    id: sortOptions[0]?.id ?? activeSort.id,
    desc: true,
  };
  const usesFixedPokemonRows = category === 'pokemon';
  const rowDataKey = useMemo(
    () =>
      rows
        .map((row) => {
          const original = row.original ?? {};

          return `${original.id ?? original.name ?? row.id}:${original.count ?? original.players ?? original.tournaments ?? ''}`;
        })
        .join('|'),
    [rows],
  );
  const rowCountLabel = {
    pokemon: 'pokemon',
    items: 'items',
    moves: 'attacks',
    players: 'players',
    tournaments: 'tournaments',
  }[category] ?? 'results';
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => tableScrollRef.current,
    estimateSize: () => DESKTOP_TABLE_ROW_HEIGHT,
    ...(usesFixedPokemonRows ? {} : { measureElement: (element) => element.offsetHeight }),
    overscan: 8,
  });
  const virtualRows = virtualizer.getVirtualItems();
  const mobileVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => mobileScrollRef.current,
    estimateSize: () => MOBILE_CARD_HEIGHT,
    ...(usesFixedPokemonRows ? {} : { measureElement: (element) => element.offsetHeight }),
    overscan: 5,
  });
  const mobileVirtualRows = mobileVirtualizer.getVirtualItems();
  const desktopTableHeight = usesFixedPokemonRows ? rows.length * DESKTOP_TABLE_ROW_HEIGHT : virtualizer.getTotalSize();
  const mobileListHeight = usesFixedPokemonRows ? rows.length * MOBILE_CARD_HEIGHT : mobileVirtualizer.getTotalSize();
  const gridTemplate = useMemo(
    () => desktopGridTemplate({ category, columns, rows, hasActionColumn: Boolean(tableConfig.detailType) }),
    [category, columns, rows, tableConfig.detailType],
  );

  useLayoutEffect(() => {
    if (usesFixedPokemonRows) {
      return;
    }

    virtualizer.measure();
    mobileVirtualizer.measure();
  }, [gridTemplate, mobileVirtualizer, rowDataKey, usesFixedPokemonRows, virtualizer]);

  useEffect(() => {
    tableScrollRef.current?.scrollTo({ top: 0 });
    mobileScrollRef.current?.scrollTo({ top: 0 });
  }, [category, formatFilter, moveTypeFilter, rowDataKey, search, sorting]);

  const openDetails = (row) => setSelectedEntry(row.original);
  const closeDetails = () => setSelectedEntry(null);

  return (
    <section className={`table-panel table-panel--${category}`}>
      <div className="table-toolbar">
        <div className="table-search-summary">
          <label className="search-box">
            <Search size={18} aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={searchLabel}
              placeholder={searchLabel ?? `Search ${categoryConfig[category].label.toLowerCase()}`}
              type="search"
            />
          </label>
          <span className="row-count">{formatNumber(rows.length)} {rowCountLabel}</span>
        </div>
        {isTournamentTable && isFullScope(scope) ? (
          <label className="table-filter">
            <span>Format</span>
            <select aria-label="Format" value={formatFilter} onChange={(event) => setFormatFilter(event.target.value)}>
              <option value="all">All formats</option>
              {formatOptions.map((format) => (
                <option key={format} value={format}>
                  {formatTournamentFormat(format)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {hasMoveTypeFilter ? (
          <label className="table-filter table-filter--move-type">
            <span>Type</span>
            <select value={moveTypeFilter} onChange={(event) => setMoveTypeFilter(event.target.value)}>
              <option value="all">All types</option>
              {typeOptions.map((type) => (
                <option key={type} value={type}>
                  {formatPascalCase(type)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {toolbarControls}
        <div className="mobile-sort-controls" aria-label={`${categoryConfig[category].label} sort controls`}>
          <label className="table-filter table-filter--sort">
            <span>Sort</span>
            <select
              value={mobileActiveSort.id}
              onChange={(event) => setSorting([{ id: event.target.value, desc: mobileActiveSort.desc }])}
            >
              {sortOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button
            className="sort-direction-button"
            type="button"
            onClick={() => setSorting([{ id: mobileActiveSort.id, desc: !mobileActiveSort.desc }])}
            aria-label={`Sort ${mobileActiveSort.desc ? 'ascending' : 'descending'}`}
          >
            {mobileActiveSort.desc ? <ArrowDown size={17} aria-hidden="true" /> : <ArrowUp size={17} aria-hidden="true" />}
            <span>{mobileActiveSort.desc ? 'Desc' : 'Asc'}</span>
          </button>
        </div>
      </div>

      <div className="desktop-table" ref={tableScrollRef}>
        <div className="data-grid" role="table" style={{ '--table-grid-template': gridTemplate,
          '--table-min-width': usesFixedPokemonRows ? `${POKEMON_DESKTOP_MIN_WIDTH}px` : undefined }}>
          <div className="data-grid__head" role="rowgroup">
            {table.getHeaderGroups().map((headerGroup) => (
              <div className="data-grid__row data-grid__header-row" key={headerGroup.id} role="row">
                {headerGroup.headers.map((header) => (
                  <div className={`data-grid__header${header.id.startsWith('champion-') ? ' pokemon-stat-heading' : header.id === 'pokemonRank' ? ' pokemon-rank-heading' : ''}`}
                    key={header.id} role="columnheader" title={header.id.startsWith('champion-') ? 'Champions base stat' : undefined}
                    aria-sort={header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : undefined}>
                    <button
                      className="column-button"
                      disabled={!header.column.getCanSort()}
                      onClick={header.column.getToggleSortingHandler()}
                      type="button"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getIsSorted() === 'asc' ? (
                        <ArrowDown className="sort-icon sort-icon--asc" size={15} aria-hidden="true" />
                      ) : header.column.getIsSorted() === 'desc' ? (
                        <ArrowDown size={15} aria-hidden="true" />
                      ) : header.column.getCanSort() ? (
                        <ArrowUpDown size={15} aria-hidden="true" />
                      ) : null}
                    </button>
                  </div>
                ))}
                {tableConfig.detailType ? <div className="data-grid__header expand-heading" aria-label="Details" role="columnheader" /> : null}
              </div>
            ))}
          </div>
          <div className="data-grid__body" role="rowgroup" style={{ height: `${desktopTableHeight}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index];
              const rowKey = row?.original?.id ?? row?.original?.name ?? row.id;
              const rowY = usesFixedPokemonRows ? virtualRow.index * DESKTOP_TABLE_ROW_HEIGHT : virtualRow.start;

              return (
                <div
                  className="data-grid__item"
                  data-index={virtualRow.index}
                  key={`${rowKey}-${virtualRow.index}`}
                  ref={usesFixedPokemonRows ? null : virtualizer.measureElement}
                  style={{
                    height: usesFixedPokemonRows ? `${DESKTOP_TABLE_ROW_HEIGHT}px` : undefined,
                    transform: `translateY(${rowY}px)`,
                  }}
                >
                  <div className="data-grid__row data-row" role="row" onClick={() => openDetails(row)}>
                    {row.getVisibleCells().map((cell) => (
                      <div className={`data-grid__cell${cell.column.id.startsWith('champion-') ? ' pokemon-stat-cell' : cell.column.id === 'pokemonRank' ? ' pokemon-rank-cell' : ''}`} key={cell.id} role="cell">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </div>
                    ))}
                    {tableConfig.detailType ? (
                      <div className="data-grid__cell expand-cell" aria-label={tableConfig.actionLabel} role="cell">
                        <ExpandPill label={tableConfig.actionLabel} />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mobile-list" ref={mobileScrollRef}>
        <div className="mobile-list__spacer" style={{ height: `${mobileListHeight}px` }}>
          {mobileVirtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index];
            const rowKey = row?.original?.id ?? row?.original?.name ?? row.id;
            const rowY = usesFixedPokemonRows ? virtualRow.index * MOBILE_CARD_HEIGHT : virtualRow.start;

            return (
              <article
                className="mobile-card"
                data-index={virtualRow.index}
                key={`${rowKey}-${virtualRow.index}`}
                ref={usesFixedPokemonRows ? null : mobileVirtualizer.measureElement}
                onClick={() => openDetails(row)}
                style={{
                  height: usesFixedPokemonRows ? `${MOBILE_CARD_HEIGHT}px` : undefined,
                  transform: `translateY(${rowY}px)`,
                }}
              >
                {tableConfig.detailType ? <ExpandPill label={tableConfig.actionLabel} /> : null}
                <MobileCardFields category={category} row={row} statRanges={statRanges} />
              </article>
            );
          })}
        </div>
      </div>

      {rows.length === 0 ? <p className="empty-state">{categoryConfig[category].empty}</p> : null}
      {tableConfig.detailType === 'player' ? <PlayerProfileModal player={selectedEntry} scope={scope} onClose={closeDetails} /> : null}
      {tableConfig.detailType === 'pokemon' ? (
        selectedEntry ? <PokemonSetsModal key={selectedEntry.id ?? selectedEntry.name} pokemon={selectedEntry} pokemonEntries={data} scope={scope} onClose={closeDetails} /> : null
      ) : null}
      {tableConfig.detailType === 'usage' ? (
        <UsageDetailModal category={category} entry={selectedEntry} scope={scope} onClose={closeDetails} />
      ) : null}
      {tableConfig.detailType === 'tournament' ? <TournamentStandingsModal tournament={selectedEntry} onClose={closeDetails} /> : null}
    </section>
  );
}
