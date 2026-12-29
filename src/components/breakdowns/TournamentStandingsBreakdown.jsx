import React, { useId, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, Search } from 'lucide-react';
import { formatCountryCode, formatPascalCase, recordLabel } from '../../utils/format';
import { compareTournamentStandings, matchesStandingPlayer, standingGroup, standingPlacement } from '../../data/tournamentStandings';
import { getPokemonSprite } from '../../utils/assets';
import { RankPill } from '../common';
import { ChampionsDescription } from '../common/ChampionsDescription';
import { TournamentPokemonLoadout } from '../common/TournamentPokemonLoadout';
import { TournamentPokemonName } from '../common/TournamentPokemonName';
import { useViewParams } from '../../hooks/useViewParams';
import { makeSetTransfer } from '../../data/setTransfer';
import { SetTransferActions } from '../common/SetTransferActions';
import { ScoutTeamLink } from '../common/ScoutTeamLink';

export function TournamentStandingsBreakdown({ standings, tournament }) {
  const scrollRef = useRef(null);
  const listId = useId();
  const { params, updateParams, closeDetails } = useViewParams();
  const query = params.get('player') ?? '';
  const [expanded, setExpanded] = useState(() => new Set());
  const sortedStandings = useMemo(() => standings.map((standing, key) => ({ standing, key }))
    .sort((a, b) => compareTournamentStandings(a.standing, b.standing)), [standings]);
  const results = useMemo(() => sortedStandings.filter(({ standing }) => matchesStandingPlayer(standing, query)), [sortedStandings, query]);
  const standingsVirtualizer = useVirtualizer({
    count: results.length,
    getItemKey: (index) => results[index].key,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 74,
    measureElement: (element) => element.offsetHeight,
    overscan: 10,
  });
  const virtualStandings = standingsVirtualizer.getVirtualItems();

  function toggleTeam(key) {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <section className="tournament-standings-panel" aria-label="Standings">
      <div className="tournament-standings__tools">
        <label className="search-box">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Search players" aria-controls={listId} placeholder="Search players" value={query}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                closeDetails();
              }
            }}
            onChange={(event) => { updateParams({ player: event.target.value }, { replace: true }); if (scrollRef.current) scrollRef.current.scrollTop = 0; }} />
        </label>
        <small className="row-count" role="status">{results.length} {results.length === 1 ? 'player' : 'players'}</small>
      </div>
    <div className="tournament-standings" id={listId} ref={scrollRef} role="region" aria-label="Standings list" tabIndex={0}>
      {!results.length && <p className="tournament-standings__empty">{query.trim() ? 'No matching players.' : 'No standings available.'}</p>}
      <div className="tournament-standings__spacer" style={{ height: `${standingsVirtualizer.getTotalSize()}px` }}>
        {virtualStandings.map((virtualRow) => {
          const { standing, key } = results[virtualRow.index];
          const name = formatPascalCase(standing.name || standing.player, 'Unknown player');
          const group = standingGroup(standing);
          const team = standing.team ?? [];
          const teamId = `${listId}-team-${key}`;
          const isExpanded = expanded.has(key);
          const reportingIssues = standing.reporting?.issues ?? [];
          const reportingIssueText = reportingIssues.map((issue) => issue.message).join(' ');

          return (
            <article
              className="tournament-standing"
              data-index={virtualRow.index}
              key={key}
              ref={standingsVirtualizer.measureElement}
              style={{ transform: `translateY(${virtualRow.start}px)` }}
            >
              <RankPill className={`standing-placement standing-placement--${group}`}>
                {group === 'drop' ? `Drop ${standing.drop}` : group === 'ranked' ? `#${standingPlacement(standing)}` : 'Unplaced'}
              </RankPill>
              <span className="tournament-standing__player">
                <strong>{name}</strong>
                <small>({formatCountryCode(standing.country)})</small>
                {standing.reporting?.valid === false ? (
                  <span className="tournament-standing__invalid" title={reportingIssueText}>
                    Excluded from reports
                  </span>
                ) : null}
              </span>
              <span className="standing-detail__record">
                <strong>{recordLabel(standing.record)}</strong>
                <small>Record</small>
              </span>
              {team.length > 0 ? <button className="tournament-standing__toggle" type="button" aria-expanded={isExpanded}
                aria-controls={teamId} aria-label={`${isExpanded ? 'Hide' : 'Show'} team for ${name}`} onClick={() => toggleTeam(key)}>
                <span className="tournament-standing__preview" aria-hidden="true">
                  {team.map((pokemon, index) => {
                    const sprite = getPokemonSprite(pokemon.id) ?? getPokemonSprite(pokemon.name);
                    return sprite ? <img key={index} src={sprite} alt="" title={formatPascalCase(pokemon.name)} loading="lazy" />
                      : <span key={index} title={formatPascalCase(pokemon.name)}>{formatPascalCase(pokemon.name).slice(0, 2)}</span>;
                  })}
                </span>
                <span>{isExpanded ? 'Hide team' : 'Show team'}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </button> : <small className="tournament-standing__no-team">No public team</small>}
              {team.length > 0 && <div className="tournament-standing__team" id={teamId} hidden={!isExpanded}>
                {isExpanded && <ScoutTeamLink tournament={tournament} standing={standing} index={key} />}
                {isExpanded && team.map((pokemon, index) => (
                  <div className="tournament-standing__pokemon" key={`${pokemon.id}-${index}`}>
                    <TournamentPokemonName className="tournament-standing__pokemon-name" pokemon={pokemon} />
                    <TournamentPokemonLoadout item={pokemon.item} ability={pokemon.ability} />
                    {pokemon.attacks?.length ? (
                      <span className="tournament-standing__pokemon-moves">
                        {pokemon.attacks.map((attack, index) => <React.Fragment key={attack}>
                          {index > 0 ? ', ' : null}
                          <ChampionsDescription kind="moves" name={attack}>{formatPascalCase(attack)}</ChampionsDescription>
                        </React.Fragment>)}
                      </span>
                    ) : null}
                    <SetTransferActions compact hideNatureOnlyLabel transfer={makeSetTransfer(pokemon, pokemon, { tournament, published: true })} />
                  </div>
                ))}
              </div>}
            </article>
          );
        })}
      </div>
    </div>
    </section>
  );
}
