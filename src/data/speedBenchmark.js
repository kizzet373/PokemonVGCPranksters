import { calcStat, Generations, toID } from '../vendor/champions-calc.js';
import { getObservedSpread } from './championsSpreads.js';
import { defaultChampionsSpread } from './defaultChampionsSpread.js';
import { generation, getChampionsBaseStats, maxPerStat, maxPoints, natures, totalPoints } from './teamBuilder.js';

const champions = Generations.get(0);
const halfSpeedItems = new Set(['ironball', 'machobrace', 'poweranklet', 'powerband', 'powerbelt', 'powerbracer', 'powerlens', 'powerweight']);
const abilityEffects = new Map(Object.entries({
  chlorophyll: [2, 'in sun'], sandrush: [2, 'in sand'], slushrush: [2, 'in snow'],
  swiftswim: [2, 'in rain'], surgesurfer: [2, 'in Electric Terrain'], unburden: [2, 'after item loss'],
  quickfeet: [1.5, 'with status'], slowstart: [0.5, 'during Slow Start'],
  protosynthesis: [1.5, 'if Speed is boosted'], quarkdrive: [1.5, 'if Speed is boosted'],
}));
const order = (mine, theirs, trickRoom) => mine === theirs ? 0 : (mine > theirs) !== Boolean(trickRoom) ? 1 : -1;

export const speedAbilityEffect = (ability) => abilityEffects.get(toID(ability));

export function speedItemMultiplier(item, speciesId) {
  const id = toID(item);
  if (id === 'choicescarf') return 1.5;
  if (halfSpeedItems.has(id)) return 0.5;
  return id === 'quickpowder' && speciesId === 'ditto' ? 2 : 1;
}

export function effectiveSpeed(rawSpeed, { stage = 0, tailwind = false, paralyzed = false, item = '', speciesId,
  ability = '', abilityActive = false } = {}) {
  const staged = Math.floor(stage >= 0 ? rawSpeed * (2 + stage) / 2 : rawSpeed * 2 / (2 - stage));
  const abilityId = toID(ability);
  const quickFeetActive = abilityId === 'quickfeet' && (abilityActive || paralyzed);
  const itemModifier = abilityId === 'unburden' && abilityActive ? 1 : speedItemMultiplier(item, speciesId);
  const abilityModifier = (abilityActive || quickFeetActive) ? speedAbilityEffect(ability)?.[0] ?? 1 : 1;
  // Apply staged Speed first, then round the combined modifiers with exact halves rounded down.
  const modified = Math.ceil(staged * itemModifier * abilityModifier * (tailwind ? 2 : 1) - 0.5);
  return Math.max(1, paralyzed && !quickFeetActive ? Math.floor(modified / 2) : modified);
}

export function makeOpponentSpeedSet(catalog, species) {
  const baseStats = getChampionsBaseStats(species);
  if (!Number.isFinite(baseStats?.spe)) return null;
  const set = species.report?.topSets?.[0];
  const item = generation.items.get(toID(set?.item))?.name ?? set?.item ?? species.mega?.item ?? '';
  const ability = species.mega ? species.megaAbility : generation.abilities.get(toID(set?.ability))?.name ?? set?.ability ?? '';
  const observed = getObservedSpread(catalog.spreads, species.report ?? species, [species.id]);
  const fallback = defaultChampionsSpread(baseStats, (set?.attacks ?? [])
    .filter((move) => champions.moves.get(toID(move))?.category === 'Status').length, toID(item));
  const observedNature = natures.find((nature) => toID(nature.name) === toID(observed?.nature));
  return {
    species, item, ability,
    nature: observedNature?.name ?? fallback.nature,
    points: observed?.points?.[5] ?? fallback.statPoints.spe,
  };
}

function speedAt(baseSpeed, nature, points, modifiers) {
  return effectiveSpeed(calcStat(champions, 'spe', baseSpeed, 31, points, 50, nature || 'Serious'), modifiers);
}

export function getSpeedBenchmark(member, species, opponent, scenario = {}) {
  const yourBase = getChampionsBaseStats(species)?.spe;
  const theirBase = getChampionsBaseStats(opponent?.species)?.spe;
  if (!Number.isFinite(yourBase) || !Number.isFinite(theirBase)) return null;
  const myPoints = member.points.spe;
  const yourModifiers = { ability: species.mega ? species.megaAbility : member.ability, speciesId: species.id,
    item: member.item, ...scenario.yours };
  const theirModifiers = { ability: opponent.ability, speciesId: opponent.species.id, item: opponent.item, ...scenario.theirs };
  const theirs = speedAt(theirBase, opponent.nature, opponent.points, theirModifiers);
  const mine = speedAt(yourBase, member.nature, myPoints, yourModifiers);
  const yourOrder = (speed) => order(speed, theirs, scenario.trickRoom);
  let target = null;
  const ties = [];
  for (let i = 0; i <= maxPerStat; i++) {
    const points = scenario.trickRoom ? maxPerStat - i : i;
    const comparison = yourOrder(speedAt(yourBase, member.nature, points, yourModifiers));
    if (comparison === 1 && target == null) target = points;
    if (comparison === 0) ties.push(points);
  }
  const change = target == null ? 0 : scenario.trickRoom ? Math.min(0, target - myPoints) : Math.max(0, target - myPoints);
  return { mine, theirs, order: yourOrder(mine), target, change, ties, toFree: Math.max(0, totalPoints(member.points) + change - maxPoints) };
}
