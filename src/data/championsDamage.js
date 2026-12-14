import { calculate, calcStat, Field, Generations, Move, Pokemon, toID } from '../vendor/champions-calc.js';
import { spreadStats } from './championsSpreads.js';
import { customNatureOptions } from './defaultChampionsSpread.js';

export const championsDamageGeneration = Generations.get(0);
export const weatherOptions = ['', 'Sun', 'Rain', 'Sand', 'Snow'];
export const terrainOptions = ['', 'Electric', 'Grassy', 'Misty', 'Psychic'];
export const statusOptions = [
  ['', 'None'], ['brn', 'Burned'], ['par', 'Paralyzed'], ['psn', 'Poisoned'],
  ['tox', 'Badly Poisoned'], ['slp', 'Asleep'], ['frz', 'Frozen'],
];
export const defaultBattleModifiers = { status: '', isFireBoost: false, isCrit: false, isHelpingHand: false, isLightScreen: false, isReflect: false };

export function getChampionsDamageStats(baseStats, nature, points) {
  if (!baseStats) return null;
  const custom = customNatureOptions.find(({ name }) => name === nature);
  return Object.fromEntries(spreadStats.map((stat) => {
    const value = calcStat(championsDamageGeneration, stat, baseStats[stat], 31, points[stat], 50, custom ? 'Serious' : nature || 'Serious');
    return [stat, custom?.plus === stat ? Math.floor(value * 1.1) : custom?.minus === stat ? Math.floor(value * 0.9) : value];
  }));
}

function makePokemon(config) {
  const custom = customNatureOptions.some(({ name }) => name === config.nature);
  const overrides = custom ? getChampionsDamageStats(config.baseStats, config.nature, config.statPoints) : null;
  const pokemon = new Pokemon(championsDamageGeneration, config.species, {
    ability: config.ability || undefined,
    boosts: config.boosts,
    evs: config.statPoints,
    item: config.item || undefined,
    level: 50,
    nature: custom ? 'Serious' : config.nature || 'Serious',
    status: config.battleModifiers?.status,
  });
  if (!overrides && (config.hpPercent == null || config.hpPercent === 100)) return pokemon;

  // The engine clones its inputs and otherwise loses the custom nature or current HP on those clones.
  const clone = Object.getPrototypeOf(pokemon).clone;
  function patch(target) {
    if (overrides) {
      target.rawStats = { ...target.rawStats, ...overrides };
      target.stats = { ...target.stats, ...overrides };
    }
    target.originalCurHP = Math.max(1, Math.floor(target.maxHP() * (config.hpPercent ?? 100) / 100));
    target.clone = function cloneWithChampionsStats() { return patch(clone.call(this)); };
    return target;
  }
  return patch(pokemon);
}

export function makeChampionsDamageMove(attacker, field, moveName) {
  return new Move(championsDamageGeneration, moveName, {
    ability: attacker.ability || undefined,
    isCrit: attacker.battleModifiers?.isCrit,
    item: attacker.item || undefined,
    ...(field.hits && { hits: field.hits }),
    overrides: {
      ...(toID(moveName) === 'lastrespects' && { basePower: 100 }),
      ...(field.singleTarget && { target: 'any' }),
      ...(field.moveOverrides ?? {}),
    },
    species: attacker.species,
  });
}

export function calculateChampionsDamage(attacker, defender, field, moveName) {
  const attackerPokemon = makePokemon(attacker);
  const defenderPokemon = makePokemon(defender);
  const move = makeChampionsDamageMove(attacker, field, moveName);
  const calculation = calculate(championsDamageGeneration, attackerPokemon, defenderPokemon, move, new Field({
    gameType: 'Doubles', terrain: field.terrain || undefined, weather: field.weather || undefined,
    attackerSide: { isFireBoost: attacker.battleModifiers?.isFireBoost, isHelpingHand: attacker.battleModifiers?.isHelpingHand },
    defenderSide: { isLightScreen: defender.battleModifiers?.isLightScreen, isReflect: defender.battleModifiers?.isReflect },
  }));
  return { calculation, move, maxHp: defenderPokemon.maxHP(), currentHp: defenderPokemon.curHP() };
}

export function getDamageRollTotals(damage) {
  if (typeof damage === 'number') return [damage];
  if (!Array.isArray(damage)) return [];
  if (damage.every((value) => typeof value === 'number')) return damage;

  const rollGroups = damage.map(getDamageRollTotals).filter((values) => values.length);
  if (!rollGroups.length) return [];
  const rollCount = Math.max(...rollGroups.map((values) => values.length));
  return Array.from({ length: rollCount }, (_, index) => rollGroups.reduce((total, values) =>
    total + (values[index] ?? (index === 0 ? Math.min(...values) : Math.max(...values))), 0));
}
