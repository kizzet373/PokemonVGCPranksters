import React, { useEffect, useId, useState } from 'react';
import { Search } from 'lucide-react';
import { formKey } from '../../data/pokemonSearch';
import { getPokedexSprite } from '../../utils/assets';
import { formatPascalCase } from '../../utils/format';
import { NameWithSprite } from '../common/NameWithSprite';
import { TypeIcons } from './tableCells';

export function PokemonSearchField({ label, search, onChange, matches, onPick }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const visible = open && search.trim().length >= 2;
  const key = formKey(search.trim());
  const score = ({ name, id: slug, dexNumber }) => (
    key === formKey(name) || key === String(dexNumber) ? 0
      : key && (formKey(name).startsWith(key) || formKey(slug).startsWith(key)) ? 1 : 2
  );
  const options = visible ? [...matches].sort((a, b) => score(a) - score(b)).slice(0, 12) : [];
  const active = options[index];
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
    if (event.nativeEvent.isComposing || search.trim().length < 2) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const count = Math.min(12, matches.length);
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
      <ul id={id} role="listbox" aria-label="Matching Pokemon">
        {options.map((option, i) => <li key={option.id ?? option.name} id={`${id}-${i}`} role="option" aria-selected={i === index}
          onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}>
          <NameWithSprite kind="pokemon" id={option.id} name={option.name}
            sprite={option.dexNumber ? getPokedexSprite(option.id, option.pokeApiId) : undefined}>
            <strong>{option.dexNumber ? option.name : formatPascalCase(option.name)}</strong>
          </NameWithSprite>
          <TypeIcons types={option.typing} />
        </li>)}
      </ul>
      {!options.length && <p role="status">No matching Pokemon</p>}
    </div>}
  </div>;
}
