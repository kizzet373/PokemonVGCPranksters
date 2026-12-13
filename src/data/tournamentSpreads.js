import { spreadStats } from './championsSpreads.js';

export function readStatPoints(value) {
  const points = Array.isArray(value) ? value : value && spreadStats.map((stat) => value[stat]);
  if (!Array.isArray(points) || points.length !== 6) return null;
  const valid = points.every((point) => Number.isInteger(point) && point >= 0 && point <= 32);
  return valid && points.reduce((total, point) => total + point, 0) <= 66 ? points : null;
}

export function withTournamentSpreads(standing, tournamentId, placing, spreads, names = [standing.name, standing.player]) {
  const published = spreads?.[tournamentId]?.[placing];
  if (!published?.points || !standing.team?.length || !names.some((name) => published.names?.includes(tournamentPlayerKey(name)))) return standing;
  return {
    ...standing,
    team: standing.team.map((pokemon) => {
      if (readStatPoints(pokemon.statPoints) || !Object.hasOwn(published.points, pokemon.id)) return pokemon;
      const statPoints = readStatPoints(published.points[pokemon.id]);
      return statPoints ? { ...pokemon, statPoints, spreadSource: published.source } : pokemon;
    }),
  };
}

export function tournamentPlayerKey(value) {
  return String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}
