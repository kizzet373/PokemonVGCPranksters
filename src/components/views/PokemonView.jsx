import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DataTable } from '../table';
import { CategoryDataView } from '../common/CategoryDataView';
import { indexPokemonStats, matchesPokemonSearch, searchTerms } from '../../data/pokemonSearch';
import { loadRawDocument } from '../../data/reportDataClient';
import { viewConfigs } from './viewConfigs';

export function PokemonView() {
  const [separateMegas, setSeparateMegas] = useState(false);
  const [moveMode, setMoveMode] = useState('learnable');
  const [moveSearch, setMoveSearch] = useState('');
  const [abilitySearch, setAbilitySearch] = useState('');
  const [learnsets, setLearnsets] = useState(null);
  const [learnsetsFailed, setLearnsetsFailed] = useState(false);
  const [pokemonStats, setPokemonStats] = useState(null);
  const loadPokemonStats = useCallback(
    (scope) => viewConfigs.pokemon.loadStats(scope, { separateMegas }),
    [separateMegas],
  );
  const statsByName = useMemo(() => indexPokemonStats(pokemonStats?.pokemon), [pokemonStats]);
  const rowFilter = useMemo(() => {
    const moveTerms = searchTerms(moveSearch);
    const abilityTerms = searchTerms(abilitySearch);
    if (!moveTerms.length && !abilityTerms.length) return undefined;

    const criteria = { moveTerms, abilityTerms, moveMode, statsByName, learnsets };
    return (row) => matchesPokemonSearch(row, criteria);
  }, [moveSearch, abilitySearch, moveMode, statsByName, learnsets]);

  useEffect(() => {
    let ignored = false;
    loadRawDocument('champions_learnsets')
      .then((data) => {
        if (!ignored) setLearnsets(data);
      })
      .catch(() => {
        if (!ignored) {
          setLearnsetsFailed(true);
          setMoveMode('top-sets');
        }
      });
    loadRawDocument('pokemon_stats')
      .then((data) => {
        if (!ignored) setPokemonStats(data);
      })
      .catch(() => {});
    return () => { ignored = true; };
  }, []);

  return (
    <CategoryDataView
      {...viewConfigs.pokemon}
      loadStats={loadPokemonStats}
      renderTable={({ rows, scope, search, setSearch }) => (
        <DataTable
          category="pokemon"
          data={rows}
          scope={scope}
          search={search}
          setSearch={setSearch}
          rowFilter={rowFilter}
          toolbarControls={(
            <>
              <label className="table-toggle">
                <input checked={separateMegas} onChange={(event) => setSeparateMegas(event.target.checked)} type="checkbox" />
                <span>Split Megas</span>
              </label>
              <div className="pokemon-search-filters">
                <label className="table-filter pokemon-search-filters__mode">
                  <select aria-label="Move search mode" value={moveMode} onChange={(event) => setMoveMode(event.target.value)}>
                    <option disabled={learnsetsFailed} value="learnable">
                      {learnsetsFailed ? 'Learnsets unavailable' : 'Learnable Moves'}
                    </option>
                    <option value="top-sets">Top Set Moves</option>
                  </select>
                </label>
                <label className="search-box">
                  <input
                    aria-label="Search moves"
                    disabled={moveMode === 'learnable' && !learnsets}
                    onChange={(event) => setMoveSearch(event.target.value)}
                    placeholder={moveMode === 'learnable' && !learnsets ? 'Loading moves...' : 'Search moves'}
                    type="search"
                    value={moveSearch}
                  />
                </label>
                <label className="search-box">
                  <input
                    aria-label="Search abilities"
                    onChange={(event) => setAbilitySearch(event.target.value)}
                    placeholder="Search abilities"
                    type="search"
                    value={abilitySearch}
                  />
                </label>
              </div>
            </>
          )}
        />
      )}
    />
  );
}
