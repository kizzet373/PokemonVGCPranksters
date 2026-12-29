import React, { useMemo, useState } from 'react';
import { List, Shield, Swords, TriangleAlert } from 'lucide-react';
import { commonMoveset, damagingMoves, groupMovesetCoverage, matchupTypes, worstPokemonMatchups } from '../../data/pokemonMatchups';
import { getTypeIcon } from '../../utils/assets';
import { formKey } from '../../data/pokemonSearch';
import { formatPascalCase } from '../../utils/format';
import { ChampionsDescription } from '../common/ChampionsDescription';
import { NameWithSprite } from '../common/NameWithSprite';
import { PokemonDetailsButton } from '../common/PokemonDetailsButton';
import { RankPill } from '../common/RankPill';
import { EffectValue, TypeEffectivenessGroups, TypeMatchupGroups } from '../common/TypeMatchupGroups';

function MoveLabel({ move }) {
  return <span className="pokemon-modal-type-chart__move">
    {move.type && <img src={getTypeIcon(move.type)} alt={formatPascalCase(move.type)} width="16" height="16" />}
    <ChampionsDescription kind="moves" name={move.id} label={move.name}>{move.name}</ChampionsDescription>
  </span>;
}

function MatchupHit({ label, hit }) {
  return <div className="pokemon-modal-type-chart__hit">
    <small>{label}</small>
    <EffectValue value={hit.value} />
    <MoveLabel move={hit.move} />
  </div>;
}

export default function PokemonTypeChart({ types, pokemon, opponents, statsByName, onOpenPokemon }) {
  const [chosenMove, setChosenMove] = useState('');
  const { moves, attacks, matchups } = useMemo(() => {
    const moves = commonMoveset(pokemon);
    const attacks = damagingMoves(moves);
    const getTypes = (opponent) => matchupTypes(opponent.typing?.length
      ? opponent.typing : statsByName.get(formKey(opponent.name))?.typing);
    return { moves, attacks,
      matchups: worstPokemonMatchups(pokemon, types, attacks, opponents, getTypes) };
  }, [pokemon, types, opponents, statsByName]);
  const selectedMove = attacks.find(({ id }) => id === chosenMove);
  const coverage = groupMovesetCoverage(selectedMove ? [selectedMove] : attacks);

  return <div className="pokemon-modal-type-chart">
    <section>
      <h3><List size={17} aria-hidden="true" />Most Common Moveset</h3>
      {moves.length ? <ul className="pokemon-modal-type-chart__moves">
        {moves.map((move) => <li key={move.id}>
          <MoveLabel move={move} />
          {move.category && <small>{move.category}</small>}
        </li>)}
      </ul> : <p className="pokemon-learnset__empty">No moveset reported in this scope.</p>}
    </section>
    <section>
      <h3><Shield size={17} aria-hidden="true" />Defense</h3>
      {types.length ? <TypeMatchupGroups defenderTypes={types} heading="h4" collapseNeutral />
        : <p className="pokemon-learnset__empty">Typing unavailable for this Pokemon.</p>}
    </section>
    <section>
      <h3><Swords size={17} aria-hidden="true" />Offensive Matchups <small>Best hit by defending type</small></h3>
      {attacks.length ? <>
        {attacks.length > 1 && <div className="pokemon-modal-type-chart__coverage-controls" role="group" aria-label="Show move coverage">
          <button type="button" aria-pressed={!selectedMove} onClick={() => setChosenMove('')}>All damaging moves</button>
          {attacks.map(({ id, name }) => <button key={id} type="button" aria-pressed={selectedMove?.id === id} onClick={() => setChosenMove(id)}>{name}</button>)}
        </div>}
        <TypeEffectivenessGroups groups={coverage} direction="offense" heading="h4" collapseNeutral
          label={selectedMove ? `${selectedMove.name} into each type` : 'Best damaging move into each type'} />
      </>
        : <p className="pokemon-learnset__empty">No damaging moves to chart.</p>}
    </section>
    <section>
      <h3><TriangleAlert size={17} aria-hidden="true" />Top 5 Worst Pokémon Matchups <small>Type effectiveness only</small></h3>
      {matchups.length ? <ol className="pokemon-modal-type-chart__worst">
        {matchups.map(({ opponent, types, incoming, outgoing }, index) => <li key={opponent.id ?? opponent.name}>
          <div className="pokemon-modal-type-chart__opponent">
            <RankPill>{index + 1}</RankPill>
            <PokemonDetailsButton label={formatPascalCase(opponent.name)} onOpen={() => onOpenPokemon(opponent.id)}>
              <NameWithSprite kind="pokemon" id={opponent.id} name={opponent.name}><strong>{formatPascalCase(opponent.name)}</strong></NameWithSprite>
            </PokemonDetailsButton>
            <span className="pokemon-modal-type-chart__types">
              {types.map((type) => <img key={type} src={getTypeIcon(type)} alt={formatPascalCase(type)} title={formatPascalCase(type)} width="16" height="16" />)}
            </span>
          </div>
          <MatchupHit label="Their best hit" hit={incoming} />
          <MatchupHit label="Your best hit" hit={outgoing} />
        </li>)}
      </ol> : <p className="pokemon-learnset__empty">{types.length && attacks.length
        ? 'No unfavorable type matchups with reported movesets in this scope.'
        : 'A reported damaging move and typing are needed to rank matchups.'}</p>}
    </section>
  </div>;
}
