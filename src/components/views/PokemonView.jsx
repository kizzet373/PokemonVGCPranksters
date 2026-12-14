import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { DataTable } from '../table';
import { CategoryDataView } from '../common/CategoryDataView';
import { formKey, indexPokemonStats, matchesPokemonSearch, pokemonSearchEntries, searchTerms } from '../../data/pokemonSearch';
import { countPokemonFilters, emptyPokemonFilters, matchesPokemonFilters, pokemonFilterParams, readPokemonFilters } from '../../data/pokemonFilters';
import typeMatchups from '../../data/type-matchups.json';
import { useViewParams } from '../../hooks/useViewParams';
import { withPokedexMeta } from '../../data/pokedexMeta';
import { loadRawDocument } from '../../data/reportDataClient';
import { getAdjustedChampionStats } from '../../utils/championStats';
import { PokemonFiltersModal } from '../modals/PokemonFiltersModal';
import { typingForPokemon } from '../table/tableCells';
import { viewConfigs } from './viewConfigs';
import { publicDataUrl } from '../../data/publicDataUrl';

export function PokemonView() {
  const { params, updateParams } = useViewParams();
  const mode = params.get('mode') === 'pokedex' ? 'pokedex' : 'meta';
  const [dexRows, setDexRows] = useState();
  const separateMegas = params.get('split') === '1';
  const [learnsets, setLearnsets] = useState(null);
  const [pokemonStats, setPokemonStats] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const filters = useMemo(() => readPokemonFilters(params, typeMatchups.types), [params]);
  const filterCount = countPokemonFilters(filters);
  const pokedex = mode === 'pokedex';
  const splitReport = pokedex || separateMegas;
  function setMode(next) {
    if (next === mode) return;
    updateParams({ mode: next === 'meta' ? null : next, detail: null, tab: null, pick: null, sort: null, dir: null,
      ...pokemonFilterParams(emptyPokemonFilters) });
  }
  const loadPokemonStats = useCallback(
    (scope) => viewConfigs.pokemon.loadStats(scope, { separateMegas: splitReport }),
    [splitReport],
  );
  const statsByName = useMemo(() => indexPokemonStats(pokemonStats?.pokemon), [pokemonStats]);
  const getRows = useCallback((report) => {
    const rows = viewConfigs.pokemon.getRows(report);
    if (pokedex) return withPokedexMeta(dexRows ?? [], rows, statsByName);
    return rows.map((row) => {
      const baseStats = row.baseStats ?? statsByName.get(formKey(row.name))?.baseStats;
      return baseStats ? { ...row, championsStats: getAdjustedChampionStats(baseStats) } : row;
    });
  }, [dexRows, pokedex, statsByName]);
  const getSearchEntries = useCallback((row) => pokemonSearchEntries(row, statsByName, learnsets), [statsByName, learnsets]);
  const getSearchFilter = useCallback((query, kind) => {
    const terms = query.trim().length >= 2 ? searchTerms(query) : [];
    return terms.length || filterCount ? (row) => (!filterCount || matchesPokemonFilters(row, filters, typingForPokemon(row)))
      && (!terms.length || matchesPokemonSearch(row, { terms, statsByName, learnsets, kind })) : null;
  }, [statsByName, learnsets, filterCount, filters]);

  useEffect(() => {
    if (!pokedex || dexRows !== undefined) return;
    let ignored = false;
    fetch(publicDataUrl('pokedex.json')).then((response) => {
      if (!response.ok) throw new Error('Pokedex unavailable');
      return response.json();
    }).then(({ pokemon }) => {
      if (!ignored) setDexRows(pokemon);
    }).catch(() => { if (!ignored) setDexRows(null); });
    return () => { ignored = true; };
  }, [pokedex, dexRows]);

  useEffect(() => {
    let ignored = false;
    loadRawDocument('champions_learnsets')
      .then((data) => {
        if (!ignored) setLearnsets(data);
      })
      .catch(() => {});
    loadRawDocument('pokemon_stats')
      .then((data) => {
        if (!ignored) setPokemonStats(data);
      })
      .catch(() => {});
    return () => { ignored = true; };
  }, []);

  return (
    <><CategoryDataView
      {...viewConfigs.pokemon}
      loadStats={loadPokemonStats}
      getRows={getRows}
      hideMetrics={pokedex}
      headerControls={<div className="pokemon-view-switch" role="group" aria-label="Pokemon view">
        <button type="button" aria-pressed={!pokedex} onClick={() => setMode('meta')}>Meta</button>
        <button type="button" aria-pressed={pokedex} onClick={() => setMode('pokedex')}>Pok&eacute;dex</button>
      </div>}
      renderTable={({ rows, scope, search, setSearch, reportReady }) => pokedex && !dexRows
        ? <section className="table-panel table-panel--loading" role="status">{dexRows === null ? 'Could not load the Pok\u00e9dex.' : 'Loading Pok\u00e9dex...'}</section> : (
        <DataTable
          key={mode}
          category="pokemon"
          pokedex={pokedex}
          reportReady={reportReady}
          separateMegas={splitReport}
          data={rows}
          scope={scope}
          search={search}
          setSearch={setSearch}
          getSearchFilter={getSearchFilter}
          getSearchEntries={getSearchEntries}
          searchLabel="Search Pokemon, moves, and abilities"
          toolbarControls={(
            <div className="pokemon-table-controls">
              {!pokedex && <label className="table-toggle">
                <input checked={separateMegas} onChange={(event) => updateParams({ split: event.target.checked ? '1' : null,
                  scope: scope?.id, detail: null, tab: null, pick: null })} type="checkbox" />
                <span>Split Megas</span>
              </label>}
              <button className="pokemon-filter-button" type="button" aria-haspopup="dialog" onClick={() => setShowFilters(true)}>
                <SlidersHorizontal size={16} aria-hidden="true" />Filters{filterCount > 0 && <strong>{filterCount}</strong>}
              </button>
            </div>
          )}
        />
      )}
    />
    {showFilters && <PokemonFiltersModal pokedex={pokedex} filters={filters} onClose={() => setShowFilters(false)} onApply={(next) => {
      updateParams(pokemonFilterParams(next)); setShowFilters(false);
    }} />}</>
  );
}
