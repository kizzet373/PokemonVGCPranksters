import React from 'react';
import { formatPascalCase } from '../../utils/format';
import { ChampionsDescription } from './ChampionsDescription';
import { NameWithSprite } from './NameWithSprite';

export function TournamentPokemonLoadout({ item, ability }) {
  const itemLabel = formatPascalCase(item, 'No Item');
  const abilityLabel = formatPascalCase(ability);
  return <span className="tournament-pokemon-loadout">
    <NameWithSprite kind="items" name={item} fallback="No Item">
      <ChampionsDescription kind="items" name={item}><span>{itemLabel}</span></ChampionsDescription>
    </NameWithSprite>
    <span className="tournament-pokemon-loadout__ability">
      {ability ? <ChampionsDescription kind="abilities" name={ability}><span title={abilityLabel}>{abilityLabel}</span></ChampionsDescription>
        : <span title="Ability not recorded">&ndash;</span>}
    </span>
  </span>;
}
