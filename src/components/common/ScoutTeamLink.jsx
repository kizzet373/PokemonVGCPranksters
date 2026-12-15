import React from 'react';
import { ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';
import { standingReference } from '../../data/matchupPrep';

export function ScoutTeamLink({ tournament, standing, index }) {
  const reference = standingReference(tournament, standing, index);
  if (!reference.player) return null;
  return <Link className="scout-team-link" to={{ pathname: '/team-builder',
    search: `?${new URLSearchParams({ view: 'prep', scout: JSON.stringify(reference) })}` }}>
    <ClipboardList size={16} aria-hidden="true" />Scout in Matchup Prep
  </Link>;
}
