import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ListOrdered, Search } from 'lucide-react';
import { flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { categoryConfig } from '../../config/categories';
import { isAllFormatsScope } from '../../data/metaScopes';
import { readViewSort, rowDetailId } from '../../data/viewParams';
import { completePokemonSearch } from '../../data/pokemonSearch';
import { useViewParams } from '../../hooks/useViewParams';
import typeMatchups from '../../data/type-matchups.json';
import { getMoveType } from '../../utils/assets';
import { formatNumber, formatPascalCase, formatTournamentFormat } from '../../utils/format';
import { RankPill } from '../common/RankPill';
import { PlayerProfileModal, PokemonSetsModal, TournamentStandingsModal, UsageDetailModal } from '../modals';
import { buildColumns } from './columns';
import { MobileCardFields } from './MobileCards';
import { PokemonSearchField } from './PokemonSearchField';
import { getPokemonStatRanges } from './pokemonStatScale';
import { desktopGridTemplate, DESKTOP_TABLE_ROW_HEIGHT, MOBILE_CARD_HEIGHT, POKEMON_DESKTOP_MIN_WIDTH, tableConfigFor } from './tableConfig';

const isRankColumn = (id) => id === 'pokemonRank' || id === 'tournamentRank';

function DetailsButton({ icon: Icon = ChevronDown, label, name, onOpen }) {
  return <button aria-haspopup="dialog" aria-label={`${label} for ${formatPascalCase(name)}`} title={label}
    className="expand-pill" type="button" onClick={(event) => {
      event.stopPropagation();
      event.currentTarget.focus({ preventScroll: true });
      onOpen();
    }}><Icon size={15} aria-hidden="true" /></button>;
}

export function DataTable({ category, data, scope, search, setSearch, toolbarControls = null, getSearchFilter, getSearchEntries, searchLabel, pokedex = false, separateMegas = false, reportReady = true }) {
  const { params, updateParams, openDetails: openRouteDetails, closeDetails } = useViewParams();
  const tableConfig = tableConfigFor(category);
  const isPokemonTable = category === 'pokemon';
  const actionLabel = pokedex ? 'Open Pokemon details' : tableConfig.actionLabel;
  const defaultSort = pokedex ? 'dexNumber' : tableConfig.defaultSort;
  const statRanges = useMemo(
    () => category === 'pokemon' && !pokedex ? getPokemonStatRanges(data, tableConfig.defaultMinimum) : undefined,
    [category, data, pokedex, tableConfig.defaultMinimum],
  );
  const columns = useMemo(() => buildColumns(category, statRanges, pokedex), [category, statRanges, pokedex]);
  const isTournamentTable = category === 'tournaments';
  const hasMoveTypeFilter = category === 'moves';
  const [openWinnerTeam, setOpenWinnerTeam] = useState(null);
  const winnerTeamProps = (entry) => {
    const key = `${scope?.id}:${rowDetailId(entry)}`;
    return { expanded: openWinnerTeam === key, onToggle: () => setOpenWinnerTeam((current) => current === key ? null : key) };
  };
  const tableScrollRef = useRef(null);
  const mobileScrollRef = useRef(null);
  const detail = params.get('detail');
  const pickedPokemon = isPokemonTable ? params.get('pick') : null;
  const selectedEntry = useMemo(() => {
    if (!detail || !scope || !reportReady) return null;
    return data.find((row) => rowDetailId(row) === detail) ?? null;
  }, [data, detail, scope, reportReady]);
  const typeOptions = typeMatchups.types;
  const type = params.get('type');
  const moveTypeFilter = typeOptions.includes(type) ? type : 'all';
  const formatOptions = useMemo(() => {
    if (!isTournamentTable) {
      return [];
    }

    return [...new Set(data.map((row) => row.format).filter(Boolean))].sort((a, b) =>
      formatTournamentFormat(a).localeCompare(formatTournamentFormat(b)),
    );
  }, [data, isTournamentTable]);
  const format = params.get('format');
  const formatFilter = isAllFormatsScope(scope) && formatOptions.includes(format) ? format : 'all';
  const searchKind = params.get('searchKind');
  const searchFilter = useMemo(() => getSearchFilter?.(search, searchKind), [getSearchFilter, search, searchKind]);
  const matches = useMemo(
    () =>
      data.filter((row) => {
        const meetsMinimum = pokedex || (row.count ?? row.tournaments ?? row.players ?? 0) >= tableConfig.defaultMinimum;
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
      pokedex,
      searchFilter,
      tableConfig.defaultMinimum,
    ],
  );
  const filteredData = useMemo(() => pickedPokemon && matches.some((row) => rowDetailId(row) === pickedPokemon)
    ? matches.filter((row) => rowDetailId(row) === pickedPokemon) : matches, [matches, pickedPokemon]);
  const sortKey = params.get('sort');
  const sortDirection = params.get('dir');
  const sorting = useMemo(() => [readViewSort(new URLSearchParams({ sort: sortKey, dir: sortDirection }),
    columns.filter((column) => column.enableSorting !== false).map((column) => ({ id: column.id ?? column.accessorKey })),
    { id: defaultSort, desc: !pokedex })], [columns, defaultSort, pokedex, sortKey, sortDirection]);
  function updateTableParams(changes, options) {
    updateParams({ scope: scope?.id ?? params.get('scope'), ...changes }, options);
  }

  function setSorting(update) {
    const [next] = typeof update === 'function' ? update(sorting) : update;
    if (next) updateTableParams({ sort: next.id, dir: next.desc ? 'desc' : 'asc' });
  }

  const table = useReactTable({
    data: filteredData,
    columns,
    meta: { winnerTeamProps },
    state: {
      sorting,
      globalFilter: getSearchFilter ? '' : search,
    },
    onSortingChange: setSorting,
    enableSortingRemoval: false,
    enableMultiSort: false,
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
  const activeSort = sorting[0] ?? { id: defaultSort, desc: !pokedex };
  const mobileSorts = pokedex ? ['dexNumber', 'name', ...tableConfig.mobileSorts] : tableConfig.mobileSorts;
  const configuredSortOptions = mobileSorts
    ? mobileSorts.map((sortId) => desktopSortOptions.find((option) => option.id === sortId)).filter(Boolean)
    : desktopSortOptions;
  const extraSort = !configuredSortOptions.some((option) => option.id === activeSort.id)
    ? desktopSortOptions.find((option) => option.id === activeSort.id) : undefined;
  const sortOptions = extraSort ? [...configuredSortOptions, extraSort] : configuredSortOptions;
  const usesFixedPokemonRows = isPokemonTable;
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

  const openDetails = (row) => openRouteDetails(rowDetailId(row.original), scope?.id);
  const openRowDetails = (event, row) => {
    if (event.target.closest('button, a')) return;
    event.currentTarget.querySelector('.expand-pill')?.focus({ preventScroll: true });
    openDetails(row);
  };
  const pokemonModalEntries = useMemo(() => pokedex ? data.flatMap((entry) => entry.meta ? [entry.meta] : []) : data, [data, pokedex]);

  return (
    <section className={`table-panel table-panel--${category}${pokedex ? ' table-panel--pokedex' : ''}`}>
      <div className={`table-toolbar${hasMoveTypeFilter || (isTournamentTable && isAllFormatsScope(scope)) ? ' table-toolbar--with-filter' : ''}`}>
        <div className="table-search-summary">
          {category === 'pokemon' ? <PokemonSearchField label={searchLabel} search={search} matches={matches} getEntries={getSearchEntries}
            onChange={setSearch}
            onPick={({ kind, name, row }) => updateTableParams({
              q: completePokemonSearch(search, name), pick: row ? rowDetailId(row) : null, searchKind: row ? null : kind,
            }, { replace: true })} /> : <label className="search-box">
            <Search size={18} aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={searchLabel}
              placeholder={searchLabel ?? `Search ${categoryConfig[category].label.toLowerCase()}`}
              type="search"
            />
          </label>}
          <span className="row-count">{formatNumber(rows.length)} {rowCountLabel}</span>
        </div>
        {isTournamentTable && isAllFormatsScope(scope) ? (
          <label className="table-filter">
            <span>Format</span>
            <select aria-label="Format" value={formatFilter} onChange={(event) => updateTableParams({ format: event.target.value === 'all' ? null : event.target.value })}>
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
            <select aria-label="Type" value={moveTypeFilter} onChange={(event) => updateTableParams({ type: event.target.value === 'all' ? null : event.target.value })}>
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
              aria-label="Sort"
              value={activeSort.id}
              onChange={(event) => setSorting([{ id: event.target.value, desc: activeSort.desc }])}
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
            onClick={() => setSorting([{ id: activeSort.id, desc: !activeSort.desc }])}
            aria-label={`Sort ${activeSort.desc ? 'ascending' : 'descending'}`}
          >
            {activeSort.desc ? <ArrowDown size={17} aria-hidden="true" /> : <ArrowUp size={17} aria-hidden="true" />}
            <span>{activeSort.desc ? 'Desc' : 'Asc'}</span>
          </button>
        </div>
      </div>

      {detail && scope && reportReady && !selectedEntry ? <p className="table-detail-unavailable" role="status">
        That entry is not available in this scope. <button type="button" onClick={closeDetails}>Dismiss</button>
      </p> : null}
      <div className="desktop-table" ref={tableScrollRef}>
        <div className="data-grid" role="table" style={{ '--table-grid-template': gridTemplate,
          '--table-min-width': usesFixedPokemonRows ? `${POKEMON_DESKTOP_MIN_WIDTH}px` : undefined }}>
          <div className="data-grid__head" role="rowgroup">
            {table.getHeaderGroups().map((headerGroup) => (
              <div className="data-grid__row data-grid__header-row" key={headerGroup.id} role="row">
                {headerGroup.headers.map((header) => (
                  <div className={`data-grid__header${header.id.startsWith('champion-') ? ' pokemon-stat-heading' : isRankColumn(header.id) || header.id === 'dexNumber' ? ' pokemon-rank-heading' : ''}`}
                    key={header.id} role="columnheader" title={header.id.startsWith('champion-') ? (pokedex ? 'Base stat' : 'Champions base stat') : undefined}
                    aria-sort={header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : undefined}>
                    {isRankColumn(header.id) ? <span className="column-button">Rank</span> : <button
                      className="column-button"
                      disabled={!header.column.getCanSort()}
                      onClick={header.column.getToggleSortingHandler()}
                      type="button"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getIsSorted() === 'asc' ? (
                        <ArrowUp size={15} aria-hidden="true" />
                      ) : header.column.getIsSorted() === 'desc' ? (
                        <ArrowDown size={15} aria-hidden="true" />
                      ) : header.column.getCanSort() ? (
                        <ArrowUpDown size={15} aria-hidden="true" />
                      ) : null}
                    </button>}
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
                  <div className="data-grid__row data-row" role="row" onClick={(event) => openRowDetails(event, row)}>
                    {row.getVisibleCells().map((cell) => (
                      <div className={`data-grid__cell${cell.column.id.startsWith('champion-') ? ' pokemon-stat-cell' : isRankColumn(cell.column.id) || cell.column.id === 'dexNumber' ? ' pokemon-rank-cell' : ''}`} key={cell.id} role="cell">
                        {isRankColumn(cell.column.id) ? <RankPill>{virtualRow.index + 1}</RankPill>
                          : flexRender(cell.column.columnDef.cell, { ...cell.getContext(), rank: virtualRow.index + 1 })}
                      </div>
                    ))}
                    {tableConfig.detailType ? (
                      <div className="data-grid__cell expand-cell" aria-label={actionLabel} role="cell">
                        <DetailsButton icon={isTournamentTable ? ListOrdered : undefined} label={actionLabel} name={row.original.name} onOpen={() => openDetails(row)} />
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
                onClick={(event) => openRowDetails(event, row)}
                style={{
                  height: usesFixedPokemonRows ? `${MOBILE_CARD_HEIGHT}px` : undefined,
                  transform: `translateY(${rowY}px)`,
                }}
              >
                {tableConfig.detailType ? <DetailsButton icon={isTournamentTable ? ListOrdered : undefined} label={actionLabel} name={row.original.name} onOpen={() => openDetails(row)} /> : null}
                <MobileCardFields category={category} row={row} statRanges={statRanges} pokedex={pokedex} rank={virtualRow.index + 1}
                  winnerTeamProps={isTournamentTable ? winnerTeamProps(row.original) : undefined} />
              </article>
            );
          })}
        </div>
      </div>

      {rows.length === 0 ? <p className="empty-state">{categoryConfig[category].empty}</p> : null}
      {tableConfig.detailType === 'player' ? <PlayerProfileModal player={selectedEntry} scope={scope} onClose={closeDetails} /> : null}
      {tableConfig.detailType === 'pokemon' ? (
        selectedEntry ? <PokemonSetsModal key={selectedEntry.id ?? selectedEntry.name} pokemon={selectedEntry} pokemonEntries={pokemonModalEntries} scope={scope} pokedex={pokedex} separateMegas={separateMegas} onClose={closeDetails} /> : null
      ) : null}
      {tableConfig.detailType === 'usage' ? (
        <UsageDetailModal category={category} entry={selectedEntry} scope={scope} onClose={closeDetails} />
      ) : null}
      {tableConfig.detailType === 'tournament' && selectedEntry ? <TournamentStandingsModal tournament={selectedEntry} onClose={closeDetails} /> : null}
    </section>
  );
}
