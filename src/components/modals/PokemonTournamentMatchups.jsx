import React, { useEffect, useState } from 'react';
import { NameWithSprite } from '../common/NameWithSprite';
import { PokemonDetailsButton } from '../common/PokemonDetailsButton';
import { loadPokemonMatchups } from '../../data/reportDataClient';
import { formatNumber, formatPascalCase } from '../../utils/format';

function MatchupList({ rows, names, title, onOpenPokemon }) {
  return <section className="pokemon-matchup-list" aria-label={title}>
    <header><h3>{title}</h3><small>Winrate</small></header>
    {rows.length ? <ol>{rows.map(([id, wins, losses, ties]) => {
      const rate = 100 * wins / (wins + losses);
      return <li key={id}>
        <PokemonDetailsButton label={formatPascalCase(names[id] ?? id)} onOpen={() => onOpenPokemon(id)}>
          <NameWithSprite kind="pokemon" id={id} name={names[id]} />
        </PokemonDetailsButton>
        <span className="pokemon-matchup-list__record" title={`${wins} wins, ${losses} losses, ${ties} ties`}>
          <strong data-result={rate > 50 ? 'positive' : rate < 50 ? 'negative' : undefined}>{rate.toFixed(1)}%</strong>
          <small>{formatNumber(wins + losses + ties)} matches</small>
        </span>
      </li>;
    })}</ol> : <p className="pokemon-learnset__empty">No additional matchups.</p>}
  </section>;
}

export default function PokemonTournamentMatchups({ pokemonId, scopeId, separateMegas, onOpenPokemon }) {
  const [request, setRequest] = useState();
  const key = `${scopeId}:${separateMegas}`;
  const current = request?.key === key ? request : null;

  useEffect(() => {
    if (!scopeId) return;
    let ignored = false;
    loadPokemonMatchups(scopeId, separateMegas).then((report) => {
      if (!ignored) setRequest({ key, report });
    }).catch(() => { if (!ignored) setRequest({ key, error: true }); });
    return () => { ignored = true; };
  }, [key, scopeId, separateMegas]);

  if (!scopeId) return <p className="pokemon-learnset__empty" role="status">No tournament matchups for this scope.</p>;
  if (current?.error) return <p className="pokemon-learnset__empty" role="status">Could not load tournament matchups.</p>;
  if (!current) return <p className="pokemon-learnset__empty" role="status">Loading tournament matchups...</p>;
  const { report } = current;
  const matchups = Object.hasOwn(report.species, pokemonId) ? report.species[pokemonId] : null;

  return <div className="pokemon-tournament-matchups">
    <header>
      <h3>Opposing Team Matchups</h3>
      <small>{formatNumber(report.matches)} matches from {formatNumber(report.tournaments)}
        {report.totalTournaments != null && ` of ${formatNumber(report.totalTournaments)}`} tournaments in this scope</small>
      <p>Opponents include all meta Pokemon in this scope. Winrates compare registered teams, not the four Pokemon brought. Ties do not affect winrate. Each matchup needs at least {report.minimumDecidedMatches} decided matches.</p>
    </header>
    {matchups ? <div className="pokemon-tournament-matchups__lists">
      <MatchupList rows={matchups.best} names={report.pokemon} title="Best Matchups" onOpenPokemon={onOpenPokemon} />
      <MatchupList rows={matchups.worst} names={report.pokemon} title="Worst Matchups" onOpenPokemon={onOpenPokemon} />
    </div> : <p className="pokemon-learnset__empty" role="status">Not enough recorded matchups for this Pokemon in the selected scope.</p>}
  </div>;
}
