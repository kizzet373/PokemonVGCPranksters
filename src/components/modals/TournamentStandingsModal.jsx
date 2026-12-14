import React, { useEffect, useState } from 'react';
import { loadStandings } from '../../data/reportDataClient';
import { formatDate, formatNumber, formatPascalCase, formatTournamentFormat } from '../../utils/format';
import { TournamentStandingsBreakdown } from '../breakdowns';
import { DetailState, ModalShell } from '../common';

export function TournamentStandingsModal({ tournament, onClose }) {
  const [details, setDetails] = useState(null);
  const [status, setStatus] = useState('loading');
  const standings = details?.standings ?? [];
  const standingsCount = details?.standingsCount ?? standings.length;
  const hasStandings = status === 'ready' && standings.length > 0;
  const standingsLabel = status === 'loading' ? 'Loading standings'
    : status === 'error' ? 'Standings failed'
      : hasStandings ? `${formatNumber(standingsCount)} standings` : 'No standings';

  useEffect(() => {
    let ignored = false;

    setDetails(null);
    setStatus('loading');

    if (!tournament?.id) {
      return () => {
        ignored = true;
      };
    }

    loadStandings(tournament.id)
      .then((nextDetails) => {
        if (!ignored) {
          setDetails(nextDetails);
          setStatus(nextDetails ? 'ready' : 'unavailable');
        }
      })
      .catch(() => {
        if (!ignored) {
          setStatus('error');
        }
      });

    return () => {
      ignored = true;
    };
  }, [tournament?.id]);

  return (
    <ModalShell
      ariaLabel={`${formatPascalCase(tournament.name)} standings`}
      className="tournament-modal"
      onClose={onClose}
      title={formatPascalCase(tournament.name)}
      toolbar={<div className="tournament-modal__summary" role="group" aria-label="Tournament summary">
        <time dateTime={tournament.date}>{formatDate(tournament.date)}</time>
        <span>{tournament.players == null ? 'Size unknown' : `${formatNumber(tournament.players)} players`}</span>
        <span>{tournament.format ? `Reg ${formatTournamentFormat(tournament.format)}` : 'Reg unknown'}</span>
        <span className="tournament-modal__status" role="status" data-available={hasStandings || undefined}>{standingsLabel}</span>
      </div>}
    >
      {status === 'error' ? <DetailState>Could not load standings for {formatPascalCase(tournament.name)}.</DetailState> : null}
      {status === 'unavailable' || (status === 'ready' && !hasStandings) ? <DetailState>Standings are not available yet.</DetailState> : null}
      {status === 'loading' ? <DetailState>Loading standings for {formatPascalCase(tournament.name)}...</DetailState> : null}
      {hasStandings ? <TournamentStandingsBreakdown key={tournament.id} standings={standings} tournament={tournament} /> : null}
    </ModalShell>
  );
}
