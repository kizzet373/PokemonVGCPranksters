export function standingPlacement(standing) {
  const placing = Number(standing.placing);
  return Number.isInteger(placing) && placing > 0 ? placing : null;
}

export function standingGroup(standing) {
  if (Number(standing.drop) > 0) return 'drop';
  return standingPlacement(standing) === null ? 'unplaced' : 'ranked';
}

const groupOrder = { ranked: 0, unplaced: 1, drop: 2 };

export function compareTournamentStandings(a, b) {
  const group = standingGroup(a);
  return groupOrder[group] - groupOrder[standingGroup(b)]
    || (group === 'ranked' ? standingPlacement(a) - standingPlacement(b) : 0)
    || (group === 'drop' ? Number(a.drop) - Number(b.drop) : 0)
    || String(a.name || a.player || '').localeCompare(String(b.name || b.player || ''));
}

export function matchesStandingPlayer(standing, query) {
  const name = query.trim().toLowerCase();
  return !name || [standing.name, standing.player].some((value) => String(value ?? '').toLowerCase().includes(name));
}
