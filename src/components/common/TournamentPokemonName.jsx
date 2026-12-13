import React from 'react';
import { readStatPoints } from '../../data/tournamentSpreads';
import { spreadStats } from '../../data/championsSpreads';
import { calcStatToChampionStat, championStatLabels } from '../../utils/championStats';
import { formatPascalCase } from '../../utils/format';
import { ChampionsDescription } from './ChampionsDescription';
import { NameWithSprite } from './NameWithSprite';

export function TournamentPokemonName({ pokemon, id = pokemon.id, label = formatPascalCase(pokemon.name), className }) {
  const points = readStatPoints(pokemon.statPoints);
  const name = <strong>{label}</strong>;
  return <NameWithSprite kind="pokemon" id={id} name={label} className={className}>
    {points ? <ChampionsDescription kind="pokemon" name={label} label={label} content={
      <span className="tournament-spread">
        <span>{pokemon.spreadSource ? 'Published Stat Points' : 'Stat Points'}</span>
        <span className="tournament-spread__stats">
          {spreadStats.map((stat, index) => <span key={stat}>
            <small>{championStatLabels[calcStatToChampionStat[stat]]}</small><b>{points[index]}</b>
          </span>)}
        </span>
      </span>
    }>{name}</ChampionsDescription> : name}
  </NameWithSprite>;
}
