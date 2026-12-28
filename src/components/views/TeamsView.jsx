import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, SlidersHorizontal, UsersRound, X } from 'lucide-react';
import { categoryConfig } from '../../config/categories';
import { loadTeamFilterPokemon, loadTeamFilterReport, loadUsageReport } from '../../data/reportDataClient';
import { filterTeamCompositions, readTeamPokemonFilter, teamCompositionLimit } from '../../data/teamCompositionFilters';
import { NameWithSprite } from '../common/NameWithSprite';
import { RankPill } from '../common/RankPill';
import { Metric } from '../common/Metric';
import { PokemonSetsModal } from '../modals/PokemonSetsModal';
import { formatNumber, formatPascalCase, formatPercent } from '../../utils/format';
import { readViewSort } from '../../data/viewParams';
import { useViewParams } from '../../hooks/useViewParams';
import { useMetaScope } from '../../hooks/MetaScopeContext';
import { TeamPokemonFilter } from './TeamPokemonFilter';

const teamSizes = [2, 3, 4, 5, 6];
const teamSortOptions = [
  {
    id: 'composition',
    label: 'Composition',
    defaultDesc: false,
    value: (combo) => (combo.pokemon ?? []).map((pokemon) => pokemon.name ?? '').join(' '),
  },
  { id: 'usagePercent', label: 'Usage', defaultDesc: true, value: (combo) => combo.usagePercent ?? 0 },
  { id: 'winRate', label: 'Winrate', defaultDesc: true, value: (combo) => combo.record?.winRate ?? 0 },
  { id: 'count', label: 'Records', defaultDesc: true, value: (combo) => combo.count ?? 0 },
];
const teamMobileSortOptions = teamSortOptions.filter((option) => ['usagePercent', 'winRate'].includes(option.id));

function formatTeamUsagePercent(value) {
  if (value === null || value === undefined) {
    return 'N/A';
  }

  return `${Number(value).toFixed(2)}%`;
}

function compareSortValues(leftValue, rightValue) {
  if (typeof leftValue === 'string' || typeof rightValue === 'string') {
    return String(leftValue ?? '').localeCompare(String(rightValue ?? ''), undefined, { sensitivity: 'base' });
  }

  return Number(leftValue ?? 0) - Number(rightValue ?? 0);
}

function TeamComposition({ pokemon, onOpenPokemon }) {
  return (
    <div className="teams-composition">
      {pokemon.map((entry) => {
        const name = formatPascalCase(entry.name);
        return <button className="teams-composition__pokemon" type="button" key={entry.id} title={name}
          aria-haspopup="dialog" aria-label={`Open Pokemon details for ${name}`} onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            onOpenPokemon(entry.id);
          }}>
          <NameWithSprite kind="pokemon" id={entry.id} name={entry.name}><strong>{name}</strong></NameWithSprite>
        </button>;
      })}
    </div>
  );
}

function TeamRow({ combo, rank, onOpenPokemon }) {
  return (
    <article className="teams-table__row">
      <div className="teams-table__rank">
        <RankPill>{rank}</RankPill>
      </div>
      <TeamComposition pokemon={combo.pokemon ?? []} onOpenPokemon={onOpenPokemon} />
      <strong>{formatTeamUsagePercent(combo.usagePercent)}</strong>
      <strong>{formatPercent(combo.record?.winRate)}</strong>
      <span>{formatNumber(combo.count)}</span>
    </article>
  );
}

export function TeamsView() {
  const { params, updateParams, openDetails, closeDetails } = useViewParams();
  const { activeScope, error: scopeError } = useMetaScope();
  const rawFilter = params.get('pokemon');
  const requiredPokemon = useMemo(() => readTeamPokemonFilter(rawFilter), [rawFilter]);
  const teamSize = Math.max(requiredPokemon.length, teamSizes.find((size) => String(size) === params.get('size')) ?? 6);
  const setTeamSize = (size) => updateParams({ size, scope: activeScope?.id });
  const [report, setReport] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterOptions, setFilterOptions] = useState(null);
  const [filterReport, setFilterReport] = useState(null);
  const [pokemonReport, setPokemonReport] = useState(null);
  const sort = readViewSort(params, teamSortOptions, { id: 'usagePercent', desc: true });
  const setSort = ({ id, desc }) => updateParams({ sort: id, dir: desc ? 'desc' : 'asc', scope: activeScope?.id });
  const tableBodyRef = useRef(null);
  const detail = params.get('detail');
  const hasPokemonDetails = Boolean(detail);
  const scopedPokemon = pokemonReport?.scope === activeScope ? pokemonReport : null;
  const hasScopedPokemon = Boolean(scopedPokemon?.entries);
  const selectedPokemon = detail && scopedPokemon?.entries?.find((entry) => entry.id === detail);
  const pokemonStatus = detail && !selectedPokemon && (scopeError || scopedPokemon?.error ? 'Could not load Pokemon details.'
    : hasScopedPokemon ? 'This Pokemon is not available in this scope.' : 'Loading Pokemon details...');
  const currentReport = report?.scope === activeScope ? report : null;
  const stats = currentReport?.stats;
  const sizeStats = stats?.teamSizes?.find((entry) => entry.size === teamSize);
  const currentFilterReport = filterReport?.scope === activeScope && filterReport?.size === teamSize ? filterReport : null;
  const filterData = currentFilterReport?.data;
  const isFiltered = requiredPokemon.length > 0;
  const currentFilterOptions = filterOptions?.scope === activeScope ? filterOptions : null;
  const availablePokemon = useMemo(() => currentFilterOptions?.pokemon?.filter(({ maxSize }) => maxSize >= teamSize),
    [currentFilterOptions, teamSize]);
  const filterResults = useMemo(() => isFiltered && filterData
    ? filterTeamCompositions(filterData, requiredPokemon, stats?.totals.recordsWithTeams) : null,
  [filterData, isFiltered, requiredPokemon, stats]);
  const combos = isFiltered ? filterResults?.combos : sizeStats?.combos;
  const compositionCount = isFiltered ? filterResults?.count : sizeStats?.compositionCount;
  const uniquePokemonCount = isFiltered ? filterResults?.uniquePokemonCount : sizeStats?.uniquePokemonCount;
  const isReady = stats && (!isFiltered || filterResults);
  const setPokemonFilter = (ids) => {
    updateParams({ pokemon: ids.join(','), scope: activeScope?.id, detail: null, tab: null }, { state: null });
  };
  const activeSortOption = teamSortOptions.find((option) => option.id === sort.id) ?? teamSortOptions[0];
  const sortedCombos = useMemo(
    () =>
      [...(combos ?? [])].sort((leftCombo, rightCombo) => {
        const direction = sort.desc ? -1 : 1;
        const primary = compareSortValues(activeSortOption.value(leftCombo), activeSortOption.value(rightCombo)) * direction;

        return primary || compareSortValues(leftCombo.rank, rightCombo.rank);
      }),
    [activeSortOption, combos, sort.desc],
  );
  const updateSort = (sortId) => {
    const nextSortOption = teamSortOptions.find((option) => option.id === sortId) ?? teamSortOptions[0];

    setSort({
      id: sortId,
      desc: sort.id === sortId ? !sort.desc : nextSortOption.defaultDesc,
    });
  };
  const mobileSortOptions = teamMobileSortOptions.includes(activeSortOption)
    ? teamMobileSortOptions : [...teamMobileSortOptions, activeSortOption];

  useEffect(() => {
    tableBodyRef.current?.scrollTo({ top: 0 });
  }, [activeScope, sort.id, sort.desc, teamSize, rawFilter]);

  useEffect(() => {
    if (!activeScope || !isFiltered) return;
    let ignored = false;
    loadTeamFilterReport(activeScope, teamSize).then((data) => {
      if (!ignored) setFilterReport({ scope: activeScope, size: teamSize, data });
    }).catch(() => { if (!ignored) setFilterReport({ scope: activeScope, size: teamSize, error: true }); });
    return () => { ignored = true; };
  }, [activeScope, isFiltered, teamSize]);

  useEffect(() => {
    if (!activeScope || !filterOpen) return;
    let ignored = false;
    loadTeamFilterPokemon(activeScope).then((pokemon) => {
      if (!ignored) setFilterOptions({ scope: activeScope, pokemon });
    }).catch(() => { if (!ignored) setFilterOptions({ scope: activeScope, error: true }); });
    return () => { ignored = true; };
  }, [activeScope, filterOpen]);

  useEffect(() => {
    let ignored = false;

    if (!activeScope) return;
    loadUsageReport(activeScope, 'teams').then((nextStats) => {
      if (!ignored) {
        setReport({ scope: activeScope, stats: nextStats });
      }
    }).catch(() => { if (!ignored) setReport({ scope: activeScope, error: true }); });

    return () => {
      ignored = true;
    };
  }, [activeScope]);

  useEffect(() => {
    if (!activeScope || !hasPokemonDetails || hasScopedPokemon) return;
    let ignored = false;
    loadUsageReport(activeScope, 'pokemon', { separateMegas: true }).then((result) => {
      if (!ignored) setPokemonReport({ scope: activeScope, entries: result.pokemon ?? [] });
    }).catch(() => { if (!ignored) setPokemonReport({ scope: activeScope, error: true }); });
    return () => { ignored = true; };
  }, [activeScope, hasPokemonDetails, hasScopedPokemon]);

  const openPokemon = (id) => openDetails(id, activeScope?.id);

  return (
    <section className="workspace teams-workspace">
      <header className="workspace-header teams__head">
        <div>
          <h1>
            <UsersRound size={34} aria-hidden="true" />
            {categoryConfig.teams.label}
          </h1>
        </div>
      </header>

      <dl className="metrics-strip" aria-label="Team composition totals">
        <Metric label="Tournaments" value={formatNumber(activeScope?.totals?.tournaments)} />
        <Metric label="Teams" value={formatNumber(activeScope?.totals?.recordsWithTeams)} />
        <Metric label="Team Compositions" value={compositionCount == null ? '...' : formatNumber(compositionCount)} />
        <Metric label="Unique Pokemon" value={uniquePokemonCount == null ? '...' : formatNumber(uniquePokemonCount)} />
      </dl>

      <div className="teams__controls">
        <label className="teams-size-select">
          <span>Pokemon #</span>
          <select value={teamSize} onChange={(event) => setTeamSize(Number(event.target.value))}>
            {teamSizes.map((size) => (
              <option value={size} key={size} disabled={size < requiredPokemon.length}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <div className="teams-sort-controls" aria-label="Teams sort controls">
          <label className="teams-size-select teams-sort-select">
            <span>Sort</span>
            <select aria-label="Sort" value={sort.id} onChange={(event) => setSort({ id: event.target.value, desc: sort.desc })}>
              {mobileSortOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button
            className="sort-direction-button"
            type="button"
            onClick={() => setSort({ ...sort, desc: !sort.desc })}
            aria-label={`Sort teams ${sort.desc ? 'ascending' : 'descending'}`}
          >
            {sort.desc ? <ArrowDown size={17} aria-hidden="true" /> : <ArrowUp size={17} aria-hidden="true" />}
            <span>{sort.desc ? 'Desc' : 'Asc'}</span>
          </button>
        </div>
        <div className="teams-filter">
          <button className="pokemon-filter-button" type="button" aria-haspopup="dialog" disabled={!activeScope}
            onClick={(event) => { event.currentTarget.focus(); setFilterOpen(true); }}>
            <SlidersHorizontal size={16} aria-hidden="true" />Filter Pokemon{isFiltered && <strong>{requiredPokemon.length}</strong>}
          </button>
          {isFiltered && <button className="icon-button teams-filter__clear" type="button" aria-label="Clear Pokemon filters"
            title="Clear Pokemon filters" onClick={() => setPokemonFilter([])}><X size={16} aria-hidden="true" /></button>}
          {filterResults && <small role="status">
            {filterResults.count > teamCompositionLimit ? `${teamCompositionLimit} of ` : ''}{formatNumber(filterResults.count)} {filterResults.count === 1 ? 'match' : 'matches'}
          </small>}
        </div>
      </div>

      <section className="teams-table" aria-label={`Most common ${teamSize} Pokemon team compositions`}>
        <header className="teams-table__header">
          <span>Rank</span>
          {teamSortOptions.map((option) => (
            <span key={option.id}>
              <button className="teams-table__sort-button" type="button"
                data-sort={sort.id === option.id ? (sort.desc ? 'descending' : 'ascending') : undefined}
                aria-label={sort.id === option.id ? `${option.label}, sorted ${sort.desc ? 'descending' : 'ascending'}` : undefined}
                onClick={() => updateSort(option.id)}>
                {option.label}
                {sort.id === option.id ? (
                  sort.desc ? (
                    <ArrowDown size={15} aria-hidden="true" />
                  ) : (
                    <ArrowUp size={15} aria-hidden="true" />
                  )
                ) : (
                  <ArrowUpDown size={15} aria-hidden="true" />
                )}
              </button>
            </span>
          ))}
        </header>
        {pokemonStatus && <p className="table-detail-unavailable teams-table__detail-status" role="status">{pokemonStatus}{(scopeError || scopedPokemon) &&
          <> <button type="button" onClick={closeDetails}>Dismiss</button></>}</p>}
        <div className="teams-table__body" ref={tableBodyRef}>
          {isReady ? sortedCombos.map((combo, index) => <TeamRow combo={combo} rank={index + 1} key={`${teamSize}-${combo.rank}`} onOpenPokemon={openPokemon} />) : (
            <p className="teams-table__message" role="status">{scopeError || currentReport?.error ? 'Could not load teams.'
              : isFiltered && currentFilterReport?.error ? 'Could not load filtered teams.' : 'Loading teams...'}</p>
          )}
          {isReady && !sortedCombos.length ? <p className="teams-table__message" role="status">{isFiltered ? 'No team compositions match all selected Pokemon.' : 'No team compositions found.'}</p> : null}
        </div>
      </section>
      {selectedPokemon && <PokemonSetsModal key={`${activeScope.id}:${detail}`} pokemon={selectedPokemon}
        pokemonEntries={scopedPokemon.entries} scope={activeScope} separateMegas onClose={closeDetails} />}
      {filterOpen && <TeamPokemonFilter pokemon={availablePokemon} selection={requiredPokemon} teamSize={teamSize}
        loading={!currentFilterOptions} error={currentFilterOptions?.error} onClose={() => setFilterOpen(false)}
        onApply={(ids) => { setPokemonFilter(ids); setFilterOpen(false); }} />}
    </section>
  );
}
