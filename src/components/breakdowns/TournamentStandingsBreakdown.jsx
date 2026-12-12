import React, { useEffect, useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { formatCountryCode, formatPascalCase, recordLabel } from '../../utils/format';
import { NameWithSprite, RankPill } from '../common';
import { ChampionsDescription } from '../common/ChampionsDescription';

function numericValue(value, fallback = Number.POSITIVE_INFINITY) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isDropped(standing) {
  return numericValue(standing.drop, 0) > 0;
}

function sortStandingsForDisplay(a, b) {
  const dropDifference = Number(isDropped(a)) - Number(isDropped(b));

  if (dropDifference !== 0) {
    return dropDifference;
  }

  return (
    numericValue(a.placing) - numericValue(b.placing) ||
    numericValue(a.drop) - numericValue(b.drop) ||
    String(a.name ?? a.player ?? '').localeCompare(String(b.name ?? b.player ?? ''))
  );
}

export function TournamentStandingsBreakdown({ standings }) {
  const scrollRef = useRef(null);
  const sortedStandings = useMemo(() => [...standings].sort(sortStandingsForDisplay), [standings]);
  const standingsVirtualizer = useVirtualizer({
    count: sortedStandings.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 148,
    measureElement: (element) => element.offsetHeight,
    overscan: 10,
  });
  const virtualStandings = standingsVirtualizer.getVirtualItems();

  useEffect(() => {
    standingsVirtualizer.measure();
  }, [sortedStandings.length, standingsVirtualizer]);

  return (
    <div className="tournament-standings" ref={scrollRef}>
      <div className="tournament-standings__spacer" style={{ height: `${standingsVirtualizer.getTotalSize()}px` }}>
        {virtualStandings.map((virtualRow) => {
          const standing = sortedStandings[virtualRow.index];
          const reportingIssues = standing.reporting?.issues ?? [];
          const reportingIssueText = reportingIssues.map((issue) => issue.message).join(' ');

          return (
            <article
              className="tournament-standing"
              data-index={virtualRow.index}
              key={`${standing.player ?? standing.name}-${virtualRow.index}`}
              ref={standingsVirtualizer.measureElement}
              style={{ transform: `translateY(${virtualRow.start}px)` }}
            >
              <RankPill className="standing-placement">
                {standing.placing ? `#${standing.placing}` : standing.drop ? `Drop ${standing.drop}` : '-'}
              </RankPill>
              <span className="tournament-standing__player">
                <strong>{formatPascalCase(standing.name)}</strong>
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
              <span className="tournament-standing__team">
                {(standing.team ?? []).map((pokemon) => (
                  <span className="tournament-standing__pokemon" key={`${standing.player}-${pokemon.id}-${pokemon.item}`}>
                    <NameWithSprite className="tournament-standing__pokemon-name" kind="pokemon" id={pokemon.id} name={pokemon.name}>
                      {formatPascalCase(pokemon.name)}
                    </NameWithSprite>
                    <NameWithSprite className="tournament-standing__pokemon-item" kind="items" name={pokemon.item} fallback="No Item">
                      {formatPascalCase(pokemon.item, 'No Item')}
                    </NameWithSprite>
                    {pokemon.attacks?.length ? (
                      <span className="tournament-standing__pokemon-moves">
                        {pokemon.attacks.map((attack, index) => <React.Fragment key={attack}>
                          {index > 0 ? ', ' : null}
                          <ChampionsDescription kind="moves" name={attack}>{formatPascalCase(attack)}</ChampionsDescription>
                        </React.Fragment>)}
                      </span>
                    ) : null}
                  </span>
                ))}
              </span>
            </article>
          );
        })}
      </div>
    </div>
  );
}
