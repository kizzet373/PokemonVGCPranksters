import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Generations } from '@smogon/calc';
import { toId } from '../../utils/championStats';
import { getTypeIcon } from '../../utils/assets';
import { typeList } from '../../utils/typeMatchups';
import { ChampionsDescription } from '../common/ChampionsDescription';

const generation = Generations.get(9);
const typeOrder = new Map(typeList.map((type, index) => [type, index]));
const typeRank = (type) => typeOrder.get(toId(type)) ?? typeOrder.size;

export default function PokemonLearnset({ moveIds, loading }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const moves = useMemo(() => [...new Set(moveIds)].map((id) => generation.moves.get(id) ?? { id, name: id })
    .sort((a, b) => typeRank(a.type) - typeRank(b.type) || a.name.localeCompare(b.name)), [moveIds]);
  const term = toId(query);
  const filtered = moves.filter((move) => (category === 'All' || category === move.category)
    && (!term || move.id.includes(term) || toId(move.type).includes(term)));

  if (loading || !moves.length) return <p className="pokemon-learnset__empty" role="status">{loading ? 'Loading learnset...' : 'No Champions learnset available for this form.'}</p>;

  return <section className="pokemon-learnset" aria-label="Champions learnset">
    <div className="pokemon-learnset__tools">
      <label className="search-box"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Filter learnset" placeholder="Move or type" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <select aria-label="Move category" value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="All">All categories</option>
        {['Physical', 'Special', 'Status'].map((value) => <option key={value}>{value}</option>)}
      </select>
    </div>
    <p className="pokemon-learnset__count" aria-live="polite">{filtered.length} {filtered.length === 1 ? 'move' : 'moves'}</p>
    {filtered.length ? <ul className="pokemon-learnset__list">
      {filtered.map(({ id, name, type, category: kind }) => <li key={id}>
        {type && <img src={getTypeIcon(type)} alt={type} title={type} />}
        <ChampionsDescription className="pokemon-learnset__name" kind="moves" name={name} label={name}><strong>{name}</strong></ChampionsDescription>
        {kind && <small data-category={kind}>{kind}</small>}
      </li>)}
    </ul> : <p className="pokemon-learnset__empty">No matching moves.</p>}
  </section>;
}
