import { toID } from '../vendor/champions-calc.js';
import { calculateChampionsDamage, championsDamageGeneration, getDamageRollTotals, makeChampionsDamageMove } from './championsDamage.js';
import { spreadStats } from './championsSpreads.js';
import { getChampionsBaseStats, maxPerStat, maxPoints, totalPoints } from './championsStatPoints.js';

const spreadTargets = new Set(['allAdjacent', 'allAdjacentFoes']);
const unsupportedMoves = new Set(['beatup', 'fissure', 'guillotine', 'horndrill', 'sheercold', 'counter', 'mirrorcoat', 'metalburst',
  'comeuppance', 'bide', 'present', 'magnitude', 'fling', 'naturalgift', 'endeavor', 'shellsidearm', 'futuresight', 'doomdesire']);
const ignoreSturdyAbilities = new Set(['moldbreaker', 'teravolt', 'turboblaze', 'neutralizinggas']);
const ignoreSturdyMoves = new Set(['sunsteelstrike', 'moongeistbeam', 'photongeyser']);

export const getBenchmarkMove = (name) => championsDamageGeneration.moves.get(toID(name));
export const isBenchmarkMove = (move) => move && move.category !== 'Status' && !unsupportedMoves.has(move.id);
export const isSpreadBenchmarkMove = (move) => spreadTargets.has(move.target);

export function makeBenchmarkCombatant(species, set) {
  const record = championsDamageGeneration.species.get(species?.id);
  if (!record) return null;
  return {
    species: record.name,
    baseStats: getChampionsBaseStats(species),
    statPoints: set.points,
    nature: set.nature,
    ability: species.mega ? species.megaAbility : set.ability,
    item: set.item,
  };
}

export function getBenchmarkHitOptions(attacker, move, { splitDarts = false } = {}) {
  if (move.id === 'dragondarts' && splitDarts) return [1];
  const probe = makeChampionsDamageMove(attacker, {}, move.name);
  const skillLink = toID(attacker.ability) === 'skilllink';
  const loadedDice = toID(attacker.item) === 'loadeddice';
  // The engine stores Population Bomb and Triple Axel as numbers, despite their separate accuracy checks.
  const [min, max] = Array.isArray(move.multihit) ? move.multihit
    : [move.multiaccuracy ? 1 : probe.hits, probe.hits];
  let minimum = min;
  if (skillLink) minimum = max;
  else if (loadedDice) {
    if (move.id === 'populationbomb' || (min === 2 && max === 5)) minimum = 4;
    else if (move.multiaccuracy) minimum = max;
  }
  return Array.from({ length: max - minimum + 1 }, (_, i) => i + minimum);
}

export function resolveBenchmarkHits(mode, attacker, move, field = {}) {
  const options = getBenchmarkHitOptions(attacker, move, field);
  const defaultHits = mode === 'ko' ? options[0] : options.at(-1);
  const hits = options.includes(field.hits) ? field.hits : defaultHits;
  return { options, defaultHits, hits, conditional: hits !== defaultHits };
}

function searchStats(mode, move) {
  if (mode === 'ko') {
    if (move.id === 'foulplay') return [];
    if (move.id === 'finalgambit') return ['hp'];
    if (move.id === 'electroball') return ['spa', 'spe'];
    if (move.id === 'gyroball') return ['atk', 'spe'];
    return [move.overrideOffensiveStat ?? (move.category === 'Physical' ? 'atk' : 'spa')];
  }
  const defense = move.overrideDefensiveStat ?? (move.category === 'Physical' ? 'def' : 'spd');
  if (move.id === 'electroball' || move.id === 'gyroball') return ['hp', defense, 'spe'];
  return ['hp', defense];
}

function damageExtremes(attacker, defender, move, field) {
  const { calculation, currentHp, maxHp } = calculateChampionsDamage(attacker, defender, field, move.name);
  const [min, max] = calculation.range();
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) throw new Error('Damage range unavailable.');
  const item = toID(defender.item);
  const ability = toID(defender.ability);
  const sturdy = ability === 'sturdy' && (item === 'abilityshield'
    || (!ignoreSturdyAbilities.has(toID(attacker.ability)) && !ignoreSturdyMoves.has(move.id)));
  const shield = item === 'focussash' ? 'Focus Sash' : sturdy ? 'Sturdy' : '';
  const damage = calculation.damage;
  const perHit = Array.isArray(damage) && Array.isArray(damage[0]);
  let adjustedMin = min;
  let adjustedMax = max;
  if (shield && currentHp === maxHp) {
    const first = getDamageRollTotals(perHit ? damage[0] : damage);
    const firstMin = Math.min(...first);
    const firstMax = Math.max(...first);
    if (firstMin >= currentHp) adjustedMin -= firstMin - (currentHp - 1);
    if (firstMax >= currentHp) adjustedMax -= firstMax - (currentHp - 1);
  }
  const hitCount = perHit ? damage.length : calculation.move.hits;
  return { min, max, currentHp, maxHp, hitCount, ko: adjustedMin >= currentHp, survive: adjustedMax < currentHp,
    shield: min !== adjustedMin || max !== adjustedMax ? shield : '' };
}

function* allocations(stats, total, points = {}, index = 0) {
  if (index === stats.length) {
    if (total === 0) yield { ...points };
    return;
  }
  for (let value = Math.max(0, total - maxPerStat * (stats.length - index - 1)); value <= Math.min(total, maxPerStat); value++) {
    points[stats[index]] = value;
    yield* allocations(stats, total - value, points, index + 1);
  }
}

export function getDamageBenchmark({ mode, member, opponent, move, field = {} }) {
  if (!member || !opponent || !isBenchmarkMove(move)) return null;
  try {
    const attacker = mode === 'ko' ? member : opponent;
    const splitDarts = move.id === 'dragondarts' && field.splitDarts;
    const { hits, conditional } = resolveBenchmarkHits(mode, attacker, move, field);
    // A two-target Dragon Darts hits the chosen defender once, unlike a focused two-hit use.
    const battle = { ...field, hits, ...(splitDarts && { moveOverrides: { multihit: 1 } }) };
    const relevant = searchStats(mode, move).filter((stat) => spreadStats.includes(stat));
    const evaluate = (config) => mode === 'ko' ? damageExtremes(config, opponent, move, battle) : damageExtremes(opponent, config, move, battle);
    const current = evaluate(member);
    const fixedPoints = totalPoints(member.statPoints) - relevant.reduce((sum, stat) => sum + member.statPoints[stat], 0);
    const meetsGoal = (damage) => mode === 'ko' ? damage.ko : damage.survive;
    for (let total = 0; total <= Math.min(maxPoints, maxPerStat * relevant.length); total++) {
      let best;
      for (const points of allocations(relevant, total)) {
        const damage = evaluate({ ...member, statPoints: { ...member.statPoints, ...points } });
        if (!meetsGoal(damage)) continue;
        const changes = relevant.reduce((sum, stat) => sum + Math.abs(points[stat] - member.statPoints[stat]), 0);
        if (!best || changes < best.changes) best = { points, damage, changes };
      }
      if (best) return { current, hits, conditional, target: { ...best, total, toFree: Math.max(0, fixedPoints + total - maxPoints) } };
    }
    return { current, hits, conditional, target: null };
  } catch {
    return { error: 'This move could not be evaluated with the selected sets.' };
  }
}
