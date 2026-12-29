import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { loadPokemonResults, loadStandings } from '../../data/reportDataClient';
import { getPokemonSprite } from '../../utils/assets';
import { formatDate, formatNumber, formatPascalCase, formatTournamentFormat, recordLabel } from '../../utils/format';
import { TournamentPokemonName } from '../common/TournamentPokemonName';
import { PokemonDetailsButton } from '../common/PokemonDetailsButton';
import { ChampionsDescription } from '../common/ChampionsDescription';
import { TournamentPokemonLoadout } from '../common/TournamentPokemonLoadout';
import { makeSetTransfer } from '../../data/setTransfer';
import { SetTransferActions } from '../common/SetTransferActions';
import { ScoutTeamLink } from '../common/ScoutTeamLink';

function ResultTeam({ tournament, standingIndex, player, placing, team, pokemonId, onOpenPokemon }) {
  const tournamentId = tournament.id;
  const [members, setMembers] = useState();

  useEffect(() => {
    let ignored = false;
    loadStandings(tournamentId).then((data) => {
      if (ignored) return;
      const matches = (standing) => Number(standing?.placing) === placing && (standing?.name || standing?.player)?.toLowerCase() === player.toLowerCase();
      const candidate = data?.standings?.[standingIndex];
      const standing = matches(candidate) ? candidate : data?.standings?.find(matches);
      setMembers(standing?.team ?? null);
    }).catch(() => { if (!ignored) setMembers(null); });
    return () => { ignored = true; };
  }, [tournamentId, standingIndex, placing, player]);

  if (!members) return <p className="pokemon-result__status" role="status">{members === null ? 'Team details unavailable.' : 'Loading team...'}</p>;

  return <ul className="pokemon-result__team" aria-label={`${player}'s team`}>
    <li className="pokemon-result__scout"><ScoutTeamLink tournament={tournament} standing={{ name: player, placing }} index={standingIndex} /></li>
    {members.map((pokemon, index) => {
      const { name, item, ability, attacks } = pokemon;
      const id = team[index];
      const label = resultPokemonName(id, name);
      return <li key={`${id}-${index}`} data-selected={id === pokemonId || undefined}>
        <TournamentPokemonName pokemon={pokemon} id={id} label={label}
          onOpen={id && id !== pokemonId ? () => onOpenPokemon(id) : undefined} />
        <TournamentPokemonLoadout item={item} ability={ability} />
        {attacks?.length > 0 && <div className="pokemon-result__moves">
          {attacks.map((move, i) => <ChampionsDescription key={`${move}-${i}`} kind="moves" name={move}>{formatPascalCase(move)}</ChampionsDescription>)}
        </div>}
        <SetTransferActions compact transfer={makeSetTransfer(pokemon, pokemon, { tournament, published: true })} />
      </li>;
    })}
  </ul>;
}

function resultPokemonName(id, fallback) {
  const mega = id?.match(/^(.+)-mega(?:-([a-z]))?$/);
  return formatPascalCase(mega ? ['mega', mega[1], mega[2]].filter(Boolean).join(' ') : fallback ?? id);
}

function PokemonResult({ result: { tournament, standingIndex, placing, player, record, team }, pokemonId, onOpenPokemon }) {
  const [expanded, setExpanded] = useState(false);
  return <details className="pokemon-result" onToggle={(event) => setExpanded(event.currentTarget.open)}>
    <summary>
      <strong className="pokemon-result__placing" data-placing={placing} aria-label={`Placement ${placing}`}>#{placing}</strong>
      <span className="pokemon-result__event">
        <strong>{tournament.name}</strong>
        <small>{formatDate(tournament.date)} &middot; {formatNumber(tournament.players)} players &middot; Reg {formatTournamentFormat(tournament.format, 'unknown')}</small>
      </span>
      <span className="pokemon-result__player"><strong>{player}</strong>{record && <small>{recordLabel(record)}</small>}</span>
      <span className="pokemon-result__sprites">
        {team.map((id, index) => {
          const label = resultPokemonName(id);
          const sprite = getPokemonSprite(id);
          const content = sprite ? <img src={sprite} alt={label} loading="lazy" /> : <abbr title={label}>{label.slice(0, 3)}</abbr>;
          const key = `${id}-${index}`;
          return id && id !== pokemonId
            ? <PokemonDetailsButton key={key} label={label} onOpen={() => onOpenPokemon(id)}>{content}</PokemonDetailsButton>
            : <span key={key} data-selected={id === pokemonId || undefined} title={label}>{content}</span>;
        })}
      </span>
      <ChevronDown size={16} aria-hidden="true" className="pokemon-result__chevron" />
    </summary>
    {expanded && <ResultTeam tournament={tournament} standingIndex={standingIndex} team={team} pokemonId={pokemonId} player={player} placing={placing} onOpenPokemon={onOpenPokemon} />}
  </details>;
}

export default function PokemonTopResults({ pokemonId, scopeId, separateMegas, onOpenPokemon }) {
  const [data, setData] = useState();

  useEffect(() => {
    let ignored = false;
    if (!scopeId || !pokemonId) return;
    setData(undefined);
    loadPokemonResults(scopeId, pokemonId, separateMegas).then((results) => {
      if (!ignored) setData(results);
    }).catch(() => { if (!ignored) setData(null); });
    return () => { ignored = true; };
  }, [pokemonId, scopeId, separateMegas]);

  if (!scopeId || !pokemonId || data?.length === 0) return <p className="pokemon-learnset__empty" role="status">No tournament finishes found in this scope.</p>;
  if (!data) return <p className="pokemon-learnset__empty" role="status">{data === null ? 'Could not load tournament results.' : 'Loading results...'}</p>;

  return <ol className="pokemon-results" aria-label="Best tournament finishes">
    {data.map((result) => (
      <li key={`${result.tournament.id}-${result.standingIndex}`}>
        <PokemonResult result={result} pokemonId={pokemonId} onOpenPokemon={onOpenPokemon} />
      </li>
    ))}
  </ol>;
}
