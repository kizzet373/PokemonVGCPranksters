import React, { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { NativeDialog } from '../common/NativeDialog';
import { NameWithSprite } from '../common/NameWithSprite';
import { formKey } from '../../data/pokemonSearch';
import { formatPascalCase } from '../../utils/format';

export function TeamPokemonFilter({ pokemon, selection, teamSize, loading, error, onApply, onClose }) {
  const [draft, setDraft] = useState(selection);
  const [query, setQuery] = useState('');
  const term = formKey(query);
  const options = useMemo(() => [...(pokemon ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [pokemon]);
  const visible = term ? options.filter(({ id, name }) => formKey(name).includes(term) || formKey(id).includes(term)) : options;
  const names = new Map(options.map(({ id, name }) => [id, name]));
  const remove = (id) => setDraft((current) => current.filter((value) => value !== id));

  return <NativeDialog className="scope-dialog teams-filter-dialog" aria-label="Filter team compositions" onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); onApply(draft); }}>
      <header>
        <h2>Filter by Pokemon</h2>
        <button className="icon-button" type="button" aria-label="Close filters" onClick={onClose}><X size={18} /></button>
      </header>
      <label className="search-box">
        <Search size={16} aria-hidden="true" />
        <input type="search" aria-label="Search Pokemon" placeholder="Search Pokemon" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      {draft.length > 0 && <div className="teams-filter__selection">
        {draft.map((id) => <button key={id} type="button" className="teams-filter__chip"
          aria-label={`Remove ${formatPascalCase(names.get(id) ?? id)}`} onClick={() => remove(id)}>
          <NameWithSprite kind="pokemon" id={id} name={names.get(id) ?? id} /><X size={13} aria-hidden="true" />
        </button>)}
      </div>}
      <div className="teams-filter__options" aria-label="Pokemon to include">
        {visible.map(({ id, name }) => {
          const checked = draft.includes(id);
          return <button key={id} type="button" aria-pressed={checked} disabled={!checked && draft.length >= teamSize}
            onClick={() => checked ? remove(id) : setDraft((current) => [...current, id])}>
            <NameWithSprite kind="pokemon" id={id} name={name} />{checked && <Check size={16} aria-hidden="true" />}
          </button>;
        })}
        {!visible.length && <p role="status">{error ? 'Could not load Pokemon.' : loading ? 'Loading Pokemon...' : 'No matching Pokemon.'}</p>}
      </div>
      <footer>
        <button className="teams-filter__reset" type="button" disabled={!draft.length} onClick={() => setDraft([])}>Clear</button>
        <button className="scope-dialog__apply" type="submit" disabled={draft.length > teamSize}>Apply</button>
      </footer>
    </form>
  </NativeDialog>;
}
