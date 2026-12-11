import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { DataTable } from '../table';
import { CategoryDataView } from '../common/CategoryDataView';
import { formKey, indexPokemonStats, matchesPokemonSearch, searchTerms } from '../../data/pokemonSearch';
import { countPokemonFilters, emptyPokemonFilters, matchesPokemonFilters } from '../../data/pokemonFilters';
import { loadRawDocument } from '../../data/reportDataClient';
import { getAdjustedChampionStats } from '../../utils/championStats';
import { PokemonFiltersModal } from '../modals/PokemonFiltersModal';
import { typingForPokemon } from '../table/tableCells';
import { viewConfigs } from './viewConfigs';

export function PokemonView() {
  const [separateMegas, setSeparateMegas] = useState(false);
  const [learnsets, setLearnsets] = useState(null);
  const [pokemonStats, setPokemonStats] = useState(null);
  const [filters, setFilters] = useState(emptyPokemonFilters);
  const [showFilters, setShowFilters] = useState(false);
  const filterCount = countPokemonFilters(filters);
  const loadPokemonStats = useCallback(
    (scope) => viewConfigs.pokemon.loadStats(scope, { separateMegas }),
    [separateMegas],
  );
  const statsByName = useMemo(() => indexPokemonStats(pokemonStats?.pokemon), [pokemonStats]);
  const getRows = useCallback((report) => viewConfigs.pokemon.getRows(report).map((row) => {
    const baseStats = row.baseStats ?? statsByName.get(formKey(row.name))?.baseStats;
    return baseStats ? { ...row, championsStats: getAdjustedChampionStats(baseStats) } : row;
  }), [statsByName]);
  const getSearchFilter = useCallback((query) => {
    const terms = searchTerms(query);
    return terms.length || filterCount ? (row) => (!filterCount || matchesPokemonFilters(row, filters, typingForPokemon(row)))
      && (!terms.length || matchesPokemonSearch(row, { terms, statsByName, learnsets })) : null;
  }, [statsByName, learnsets, filterCount, filters]);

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
      renderTable={({ rows, scope, search, setSearch }) => (
        <DataTable
          category="pokemon"
          data={rows}
          scope={scope}
          search={search}
          setSearch={setSearch}
          getSearchFilter={getSearchFilter}
          searchLabel="Search Pokemon, moves, and abilities"
          toolbarControls={(
            <div className="pokemon-table-controls">
              <label className="table-toggle">
                <input checked={separateMegas} onChange={(event) => setSeparateMegas(event.target.checked)} type="checkbox" />
                <span>Split Megas</span>
              </label>
              <button className="pokemon-filter-button" type="button" aria-haspopup="dialog" onClick={() => setShowFilters(true)}>
                <SlidersHorizontal size={16} aria-hidden="true" />Filters{filterCount > 0 && <strong>{filterCount}</strong>}
              </button>
            </div>
          )}
        />
      )}
    />
    {showFilters && <PokemonFiltersModal filters={filters} onClose={() => setShowFilters(false)} onApply={(next) => { setFilters(next); setShowFilters(false); }} />}</>
  );
}
