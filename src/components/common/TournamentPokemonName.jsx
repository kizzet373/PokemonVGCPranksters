import React from 'react';
import { readStatPoints } from '../../data/tournamentSpreads';
import { spreadStats } from '../../data/championsSpreads';
import { calcStatToChampionStat, championStatLabels } from '../../utils/championStats';
import { formatPascalCase } from '../../utils/format';
import { ChampionsDescription } from './ChampionsDescription';
import { NameWithSprite } from './NameWithSprite';
import { PokemonDetailsButton } from './PokemonDetailsButton';

export function TournamentPokemonName({ pokemon, id = pokemon.id, label = formatPascalCase(pokemon.name), className, onOpen }) {
  const points = readStatPoints(pokemon.statPoints);
  const name = <strong>{label}</strong>;
  const spread = points ? <span className="tournament-spread">
    <span>{pokemon.spreadSource ? 'Published Stat Points' : 'Stat Points'}</span>
    <span className="tournament-spread__stats">
      {spreadStats.map((stat, index) => <span key={stat}>
        <small>{championStatLabels[calcStatToChampionStat[stat]]}</small><b>{points[index]}</b>
      </span>)}
    </span>
  </span> : null;

  if (onOpen) return <div className="tournament-pokemon-link">
    <PokemonDetailsButton label={label} onOpen={onOpen}>
      <NameWithSprite kind="pokemon" id={id} name={label} className={className}>{name}</NameWithSprite>
    </PokemonDetailsButton>
    {spread && <ChampionsDescription kind="pokemon" name={label} label={label} content={spread} />}
  </div>;

  return <NameWithSprite kind="pokemon" id={id} name={label} className={className}>
    {spread ? <ChampionsDescription kind="pokemon" name={label} label={label} content={spread}>{name}</ChampionsDescription> : name}
  </NameWithSprite>;
}
