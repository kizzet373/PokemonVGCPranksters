import React from 'react';
import { formatPascalCase } from '../../utils/format';
import { ChampionsDescription } from './ChampionsDescription';
import { NameWithSprite } from './NameWithSprite';

export function TournamentPokemonLoadout({ item, ability }) {
  return <span className="tournament-pokemon-loadout">
    <NameWithSprite kind="items" name={item} fallback="No Item" />
    <span className="tournament-pokemon-loadout__ability">
      {ability ? <ChampionsDescription kind="abilities" name={ability}>{formatPascalCase(ability)}</ChampionsDescription>
        : <span title="Ability not recorded">&ndash;</span>}
    </span>
  </span>;
}
