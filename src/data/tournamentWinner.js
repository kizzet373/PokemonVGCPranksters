export function firstPlacedStanding(standings) {
  return standings?.find((standing) => standing.placing === 1)
    ?? standings?.reduce((best, standing) => Number.isFinite(standing.placing) && (!best || standing.placing < best.placing)
      ? standing : best, undefined);
}
