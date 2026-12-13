import React, { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { emptyPokemonFilters, pokemonRangeFields } from '../../data/pokemonFilters';
import typeMatchups from '../../data/type-matchups.json';
import { getTypeIcon } from '../../utils/assets';
import { championStatLabels } from '../../utils/championStats';
import { formatPascalCase } from '../../utils/format';

export function PokemonFiltersModal({ filters, onApply, onClose, pokedex = false }) {
  const dialog = useRef(null);
  const [draft, setDraft] = useState(filters);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const isInvalid = (key) => {
    const { min = '', max = '' } = draft.ranges[key] ?? {};
    return min !== '' && max !== '' && Number(min) > Number(max);
  };
  const hasError = pokemonRangeFields.some(({ key }) => isInvalid(key));

  function range({ key, ceiling, percentage }) {
    const label = championStatLabels[key] ?? (key === 'winRate' ? 'Winrate %' : 'Usage %');
    return <div className="pokemon-filters__range" key={key}>
      <span>{label}</span>
      {['min', 'max'].map((bound) => <input key={bound} aria-label={`${label} ${bound}`} aria-invalid={isInvalid(key) || undefined}
        type="number" inputMode={percentage ? 'decimal' : 'numeric'} min="0" max={ceiling} step={percentage ? 'any' : 1} placeholder={bound === 'min' ? 'Min' : 'Max'}
        value={draft.ranges[key]?.[bound] ?? ''} onChange={(event) => {
          const value = event.target.value;
          setDraft((current) => ({ ...current, ranges: { ...current.ranges, [key]: { min: '', max: '', ...current.ranges[key], [bound]: value } } }));
        }} />)}
    </div>;
  }

  return <dialog ref={dialog} className="pokemon-filters" aria-label="Pokemon filters" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <form onSubmit={(event) => { event.preventDefault(); if (!hasError) onApply(draft); }}>
      <header><h2>Pokemon Filters</h2><button className="icon-button" type="button" aria-label="Close filters" onClick={onClose}><X size={18} /></button></header>
      <div className="pokemon-filters__body">
        <fieldset><legend>Typing</legend><div className="pokemon-filters__types">
          {typeMatchups.types.map((type) => <button key={type} type="button" aria-pressed={draft.types.includes(type)}
            disabled={!draft.types.includes(type) && draft.types.length === 2} onClick={() => setDraft((current) => ({ ...current,
              types: current.types.includes(type) ? current.types.filter((value) => value !== type) : [...current.types, type],
            }))}><img alt="" src={getTypeIcon(type)} />{formatPascalCase(type)}</button>)}
        </div></fieldset>
        <fieldset><legend>{pokedex ? 'Base Stats' : 'Champions Stats'}</legend><div className="pokemon-filters__ranges">{pokemonRangeFields.filter(({ percentage }) => !percentage).map(range)}</div></fieldset>
        {!pokedex && <fieldset><legend>Tournament Metrics</legend><div className="pokemon-filters__ranges">{pokemonRangeFields.filter(({ percentage }) => percentage).map(range)}</div></fieldset>}
        {hasError && <p className="pokemon-filters__error" role="alert">Minimum cannot exceed maximum.</p>}
      </div>
      <footer><button type="button" onClick={() => setDraft(emptyPokemonFilters)}><RotateCcw size={15} />Reset</button><button type="submit" disabled={hasError}><Check size={17} />Apply Filters</button></footer>
    </form>
  </dialog>;
}
