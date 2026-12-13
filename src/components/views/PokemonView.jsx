import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { DataTable } from '../table';
import { CategoryDataView } from '../common/CategoryDataView';
import { formKey, indexPokemonStats, matchesPokemonSearch, searchTerms } from '../../data/pokemonSearch';
import { countPokemonFilters, emptyPokemonFilters, matchesPokemonFilters } from '../../data/pokemonFilters';
import { withPokedexMeta } from '../../data/pokedexMeta';
import { loadRawDocument } from '../../data/reportDataClient';
import { getAdjustedChampionStats } from '../../utils/championStats';
import { PokemonFiltersModal } from '../modals/PokemonFiltersModal';
import { typingForPokemon } from '../table/tableCells';
import { viewConfigs } from './viewConfigs';
import { publicDataUrl } from '../../data/publicDataUrl';

export function PokemonView() {
  const [mode, setMode] = useState('meta');
  const [dexRows, setDexRows] = useState();
  const [separateMegas, setSeparateMegas] = useState(false);
  const [learnsets, setLearnsets] = useState(null);
  const [pokemonStats, setPokemonStats] = useState(null);
  const [modeFilters, setModeFilters] = useState({ meta: emptyPokemonFilters, pokedex: emptyPokemonFilters });
  const [showFilters, setShowFilters] = useState(false);
  const filters = modeFilters[mode];
  const filterCount = countPokemonFilters(filters);
  const pokedex = mode === 'pokedex';
  const splitReport = pokedex || separateMegas;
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
  const getSearchFilter = useCallback((query) => {
    const terms = query.trim().length >= 2 ? searchTerms(query) : [];
    return terms.length || filterCount ? (row) => (!filterCount || matchesPokemonFilters(row, filters, typingForPokemon(row)))
      && (!terms.length || matchesPokemonSearch(row, { terms, statsByName, learnsets })) : null;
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
      renderTable={({ rows, scope, search, setSearch }) => pokedex && !dexRows
        ? <section className="table-panel table-panel--loading" role="status">{dexRows === null ? 'Could not load the Pok\u00e9dex.' : 'Loading Pok\u00e9dex...'}</section> : (
        <DataTable
          key={mode}
          category="pokemon"
          pokedex={pokedex}
          separateMegas={splitReport}
          data={rows}
          scope={scope}
          search={search}
          setSearch={setSearch}
          getSearchFilter={getSearchFilter}
          searchLabel="Search Pokemon, moves, and abilities"
          toolbarControls={(
            <div className="pokemon-table-controls">
              {!pokedex && <label className="table-toggle">
                <input checked={separateMegas} onChange={(event) => setSeparateMegas(event.target.checked)} type="checkbox" />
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
      setModeFilters((current) => ({ ...current, [mode]: next })); setShowFilters(false);
    }} />}</>
  );
}
