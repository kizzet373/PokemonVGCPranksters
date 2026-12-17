import React, { useEffect, useId, useMemo, useState } from 'react';
import { Search, Sparkles, Swords } from 'lucide-react';
import { lastPokemonSearchTerm, pokemonSearchSuggestions } from '../../data/pokemonSearch';
import assetIndex from '../../data/asset-index.json';
import { getPokedexSprite } from '../../utils/assets';
import { toId } from '../../utils/championStats';
import { formatPascalCase } from '../../utils/format';
import { NameWithSprite } from '../common/NameWithSprite';
import { TypeIcons, typingForPokemon } from './tableCells';

const moveNames = new Map(Object.keys(assetIndex.moves).map((name) => [toId(name), name]));
for (const name of ['Heal Bell', 'Magnetic Flux', 'Tail Slap', 'Conversion 2']) moveNames.set(toId(name), name);
const moveLabel = (name, id) => (moveNames.get(id) ?? name).split(/( |-|')/).map((part, index, parts) =>
  parts[index - 1] === "'" ? part : part.charAt(0).toUpperCase() + part.slice(1)).join('');
const abilityLabel = (name) => formatPascalCase(name);

export function PokemonSearchField({ label, search, onChange, matches, getEntries, onPick }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const visible = open && lastPokemonSearchTerm(search).length >= 2;
  const options = useMemo(() => pokemonSearchSuggestions(matches, search, getEntries, moveLabel, abilityLabel), [matches, search, getEntries]);
  const active = visible ? options[index] : undefined;
  const activeId = active ? `${id}-${index}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  function close() {
    setOpen(false);
    setIndex(-1);
  }

  function choose(option) {
    close();
    onPick(option);
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing || lastPokemonSearchTerm(search).length < 2) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const count = options.length;
      if (!count) return;
      setIndex(event.key === 'ArrowDown' ? Math.min(index + 1, count - 1) : index <= 0 ? count - 1 : index - 1);
    } else if (event.key === 'Escape' && visible) {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter' && active) {
      event.preventDefault();
      choose(active);
    } else if (event.key === 'Enter') {
      close();
    }
  }

  return <div className="pokemon-search-field">
    <label className="search-box">
      <Search size={18} aria-hidden="true" />
      <input role="combobox" aria-autocomplete="list" aria-expanded={visible} aria-controls={visible ? id : undefined}
        aria-activedescendant={activeId} aria-label={label} placeholder={label} autoComplete="off" type="search" value={search}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={close} onKeyDown={handleKey}
        onChange={(event) => { setIndex(-1); setOpen(true); onChange(event.target.value); }} />
    </label>
    {visible && <div className="pokemon-search-results">
      <ul id={id} role="listbox" aria-label="Matching Pokemon, moves, and abilities">
        {options.map((option, i) => <li key={`${option.kind}:${option.id}`} id={`${id}-${i}`} role="option" aria-selected={i === index}
          onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}>
          {option.row ? <>
            <NameWithSprite kind="pokemon" id={option.row.id} name={option.name}
              sprite={option.row.dexNumber ? getPokedexSprite(option.row.id, option.row.pokeApiId) : undefined}>
              <strong>{option.row.dexNumber ? option.name : formatPascalCase(option.name)}</strong>
            </NameWithSprite>
            <TypeIcons types={typingForPokemon(option.row)} />
          </> : <>
            <span className="pokemon-search-results__term">
              {option.kind === 'move' ? <Swords size={16} aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
              <strong>{option.name}</strong>
            </span>
            <small>{option.kind === 'move' ? 'Move' : 'Ability'}</small>
          </>}
        </li>)}
      </ul>
      {!options.length && <p role="status">No suggestions</p>}
    </div>}
  </div>;
}
