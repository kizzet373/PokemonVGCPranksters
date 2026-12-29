import React from 'react';
import { ChevronDown } from 'lucide-react';
import { NameWithSprite, RankPill, UsageBar } from '../common';
import { ChampionsDescription } from '../common/ChampionsDescription';
import { TournamentPokemonLoadout } from '../common/TournamentPokemonLoadout';
import { TournamentPokemonName } from '../common/TournamentPokemonName';
import { FittedText } from '../common/FittedText';
import { loadStandings } from '../../data/reportDataClient';
import { firstPlacedStanding } from '../../data/tournamentWinner';
import { getPokedexSprite, getPokemonSprite, getTypeIcon } from '../../utils/assets';
import { formatCountryCode, formatNumber, formatPascalCase, formatPercent, recordLabel } from '../../utils/format';

export function typingForPokemon(pokemon) {
  return pokemon.typing?.length ? pokemon.typing : pokemon.catalog?.typing ?? [];
}

export function TypeIcons({ types }) {
  const visibleTypes = (types ?? []).filter(Boolean);

  if (!visibleTypes.length) {
    return <span className="muted">—</span>;
  }

  return (
    <span className="type-icons" aria-label={visibleTypes.join(' / ')}>
      {visibleTypes.map((type) => (
        <img className="type-icon" key={type} src={getTypeIcon(type)} alt={type} title={type} />
      ))}
    </span>
  );
}

export function PokemonTypeCell({ row }) {
  return <TypeIcons types={typingForPokemon(row.original)} />;
}

export function PokemonCell({ row }) {
  const pokemon = row.original;
  const name = pokemon.dexNumber ? pokemon.name : formatPascalCase(pokemon.name);

  return (
    <div className="identity-cell--pokemon">
      <NameWithSprite kind="pokemon" id={pokemon.id} name={pokemon.name}
        sprite={pokemon.dexNumber ? getPokedexSprite(pokemon.id, pokemon.pokeApiId) : undefined}>
        <FittedText className="pokemon-table-name" text={name} />
      </NameWithSprite>
    </div>
  );
}

export function NameCell({ category, rank, row }) {
  return (
    <div className="identity-cell">
      <RankPill>{rank}</RankPill>
      <span>
        <NameWithSprite kind={category} name={row.original.name}>
          <ChampionsDescription kind={category} name={row.original.name}><strong>{formatPascalCase(row.original.name)}</strong></ChampionsDescription>
        </NameWithSprite>
      </span>
    </div>
  );
}

export function PlayerCell({ rank, row }) {
  const player = row.original;

  return (
    <div className="identity-cell">
      <RankPill>{rank}</RankPill>
      <span>
        <span className="player-name-line">
          <strong>{formatPascalCase(player.name)}</strong>
          <small>({formatCountryCode(player.country)})</small>
        </span>
      </span>
    </div>
  );
}

export function TournamentCell({ row }) {
  return <strong>{formatPascalCase(row.original.name)}</strong>;
}

function WinnerTeamDetails({ tournamentId, summaryTeam }) {
  const [details, setDetails] = React.useState();

  React.useEffect(() => {
    let ignore = false;
    loadStandings(tournamentId).then((report) => {
      const team = firstPlacedStanding(report?.standings)?.team;
      if (!ignore) setDetails(team?.length ? team : null);
    }).catch(() => { if (!ignore) setDetails(null); });
    return () => { ignore = true; };
  }, [tournamentId]);

  return <>
    {details === undefined && <p className="winner-team-status" role="status">Loading moves and natures...</p>}
    {details === null && <p className="winner-team-status" role="status">Moves and natures unavailable.</p>}
    <div className="winner-team">
      {(details ?? summaryTeam).map((pokemon, index) => (
        <span className="winner-pokemon" key={index}>
          <TournamentPokemonName pokemon={pokemon} />
          <TournamentPokemonLoadout item={pokemon.item} ability={pokemon.ability} />
          {details && <>
            <span className="winner-pokemon__nature">Nature: {formatPascalCase(pokemon.nature, 'Not recorded')}</span>
            {pokemon.attacks?.length ? <span className="winner-pokemon__moves" aria-label="Moves">
              {pokemon.attacks.map((move, moveIndex) => <NameWithSprite kind="moves" name={move} key={moveIndex}>
                <ChampionsDescription kind="moves" name={move}>{formatPascalCase(move)}</ChampionsDescription>
              </NameWithSprite>)}
            </span> : <span className="winner-pokemon__nature">Moves not recorded</span>}
          </>}
        </span>
      ))}
    </div>
  </>;
}

export function TournamentWinner({ tournament, expanded, onToggle }) {
  const detailsId = React.useId();
  const { winner } = tournament;
  if (!winner) return <span className="muted">No winner data</span>;
  const team = winner.team ?? [];
  const name = formatPascalCase(winner.name);
  const country = formatCountryCode(winner.country);
  return (
    <div className="winner-cell">
      <span className="winner-cell__identity">
        <strong title={name}>{name}</strong>
        <small title={country}>{country}</small>
      </span>
      {team.length > 0 && <div className="winner-team-preview">
        <div className="winner-team-sprites">
          {team.map((pokemon, index) => {
            const name = formatPascalCase(pokemon.name);
            const sprite = getPokemonSprite(pokemon.id ?? pokemon.name);
            return sprite ? <img key={index} src={sprite} alt={name} title={name} loading="lazy" /> : (
              <span key={index} aria-label={name} title={name}>{name.slice(0, 2)}</span>
            );
          })}
        </div>
        <button type="button" className="winner-team-toggle" aria-expanded={expanded} aria-controls={detailsId}
          aria-label={`${expanded ? 'Hide' : 'Show'} winning team for ${formatPascalCase(tournament.name)}`} title={expanded ? 'Hide team' : 'Show team'}
          onClick={onToggle}>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>}
      {team.length > 0 && <div className="winner-team-details" id={detailsId} hidden={!expanded}>
        {expanded && <WinnerTeamDetails key={tournament.id} tournamentId={tournament.id} summaryTeam={team} />}
      </div>}
    </div>
  );
}

export function TournamentWinnerCell({ row, table }) {
  const tournament = row.original;
  return <TournamentWinner tournament={tournament} {...table.options.meta.winnerTeamProps(tournament)} />;
}

export function EloCell({ getValue }) {
  return <strong className="elo-value">{formatNumber(getValue())}</strong>;
}

export function UsageCell({ category, getValue, row }) {
  const value = getValue();
  if (row.original.dexNumber && value == null) return <span className="muted">&ndash;</span>;
  const countLabel = category === 'moves' ? 'Pokemon' : 'Teams';

  return (
    <div className="usage-cell">
      <span className="usage-value">
        <span>{formatPercent(value)}</span>
        <small>
          {formatNumber(row.original.count)} {countLabel}
        </small>
      </span>
      <UsageBar value={value} />
    </div>
  );
}

export function WinRateCell({ row, showRecord = true }) {
  const { record } = row.original;
  if (row.original.dexNumber && record?.winRate == null) return <span className="muted">&ndash;</span>;

  return (
    <div className="stacked-cell">
      <strong>{formatPercent(record?.winRate)}</strong>
      {showRecord && <small>{recordLabel(record)}</small>}
    </div>
  );
}

export function TopSetsCell({ row }) {
  const set = row.original.topAbilityItems?.[0] ?? row.original.topSets?.[0];

  if (!set) {
    return <span className="muted">{row.original.dexNumber ? '\u2013' : 'No public set'}</span>;
  }

  return (
    <div className="set-list">
      <span className="set-pill">
        <NameWithSprite kind="items" name={set.item} fallback="No Item">
          <ChampionsDescription kind="items" name={set.item}><strong>{formatPascalCase(set.item, 'No Item')}</strong></ChampionsDescription>
        </NameWithSprite>
        <small>
          <ChampionsDescription kind="abilities" name={set.ability}>{formatPascalCase(set.ability, 'No Ability')}</ChampionsDescription> - {formatPercent(set.pokemonUsagePercent)}
        </small>
      </span>
    </div>
  );
}
