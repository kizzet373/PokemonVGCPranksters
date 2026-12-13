import React from 'react';
import { flexRender } from '@tanstack/react-table';
import { NameWithSprite, RankPill } from '../common';
import { ChampionsDescription } from '../common/ChampionsDescription';
import { FittedPokemonName } from './FittedPokemonName';
import { PokemonTableStat } from './PokemonTableStat';
import {
  formatCountryCode,
  formatNumber,
  formatNumericDate,
  formatPascalCase,
  formatPercent,
  formatWholeNumber,
  recordLabel,
} from '../../utils/format';
import { EloCell, TopSetsCell, TypeIcons, typingForPokemon, UsageCell, WinnerTeam, WinRateCell } from './tableCells';
import { championStatLabels, championStatOrder } from '../../utils/championStats';
import { getPokedexSprite } from '../../utils/assets';

function MobileMetric({ children, field, label }) {
  const fieldClass = field ? ` mobile-field--${field}` : '';

  return (
    <div className={`mobile-field mobile-field--metric${fieldClass}`}>
      <span>{label}</span>
      <div>{children}</div>
    </div>
  );
}

function MobileIdentityField({ children, label, rank }) {
  return (
    <div className="mobile-field mobile-field--name">
      {label ? <span>{label}</span> : null}
      <div>
        <div className="identity-cell">
          <RankPill>{rank}</RankPill>
          {children}
        </div>
      </div>
    </div>
  );
}

function MobilePokemonCard({ row, statRanges, pokedex, rank }) {
  const pokemon = row.original;
  const pokemonName = pokedex ? pokemon.name : formatPascalCase(pokemon.name);

  return (
    <div className="mobile-card__fields mobile-card__fields--pokemon">
      <MobileIdentityField rank={pokedex ? `#${pokemon.dexNumber}` : rank}>
        <span className="mobile-card__title-line">
          <NameWithSprite kind="pokemon" id={pokemon.id} name={pokemon.name}
            sprite={pokedex ? getPokedexSprite(pokemon.id, pokemon.pokeApiId) : undefined}>
            <FittedPokemonName name={pokemonName} />
          </NameWithSprite>
          <TypeIcons types={typingForPokemon(pokemon)} />
        </span>
      </MobileIdentityField>
      <MobileMetric field="usagePercent" label="Usage">
        <UsageCell category="pokemon" getValue={() => pokemon.usagePercent} row={row} />
      </MobileMetric>
      <MobileMetric field="winRate" label="Winrate">
        <WinRateCell row={row} showRecord={false} />
      </MobileMetric>
      <MobileMetric field="topSets" label="Top Set">
        <TopSetsCell row={row} />
      </MobileMetric>
      <div className="pokemon-card-stats" aria-label={pokedex ? 'Base stats' : 'Champions stats'}>{championStatOrder.map((stat) => (
        <span key={stat}><small>{championStatLabels[stat]}</small><PokemonTableStat value={(pokedex ? pokemon.baseStats : pokemon.championsStats)?.[stat]} range={statRanges?.[stat]} /></span>
      ))}</div>
    </div>
  );
}

function MobileUsageDetailCard({ category, rank, row }) {
  const entry = row.original;

  return (
    <div className="mobile-card__fields mobile-card__fields--usage-detail">
      <MobileIdentityField rank={rank}>
        <span className="mobile-card__title-line">
          <NameWithSprite kind={category} name={entry.name}>
            {category === 'moves' ? <ChampionsDescription kind="moves" name={entry.name}><strong>{formatPascalCase(entry.name)}</strong></ChampionsDescription>
              : <strong>{formatPascalCase(entry.name)}</strong>}
          </NameWithSprite>
        </span>
      </MobileIdentityField>
      <MobileMetric field="usagePercent" label="Usage">
        <UsageCell category={category} getValue={() => entry.usagePercent} row={row} />
      </MobileMetric>
      <MobileMetric field="winRate" label="Winrate">
        <WinRateCell row={row} />
      </MobileMetric>
    </div>
  );
}

function MobileTournamentCard({ row, rank }) {
  const tournament = row.original;
  const winner = tournament.winner;

  return (
    <div className="mobile-card__fields mobile-card__fields--tournament">
      <MobileIdentityField rank={rank}>
        <span className="mobile-card__title-line">
          <strong>{formatPascalCase(tournament.name)}</strong>
        </span>
      </MobileIdentityField>
      <MobileMetric field="date" label="Date">
        <strong>{formatNumericDate(tournament.date)}</strong>
      </MobileMetric>
      <MobileMetric field="players" label="Size">
        <strong>{formatNumber(tournament.players)}</strong>
      </MobileMetric>
      <MobileMetric field="winner" label="Winner">
        {winner ? (
          <span className="mobile-winner-name">
            <strong>{formatPascalCase(winner.name)}</strong>
            <small>{formatCountryCode(winner.country)}</small>
          </span>
        ) : (
          <span className="muted">No winner data</span>
        )}
      </MobileMetric>
      {winner?.team?.length ? (
        <div className="mobile-field mobile-field--winnerTeam">
          <span>Team</span>
          <WinnerTeam team={winner.team} winnerName={winner.name} />
        </div>
      ) : null}
    </div>
  );
}

function MobilePlayerCard({ rank, row }) {
  const player = row.original;

  return (
    <div className="mobile-card__fields mobile-card__fields--player">
      <MobileIdentityField rank={rank}>
        <span className="mobile-card__title-line">
          <span className="player-name-line">
            <strong>{formatPascalCase(player.name)}</strong>
            <small>({formatCountryCode(player.country)})</small>
          </span>
        </span>
      </MobileIdentityField>
      <MobileMetric field="pranksterElo" label="Prankster ELO">
        <EloCell getValue={() => player.pranksterElo} />
      </MobileMetric>
      <MobileMetric field="winRate" label="Winrate">
        <div className="stacked-cell">
          <strong>{formatPercent(player.record?.winRate)}</strong>
          <small>{recordLabel(player.record)}</small>
        </div>
      </MobileMetric>
      <MobileMetric field="tournaments" label="Tournaments">
        <strong>{formatNumber(player.tournaments)}</strong>
      </MobileMetric>
      <MobileMetric field="averageSize" label="Average Size">
        <strong>{formatWholeNumber(player.averageSize)}</strong>
      </MobileMetric>
    </div>
  );
}

function GenericMobileCard({ row }) {
  return (
    <div className="mobile-card__fields">
      {row.getVisibleCells().map((cell, index) => (
        <div className={`mobile-field mobile-field--${cell.column.id}`} key={cell.id}>
          {index === 0 ? null : <span>{String(cell.column.columnDef.header)}</span>}
          <div>{flexRender(cell.column.columnDef.cell, cell.getContext())}</div>
        </div>
      ))}
    </div>
  );
}

export function MobileCardFields({ category, row, statRanges, pokedex, rank }) {
  if (category === 'pokemon') {
    return <MobilePokemonCard row={row} statRanges={statRanges} pokedex={pokedex} rank={rank} />;
  }

  if (category === 'items' || category === 'moves') {
    return <MobileUsageDetailCard category={category} rank={rank} row={row} />;
  }

  if (category === 'tournaments') {
    return <MobileTournamentCard row={row} rank={rank} />;
  }

  if (category === 'players') {
    return <MobilePlayerCard rank={rank} row={row} />;
  }

  return <GenericMobileCard row={row} />;
}
