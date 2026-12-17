import { calcStat, Generations, toID } from '../vendor/champions-calc.js';
import { CHAMPIONS_STAT_MODIFIER } from '../utils/championStats.js';
import { getObservedSpread, spreadSpeciesId } from './championsSpreads.js';

const champions = Generations.get(0);

export function commonSpeedProfile(report, pokemon, apiName) {
  const sample = [pokemon.id, apiName, pokemon.name].filter(Boolean)
    .map((id) => report?.species?.[spreadSpeciesId(id)]).find(Boolean);
  const observed = sample ? null : getObservedSpread(report?.reference, pokemon, [apiName]);
  const [points, natureId, , sampleCount] = sample ?? [observed?.points?.[5], observed?.nature];
  if (!Number.isInteger(points) || points < 0 || points > 32) return null;
  const nature = champions.natures.get(toID(natureId));
  const source = sample ? `${sampleCount} tournament spreads` : observed?.source?.type === 'community' ? 'Shared spread'
    : observed?.source?.type === 'showdown' ? 'Showdown spread' : observed?.inferredMega ? 'Inferred Mega spread' : 'Ranked spread';
  return {
    key: 'common',
    points,
    nature: nature?.name ?? 'Serious',
    label: `${points} Speed SP${!nature ? ' / neutral assumed' : nature.plus === 'spe' ? ' / +Spe' : nature.minus === 'spe' ? ' / -Spe' : ''}`,
    source: [source, observed?.source?.month].filter(Boolean).join(' / '),
  };
}

export function championsTierSpeed(baseSpeed, { points, nature }) {
  return calcStat(champions, 'spe', baseSpeed + CHAMPIONS_STAT_MODIFIER, 31, points, 50, nature);
}
