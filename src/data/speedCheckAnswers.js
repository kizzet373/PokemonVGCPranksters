export function checkSpeedAnswer(racers, selection) {
  if (!racers?.length) return null;
  if (selection[0] === 'tie') {
    return racers.length === 2 && racers[0].result.total === racers[1].result.total;
  }
  if (selection.length !== (racers.length === 2 ? 1 : racers.length)) return null;
  if (racers.length === 2 && racers[0].result.total === racers[1].result.total) return false;
  return selection.every((id, index) => id === racers[index].id);
}
