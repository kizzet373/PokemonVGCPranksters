import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Calculator, ChevronDown, ChevronRight, X } from 'lucide-react';
import {
  calculate,
  Field,
  Generations,
  Move as CalcMove,
  Pokemon as CalcPokemon,
  calcStat,
  toID,
} from '../../vendor/champions-calc';
import { defaultMetaScope } from '../../data/metaScopes';
import { getLearnsetMoveIds } from '../../data/championsLearnsets';
import { rankCalcMoveOptions } from '../../data/calcMoveOptions';
import { getObservedSpread, spreadStats } from '../../data/championsSpreads';
import { customNatureOptions, defaultChampionsSpread, emptyStatPoints } from '../../data/defaultChampionsSpread';
import { readSetTransfer, readTransferScope, resolveTransferredSpread, resolveTransferScope, resolveTransferSpecies, spreadOriginLabels, transferSpreadEntry } from '../../data/setTransfer';
import { loadChampionsSpreads, loadRawDocument, loadUsageIndex, loadUsageReport } from '../../data/reportDataClient';
import { RankPill } from '../common/RankPill';
import { ChampionsDescription } from '../common/ChampionsDescription';
import { NativeDialog } from '../common/NativeDialog';
import { SpreadOrigin } from '../common/SetTransferActions';
import { getPokemonSprite, getTypeIcon } from '../../utils/assets';
import { getAdjustedCalcStats } from '../../utils/championStats';
import { formatPascalCase } from '../../utils/format';
import { NameWithSprite } from '../common/NameWithSprite';
import { useViewParams } from '../../hooks/useViewParams';

const GEN = 0;
const CHAMPIONS_LEVEL = 50;
const CHAMPIONS_GAME_TYPE = 'Doubles';
const CHAMPIONS_MAX_STAT_POINTS = 32;
const CHAMPIONS_TOTAL_STAT_POINTS = 66;
const LAST_RESPECTS_REPORTING_BASE_POWER = 100;
const generation = Generations.get(GEN);
const stats = spreadStats;
const boostStats = ['atk', 'def', 'spa', 'spd', 'spe'];
const statLabels = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};
const weatherOptions = ['', 'Sun', 'Rain', 'Sand', 'Snow'];
const terrainOptions = ['', 'Electric', 'Grassy', 'Misty', 'Psychic'];
const statusOptions = [
  ['', 'None'], ['brn', 'Burned'], ['par', 'Paralyzed'], ['psn', 'Poisoned'],
  ['tox', 'Badly Poisoned'], ['slp', 'Asleep'], ['frz', 'Frozen'],
];
const matchupCategories = {
  immune: 'Immune',
  extremeResist: 'Extreme Resist',
  resist: 'Resist',
  neutral: 'Neutral',
  super: 'Super Effective',
  extremeSuper: 'Extremely Effective',
};
const typeEffectivenessChart = {
  Normal: { Rock: 0.5, Ghost: 0, Steel: 0.5 },
  Fire: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5, Dragon: 0.5, Steel: 2 },
  Water: { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
  Electric: { Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5 },
  Grass: { Fire: 0.5, Water: 2, Grass: 0.5, Poison: 0.5, Ground: 2, Flying: 0.5, Bug: 0.5, Rock: 2, Dragon: 0.5, Steel: 0.5 },
  Ice: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2, Dragon: 2, Steel: 0.5 },
  Fighting: { Normal: 2, Ice: 2, Poison: 0.5, Flying: 0.5, Psychic: 0.5, Bug: 0.5, Rock: 2, Ghost: 0, Dark: 2, Steel: 2, Fairy: 0.5 },
  Poison: { Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0, Fairy: 2 },
  Ground: { Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5, Rock: 2, Steel: 2 },
  Flying: { Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5 },
  Psychic: { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
  Bug: { Fire: 0.5, Grass: 2, Fighting: 0.5, Poison: 0.5, Flying: 0.5, Psychic: 2, Ghost: 0.5, Dark: 2, Steel: 0.5, Fairy: 0.5 },
  Rock: { Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2, Steel: 0.5 },
  Ghost: { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
  Dragon: { Dragon: 2, Steel: 0.5, Fairy: 0 },
  Dark: { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
  Steel: { Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5, Fairy: 2 },
  Fairy: { Fire: 0.5, Fighting: 2, Poison: 0.5, Dragon: 2, Dark: 2, Steel: 0.5 },
};

let recentPokemonUsageStats = null;
let pokemonUsageStats = null;
let recentPokemonEntries = [];
let recentPokemonById = new Map();
let pokemonStatsEntries = [];
let speciesOptions = [];
let championsLearnsets;
let championsSpreads;
let itemOptions = [];
const natureOptions = [...generation.natures, ...customNatureOptions].sort((a, b) => a.name.localeCompare(b.name));

let speciesById = new Map();
let moveById = new Map();
let itemById = new Map();
const natureByName = new Map(natureOptions.map((nature) => [nature.name, nature]));
const natureById = new Map(natureOptions.map((nature) => [toID(nature.name), nature.name]));
const customNatureNames = new Set(customNatureOptions.map((nature) => nature.name));
const natureNames = natureOptions.map((nature) => nature.name);
const statPointOptions = Array.from({ length: CHAMPIONS_MAX_STAT_POINTS + 1 }, (_, index) => index);
const statStageOptions = Array.from({ length: 13 }, (_, index) => index - 6);
let rankedMovesBySpecies = {};

function initializeDamageCalcData({
  fullPokemonUsageStats,
  recentPokemonStats,
  pokemonStatsData,
  moveUsage,
  learnsets,
  spreads,
}) {
  recentPokemonUsageStats = recentPokemonStats;
  championsLearnsets = learnsets;
  championsSpreads = spreads;
  pokemonUsageStats = fullPokemonUsageStats ?? recentPokemonUsageStats;
  recentPokemonEntries = recentPokemonUsageStats?.pokemon ?? [];
  recentPokemonById = new Map(recentPokemonEntries.map((pokemon) => [toID(pokemon.id ?? pokemon.name), pokemon]));
  pokemonStatsEntries = pokemonStatsData.pokemon ?? [];
  rankedMovesBySpecies = moveUsage;
  speciesOptions = uniqueSpeciesOptions([
    ...pokemonStatsEntries.map((pokemon) => makeSiteSpeciesOption(pokemon)),
    ...(recentPokemonUsageStats?.pokemon ?? []).map((pokemon) => makeSiteSpeciesOption(pokemon)),
    ...(pokemonUsageStats?.pokemon ?? []).map((pokemon) => makeSiteSpeciesOption(pokemon)),
  ])
    .filter((species) => species.calcName)
    .sort((a, b) => {
      const usageDifference = getPokemonUsageCountForAliases(b.usageAliases) - getPokemonUsageCountForAliases(a.usageAliases);

      if (usageDifference !== 0) {
        return usageDifference;
      }

      return a.name.localeCompare(b.name);
    });

  itemOptions = [...generation.items]
    .filter((item) => !item.isNonstandard)
    .sort((a, b) => a.name.localeCompare(b.name));
  speciesById = buildSpeciesLookup(speciesOptions);
  moveById = new Map(championsLearnsets.moves
    .map((id) => generation.moves.get(id))
    .filter(Boolean)
    .map((move) => [move.id, move]));
  itemById = new Map(itemOptions.map((item) => [item.id, item]));
}

async function loadDamageCalcData() {
  const usageIndex = await loadUsageIndex();
  const defaultScope = defaultMetaScope(usageIndex.scopes);
  const fullScope = usageIndex.scopes.find((scope) => scope.id === 'full') ?? defaultScope;
  const [
    fullPokemonUsageStats,
    recentPokemonStats,
    pokemonStatsData,
    moveUsage,
    learnsets,
    spreads,
  ] = await Promise.all([
    loadUsageReport(fullScope, 'pokemon', { separateMegas: true }),
    loadUsageReport(defaultScope, 'pokemon', { separateMegas: true }),
    loadRawDocument('pokemon_stats'),
    loadRawDocument('calc_move_usage').catch(() => null),
    loadRawDocument('champions_learnsets'),
    loadChampionsSpreads(defaultScope).catch(() => null),
  ]);

  initializeDamageCalcData({
    fullPokemonUsageStats,
    recentPokemonStats,
    pokemonStatsData,
    moveUsage: moveUsage?.scopeId === defaultScope.id ? moveUsage.species : {},
    learnsets,
    spreads,
  });
  return usageIndex.scopes;
}

const defaultIvs = Object.fromEntries(stats.map((stat) => [stat, 31]));
const defaultBoosts = Object.fromEntries(boostStats.map((stat) => [stat, 0]));
const defaultBattleModifiers = {
  status: '',
  isFireBoost: false,
  isCrit: false,
  isHelpingHand: false,
  isLightScreen: false,
  isReflect: false,
};
const battleToggles = [
  ['isFireBoost', 'Fire Boost'],
  ['isHelpingHand', 'Helping Hand'],
  ['isCrit', 'Critical Hit'],
  ['isReflect', 'Reflect'],
  ['isLightScreen', 'Light Screen'],
];

function clampNumber(value, min, max) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return min;
  }

  return Math.max(min, Math.min(max, Math.round(number)));
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function uniqueSpeciesOptions(options) {
  const seen = new Set();

  return options.filter((option) => {
    const key = option.calcName ? toID(option.calcName) : toID(option.name);

    if (!key || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function formatSitePokemonName(value) {
  return String(value ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word
      .split('-')
      .map((part, index) => {
        if (!part) {
          return part;
        }

        if (index > 0 && part.length === 1) {
          return part.toLowerCase();
        }

        return `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`;
      })
      .join('-'))
    .join(' ');
}

function getCalcSpeciesCandidateNames(pokemon) {
  const pokemonId = pokemon?.id ?? '';
  const pokeApiName = pokemon?.pokeApiName ?? '';
  const pokeApiCandidates = [
    pokemonId,
    pokeApiName,
    pokeApiName.replace(/-breed$/i, ''),
    pokeApiName.replace(/-female$/i, '-f'),
    pokeApiName.replace(/-male$/i, ''),
    pokeApiName.replace(/-family-of-four$/i, ''),
    pokeApiName.replace(/-zero$/i, ''),
    pokeApiName.replace(/-disguised$/i, ''),
    pokeApiName.replace(/-average$/i, ''),
    pokeApiName.replace(/-full-belly$/i, ''),
    pokeApiName.replace(/-midday$/i, ''),
  ];

  return uniqueValues([...pokeApiCandidates, pokemon?.name]);
}

function getSpriteIdForPokemon(pokemon, displayName, calcSpecies) {
  const candidates = uniqueValues([
    ...getCalcSpeciesCandidateNames(pokemon),
    pokemon?.id,
    pokemon?.name,
    pokemon?.id?.replace(/-mega(?:-[a-z])?$/i, ''),
    pokemon?.name?.replace(/-mega(?:-[a-z])?$/i, ''),
    displayName,
    displayName?.replace(/-mega(?:-[a-z])?$/i, ''),
    calcSpecies?.name,
    calcSpecies?.id,
  ]);

  return candidates.find((candidate) => getPokemonSprite(candidate)) ?? pokemon?.name ?? displayName;
}

function getCalcSpeciesForPokemon(pokemon) {
  for (const candidate of getCalcSpeciesCandidateNames(pokemon)) {
    const species = generation.species.get(toID(candidate));

    if (species && !species.isNonstandard) {
      return species;
    }
  }

  return null;
}

function toCalcBaseStats(baseStats = {}) {
  return {
    hp: baseStats.hp ?? 0,
    atk: baseStats.attack ?? baseStats.atk ?? 0,
    def: baseStats.defense ?? baseStats.def ?? 0,
    spa: baseStats.specialAttack ?? baseStats.spa ?? 0,
    spd: baseStats.specialDefense ?? baseStats.spd ?? 0,
    spe: baseStats.speed ?? baseStats.spe ?? 0,
  };
}

function makeSiteSpeciesOption(pokemon) {
  const calcSpecies = getCalcSpeciesForPokemon(pokemon);
  const name = formatSitePokemonName(pokemon?.name ?? calcSpecies?.name);
  const calcCandidateIds = getCalcSpeciesCandidateNames(pokemon).map((candidate) => toID(candidate));
  const usageAliases = uniqueValues([
    ...calcCandidateIds,
    calcSpecies?.id,
    pokemon?.id && toID(pokemon.id),
    pokemon?.name && toID(pokemon.name),
    toID(name),
  ]);
  const lookupKeys = uniqueValues([
    name,
    pokemon?.id,
    pokemon?.name,
    pokemon?.pokeApiName,
    calcSpecies?.name,
    calcSpecies?.id,
    ...usageAliases,
  ]);
  const types = (pokemon?.typing?.length ? pokemon.typing : calcSpecies?.types ?? [])
    .map((type) => formatPascalCase(type));

  return {
    id: usageAliases[0],
    name,
    calcName: calcSpecies?.name ?? '',
    baseStats: calcSpecies?.baseStats ?? toCalcBaseStats(pokemon?.baseStats),
    abilities: calcSpecies?.abilities ?? {},
    lookupKeys,
    pokemonStats: pokemon,
    spriteId: getSpriteIdForPokemon(pokemon, name, calcSpecies),
    types,
    usageAliases,
  };
}

function buildSpeciesLookup(options) {
  const lookup = new Map();

  for (const species of options) {
    for (const key of species.lookupKeys) {
      if (key && !lookup.has(key)) {
        lookup.set(key, species);
      }
    }
  }

  return lookup;
}

function getSpeciesRecord(name) {
  return speciesById.get(name) ?? speciesById.get(toID(name));
}

function getMoveRecord(name) {
  return moveById.get(toID(name));
}

function getItemRecord(name) {
  return itemById.get(toID(name));
}

function getPokemonUsageRecordForAliases(aliases) {
  for (const alias of aliases) {
    const record = recentPokemonById.get(alias);

    if (record) {
      return record;
    }
  }

  return null;
}

function getPokemonUsageCountForAliases(aliases) {
  return getPokemonUsageRecordForAliases(aliases)?.count ?? 0;
}

function getPokemonUsageRecord(name) {
  const species = getSpeciesRecord(name);
  const aliases = species?.usageAliases ?? [toID(name)];

  return getPokemonUsageRecordForAliases(aliases);
}

function getBaseAbilitiesForSpecies(name) {
  const species = getSpeciesRecord(name);
  const pokemonStats = species?.pokemonStats;

  if (!species && !pokemonStats) {
    return [];
  }

  const calcAbilities = Object.values(species?.abilities ?? {}).filter(Boolean);
  const statsAbilities = pokemonStats?.abilities?.map((ability) => formatPascalCase(ability.name)) ?? [];

  return [...new Map([...calcAbilities, ...statsAbilities].map((ability) => [
    toID(ability), generation.abilities.get(toID(ability))?.name,
  ])).values()].filter(Boolean);
}

function getAbilityUsageForSpecies(speciesName, abilityName) {
  const abilityId = toID(abilityName);
  const abilityUsage = getPokemonUsageRecord(speciesName)?.topAbilities?.find((ability) => toID(ability.ability) === abilityId);

  return abilityUsage?.count ?? 0;
}

function getAbilitiesForSpecies(name) {
  const usageRecord = getPokemonUsageRecord(name);
  const baseAbilities = getBaseAbilitiesForSpecies(name);
  const usageAbilities = usageRecord?.topAbilities
    ?.map((ability) => {
      const abilityId = toID(ability.ability);
      return baseAbilities.find((baseAbility) => toID(baseAbility) === abilityId) ?? formatPascalCase(ability.ability);
    }) ?? [];
  const legalUsageAbilities = usageAbilities.filter((ability) => (
    usageRecord?.megaStone || baseAbilities.some((baseAbility) => toID(baseAbility) === toID(ability))
  ));

  const availableAbilities = usageRecord?.megaStone && legalUsageAbilities.length
    ? legalUsageAbilities
    : [...legalUsageAbilities, ...baseAbilities];

  const sortedAbilities = [...new Set(availableAbilities)].sort((a, b) => {
    const usageDifference = getAbilityUsageForSpecies(name, b) - getAbilityUsageForSpecies(name, a);

    if (usageDifference !== 0) {
      return usageDifference;
    }

    return a.localeCompare(b);
  });

  return ['', ...sortedAbilities];
}

function getItemUsageForSpecies(speciesName, itemName) {
  const itemId = toID(itemName);
  const itemUsage = getPokemonUsageRecord(speciesName)?.topItems?.find((item) => toID(item.item) === itemId);

  return itemUsage?.count ?? 0;
}

function getItemOptionsForSpecies(name) {
  const usageItems = getPokemonUsageRecord(name)?.topItems
    ?.map((item) => getCanonicalItemName(item.item))
    .filter((item) => item && itemById.has(toID(item))) ?? [];
  const sortedItems = [...new Set([...usageItems, ...itemOptions.map((item) => item.name)])].sort((a, b) => {
    const usageDifference = getItemUsageForSpecies(name, b) - getItemUsageForSpecies(name, a);

    if (usageDifference !== 0) {
      return usageDifference;
    }

    return a.localeCompare(b);
  });

  return ['', ...sortedItems];
}

function getMoveOptionsForSpecies(name) {
  const species = getSpeciesRecord(name);
  const rankedIds = rankedMovesBySpecies[toID(species?.calcName)]
    ?? species?.usageAliases.map((id) => rankedMovesBySpecies[id]).find(Boolean);

  return rankCalcMoveOptions(getLearnableMoves(name), rankedIds);
}

function getLearnableMoves(name) {
  const species = getSpeciesRecord(name);
  if (!species) return [];

  return getLearnsetMoveIds(championsLearnsets, species.calcName).map((id) => moveById.get(id)).filter(Boolean);
}

function getCanonicalMoveName(name) {
  return getMoveRecord(name)?.name ?? formatPascalCase(name);
}

function getMoveDisplayName(name) {
  const canonicalName = getCanonicalMoveName(name);

  return toID(canonicalName) === 'lastrespects' ? 'Last Respects (1 death)' : canonicalName;
}

function getCanonicalItemName(name) {
  if (!name) {
    return '';
  }

  return getItemRecord(name)?.name ?? formatPascalCase(name);
}

function getCanonicalAbilityName(speciesName, abilityName) {
  if (!abilityName) {
    return '';
  }

  const abilityId = toID(abilityName);
  const matchingAbility = getBaseAbilitiesForSpecies(speciesName).find((ability) => toID(ability) === abilityId);

  return matchingAbility ?? formatPascalCase(abilityName);
}

function getDefaultSpreadForSpecies(speciesName, moves, itemName = '') {
  return defaultChampionsSpread(getSpeciesRecord(speciesName)?.baseStats,
    moves.filter((move) => getMoveRecord(move)?.category === 'Status').length, toID(itemName));
}

function makePokemonConfigFromUsage(pokemon) {
  const speciesRecord = getSpeciesRecord(pokemon?.id ?? pokemon?.name);
  const species = speciesRecord?.name ?? formatSitePokemonName(pokemon?.name ?? pokemon?.id);
  const topSet = pokemon?.topSets?.[0];
  const item = getCanonicalItemName(topSet?.item);
  const learnedMovesById = new Map(getLearnableMoves(species).map((move) => [move.id, move.name]));
  const moves = (topSet?.attacks ?? [])
    .map((move) => learnedMovesById.get(toID(move)))
    .filter(Boolean)
    .slice(0, 4);

  while (moves.length < 4) {
    moves.push('');
  }

  const defaultSpread = getDefaultSpreadForSpecies(species, moves, item);
  const observed = getObservedSpread(championsSpreads, pokemon, [speciesRecord?.calcName, ...(speciesRecord?.usageAliases ?? [])]);
  const nature = natureNames.find((name) => name.toLowerCase() === observed?.nature);

  return {
    species,
    ability: getCanonicalAbilityName(species, topSet?.ability) || getBaseAbilitiesForSpecies(species)[0] || '',
    item,
    moves,
    nature: nature ?? defaultSpread.nature,
    statPoints: observed?.points ? Object.fromEntries(stats.map((stat, index) => [stat, observed.points[index]])) : defaultSpread.statPoints,
    boosts: { ...defaultBoosts },
    battleModifiers: { ...defaultBattleModifiers },
  };
}

function makePokemonConfigForSpecies(name) {
  const pokemon = getPokemonUsageRecord(name) ?? { name };

  return makePokemonConfigFromUsage(pokemon);
}

function getDefaultPokemonConfigs() {
  const defaultPokemonConfigs = (recentPokemonUsageStats?.pokemon ?? [])
    .filter((pokemon) => getSpeciesRecord(pokemon.name ?? pokemon.id))
    .slice(0, 2)
    .map((pokemon) => makePokemonConfigFromUsage(pokemon));

  return [
    defaultPokemonConfigs[0] ?? makePokemonConfigForSpecies('Sneasler'),
    defaultPokemonConfigs[1] ?? makePokemonConfigForSpecies('Incineroar'),
  ];
}

function makeTransferredPokemon(transfer, reports) {
  const { species, item, isMega } = resolveTransferSpecies(transfer, getSpeciesRecord, generation);
  if (!species) return null;
  const config = makePokemonConfigFromUsage({ name: species.name });
  const unavailable = [];

  if (transfer.moves) {
    const legalMoves = new Map(getLearnableMoves(species.name).map((move) => [move.id, move.name]));
    config.moves = Array.from({ length: 4 }, (_, index) => legalMoves.get(toID(transfer.moves[index])) ?? '');
    config.item = item && !item.isNonstandard ? item.name : '';
    unavailable.push(...transfer.moves.filter((move, index) => move && !config.moves[index]));
    if (transfer.item && !config.item) unavailable.push(transfer.item);
    const abilities = getAbilitiesForSpecies(species.name);
    const reportedAbility = abilities.find((ability) => toID(ability) === toID(transfer.ability));
    const megaAbility = Object.values(species.abilities)[0];
    config.ability = isMega ? abilities.find((ability) => toID(ability) === toID(megaAbility)) || abilities[1] || '' : reportedAbility ?? '';
    if (!isMega && transfer.ability && !config.ability) unavailable.push(transfer.ability);
  }

  const observed = getObservedSpread(reports, transferSpreadEntry(transfer, species), species.usageAliases);
  const { nature, points, spreadOrigin } = resolveTransferredSpread(transfer, observed,
    getDefaultSpreadForSpecies(species.name, config.moves, config.item), (value) => natureById.get(toID(value)));
  return { ...config, nature, statPoints: points, spreadOrigin, spreadScope: transfer.scope, unavailable };
}

function readSharedPokemon(raw, fallback) {
  if (!raw || raw.length > 2000) return fallback;
  let values;
  try { values = JSON.parse(raw); } catch { return fallback; }
  const species = typeof values?.species === 'string' ? getSpeciesRecord(values.species) : null;
  if (!species) return fallback;

  const config = makePokemonConfigForSpecies(species.name);
  if (values.ability === '' || getAbilitiesForSpecies(config.species).includes(values.ability)) config.ability = values.ability;
  if (values.item === '' || getItemOptionsForSpecies(config.species).includes(values.item)) config.item = values.item;
  if (natureByName.has(values.nature)) config.nature = values.nature;
  if (Array.isArray(values.moves) && values.moves.length === 4) {
    const legalMoves = new Set(getLearnableMoves(config.species).map(({ name }) => name));
    config.moves = values.moves.map((move) => legalMoves.has(move) ? move : '');
  }
  if (values.statPoints && stats.every((stat) => Number.isFinite(values.statPoints[stat]))) {
    const points = normalizeStatPoints(values.statPoints);
    if (getStatPointTotal(points) <= CHAMPIONS_TOTAL_STAT_POINTS) config.statPoints = points;
  }
  if (values.boosts && boostStats.every((stat) => Number.isFinite(values.boosts[stat]))) config.boosts = normalizeBoosts(values.boosts);
  if (values.battleModifiers) {
    for (const key of Object.keys(defaultBattleModifiers)) {
      const value = values.battleModifiers[key];
      if (key === 'status' ? statusOptions.some(([id]) => id === value) : typeof value === 'boolean') {
        config.battleModifiers[key] = value;
      }
    }
  }
  if (Object.hasOwn(spreadOriginLabels, values.spreadOrigin)) config.spreadOrigin = values.spreadOrigin;
  config.spreadScope = readTransferScope(values.spreadScope);
  if (Array.isArray(values.unavailable)) config.unavailable = values.unavailable.filter((value) => typeof value === 'string' && value.length <= 100).slice(0, 6);
  return config;
}

function normalizeStats(values, min, max) {
  return Object.fromEntries(stats.map((stat) => [stat, clampNumber(values[stat], min, max)]));
}

function normalizeStatPoints(values) {
  return normalizeStats(values ?? emptyStatPoints, 0, CHAMPIONS_MAX_STAT_POINTS);
}

function getStatPointTotal(values) {
  return stats.reduce((total, stat) => total + clampNumber(values?.[stat], 0, CHAMPIONS_MAX_STAT_POINTS), 0);
}

function clampStatPointChange(current, stat, value) {
  const currentPoints = normalizeStatPoints(current);
  const remainingForStat = CHAMPIONS_TOTAL_STAT_POINTS - getStatPointTotal(currentPoints) + currentPoints[stat];

  return clampNumber(value, 0, Math.min(CHAMPIONS_MAX_STAT_POINTS, remainingForStat));
}

function normalizeBoosts(values) {
  return Object.fromEntries(boostStats.map((stat) => [stat, clampNumber(values[stat], -6, 6)]));
}

function applyStatStage(statValue, stage) {
  const normalizedStage = clampNumber(stage, -6, 6);

  if (normalizedStage >= 0) {
    return Math.floor((statValue * (2 + normalizedStage)) / 2);
  }

  return Math.floor((statValue * 2) / (2 - normalizedStage));
}

function calcChampionsStat(species, nature, stat, statPoints) {
  const natureRecord = natureByName.get(nature);
  const isCustomNature = customNatureNames.has(nature);
  let baseStat = calcStat(
    GEN,
    stat,
    species.baseStats[stat],
    defaultIvs[stat],
    clampNumber(statPoints?.[stat], 0, CHAMPIONS_MAX_STAT_POINTS),
    CHAMPIONS_LEVEL,
    isCustomNature ? 'Serious' : nature,
  );

  if (isCustomNature && natureRecord?.plus !== natureRecord?.minus) {
    if (natureRecord?.plus === stat) {
      baseStat = Math.floor(baseStat * 1.1);
    } else if (natureRecord?.minus === stat) {
      baseStat = Math.floor(baseStat * 0.9);
    }
  }

  return baseStat;
}

function getChampionsStats(config) {
  const species = getSpeciesRecord(config.species);

  if (!species) {
    return null;
  }

  const statPoints = normalizeStatPoints(config.statPoints);

  return Object.fromEntries(stats.map((stat) => [stat, calcChampionsStat(species, config.nature, stat, statPoints)]));
}

function getChampionBaseStatsForConfig(config) {
  const species = getSpeciesRecord(config.species);

  if (!species) {
    return null;
  }

  return getAdjustedCalcStats(species.baseStats);
}

function applyChampionsStats(pokemon, championStats) {
  if (!championStats) {
    return pokemon;
  }

  // @smogon/calc clones Pokemon before calculating, so keep the direct SP stats on clones too.
  const defaultClone = Object.getPrototypeOf(pokemon).clone;

  function patch(target) {
    target.rawStats = { ...target.rawStats, ...championStats };
    target.stats = { ...target.stats, ...championStats };
    target.originalCurHP = championStats.hp;
    target.clone = function cloneWithChampionsStats() {
      return patch(defaultClone.call(this));
    };

    return target;
  }

  return patch(pokemon);
}

function makePokemon(config) {
  const species = getSpeciesRecord(config.species)?.calcName ?? config.species;
  const statPoints = normalizeStatPoints(config.statPoints);
  const nature = customNatureNames.has(config.nature) ? 'Serious' : config.nature || 'Serious';

  const pokemon = new CalcPokemon(GEN, species, {
    ability: config.ability || undefined,
    boosts: normalizeBoosts(config.boosts),
    evs: statPoints,
    item: config.item || undefined,
    ivs: defaultIvs,
    level: CHAMPIONS_LEVEL,
    nature,
    status: getBattleModifiers(config).status,
  });
  return customNatureNames.has(config.nature) ? applyChampionsStats(pokemon, getChampionsStats(config)) : pokemon;
}

function getDamageRollTotals(damage) {
  if (typeof damage === 'number') {
    return [damage];
  }

  if (!Array.isArray(damage)) {
    return [];
  }

  if (damage.every((value) => typeof value === 'number')) {
    return damage;
  }

  const rollGroups = damage
    .map((value) => getDamageRollTotals(value))
    .filter((values) => values.length);

  if (!rollGroups.length) {
    return [];
  }

  const rollCount = Math.max(...rollGroups.map((values) => values.length));

  return Array.from({ length: rollCount }, (_, index) => rollGroups.reduce((total, values) => {
    const fallback = index === 0 ? Math.min(...values) : Math.max(...values);

    return total + (values[index] ?? fallback);
  }, 0));
}

function formatPercentRange(values, maxHp) {
  if (!values.length || !maxHp) {
    return '0%';
  }

  const min = Math.min(...values);
  const max = Math.max(...values);

  if (max <= 0) {
    return '0%';
  }

  const minPercent = ((min / maxHp) * 100).toFixed(1);
  const maxPercent = ((max / maxHp) * 100).toFixed(1);

  return `${minPercent}% - ${maxPercent}%`;
}

function formatHitCount(hitCount) {
  return hitCount <= 1 ? 'OHKO' : `${hitCount}HKO`;
}

function formatKoChance(desc, damageValues, maxHp) {
  if (!damageValues.length || !maxHp) {
    return 'KO chance unavailable';
  }

  const minDamage = Math.min(...damageValues);
  const maxDamage = Math.max(...damageValues);

  if (maxDamage <= 0) {
    return '';
  }

  const calcSummary = desc ? desc.split(' -- ').pop().trim().replace(/\.$/, '') : '';

  if (/damage\s*\[/i.test(calcSummary)) {
    return '';
  }

  if (calcSummary && /(?:OHKO|\d+HKO)/i.test(calcSummary)) {
    return calcSummary;
  }

  const bestCaseHits = Math.max(1, Math.ceil(maxHp / maxDamage));
  const worstCaseHits = minDamage > 0 ? Math.max(1, Math.ceil(maxHp / minDamage)) : bestCaseHits;

  if (bestCaseHits === worstCaseHits) {
    return `guaranteed ${formatHitCount(bestCaseHits)}`;
  }

  return `${formatHitCount(bestCaseHits)} - ${formatHitCount(worstCaseHits)} range`;
}

function isZeroDamageResult(damageValues) {
  return damageValues.length > 0 && Math.max(...damageValues) <= 0;
}

function getTypeMatchupMultiplier(moveType, defenderTypes = []) {
  if (!moveType) {
    return 1;
  }

  return defenderTypes.reduce((multiplier, defenderType) => (
    multiplier * (typeEffectivenessChart[moveType]?.[defenderType] ?? 1)
  ), 1);
}

function getMatchupCategory(multiplier) {
  if (multiplier === 0) {
    return 'immune';
  }

  if (multiplier >= 4) {
    return 'extremeSuper';
  }

  if (multiplier > 1) {
    return 'super';
  }

  if (multiplier > 0 && multiplier < 0.5) {
    return 'extremeResist';
  }

  if (multiplier < 1) {
    return 'resist';
  }

  return 'neutral';
}

function makeEmptyMatchupCounts() {
  return Object.fromEntries(Object.keys(matchupCategories).map((category) => [category, 0]));
}

function countTypeMatchups(matchups) {
  return matchups.reduce((counts, matchup) => {
    counts[matchup.category] += 1;
    return counts;
  }, makeEmptyMatchupCounts());
}

function cleanKoChanceLabel(label) {
  const cleanedLabel = String(label ?? '')
    .replace(/\s+after\s+.*$/i, '')
    .trim();

  return /damage\s*\[/i.test(cleanedLabel) ? '' : cleanedLabel;
}

function formatStatPointSummary(statPoints) {
  const normalized = normalizeStatPoints(statPoints);

  return stats.map((stat) => `${statLabels[stat]} ${normalized[stat]}`).join(' / ');
}

function getAverageDamagePercent(result) {
  if (!result?.damageValues?.length || !result.maxHp) {
    return null;
  }

  const averageDamage = result.damageValues.reduce((total, value) => total + value, 0) / result.damageValues.length;

  return Math.min((averageDamage / result.maxHp) * 100, 100);
}

function getAverageDamagePercentFromRows(rows) {
  const values = rows
    .map((row) => row.averageDamagePercent)
    .filter((value) => Number.isFinite(value));

  if (!values.length) {
    return null;
  }

  return values.reduce((total, value) => total + value, 0) / values.length;
}

function formatAverageDamagePercent(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)}%` : 'No damage calc';
}

function interpolateColor(start, end, amount) {
  const ratio = clampNumber(amount, 0, 1);
  const channel = (index) => Math.round(start[index] + ((end[index] - start[index]) * ratio));

  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

function getAverageDamageColor(value, isInverse = false) {
  const clamped = clampNumber(Number.isFinite(value) ? value : 0, 0, 100);
  const scaledValue = isInverse ? 100 - clamped : clamped;
  const stops = [
    { value: 0, color: [127, 29, 29] },
    { value: 25, color: [249, 115, 22] },
    { value: 50, color: [254, 240, 138] },
    { value: 75, color: [34, 197, 94] },
    { value: 100, color: [103, 232, 249] },
  ];

  for (let index = 1; index < stops.length; index += 1) {
    const previous = stops[index - 1];
    const next = stops[index];

    if (scaledValue <= next.value) {
      return interpolateColor(previous.color, next.color, (scaledValue - previous.value) / (next.value - previous.value));
    }
  }

  return interpolateColor(stops[stops.length - 1].color, stops[stops.length - 1].color, 1);
}

function getAnalysisMoves(config) {
  return (config.moves ?? [])
    .slice(0, 4)
    .map((move) => getMoveRecord(move))
    .filter((move) => move && move.category !== 'Status');
}

function getTopMetaConfigs(limit = 20) {
  return recentPokemonEntries
    .filter((pokemon) => getSpeciesRecord(pokemon.name ?? pokemon.id))
    .slice(0, limit)
    .map((pokemon, index) => ({
      config: makePokemonConfigFromUsage(pokemon),
      rank: pokemon.rank ?? index + 1,
    }));
}

function makeMetaDamageRows(config, field, metaEntries) {
  const moves = (config.moves ?? []).slice(0, 4).filter((move) => getMoveRecord(move)?.category !== 'Status');

  return metaEntries.map(({ config: target, rank }) => {
    const results = moves
      .map((move) => calculateMoveResult(config, target, field, move))
      .filter((result) => !result.error && result.damageValues?.length);
    const bestResult = results.reduce((best, result) => {
      const maxDamage = Math.max(...result.damageValues);

      return !best || maxDamage > best.maxDamage ? { ...result, maxDamage } : best;
    }, null);

    return {
      averageDamagePercent: getAverageDamagePercent(bestResult),
      rank,
      species: target.species,
      item: target.item,
      move: bestResult?.moveName ? getMoveDisplayName(bestResult.moveName) : 'No damaging move',
      moveType: bestResult?.moveType ?? null,
      percentLabel: bestResult?.percentLabel ?? 'No damage calc',
      koChanceLabel: cleanKoChanceLabel(bestResult?.koChanceLabel ?? 'Unavailable'),
    };
  });
}

function makeDefensiveDamageRows(config, field, metaEntries) {
  return metaEntries.map(({ config: attacker, rank }) => {
    const moves = (attacker.moves ?? []).slice(0, 4).filter((move) => getMoveRecord(move)?.category !== 'Status');
    const results = moves
      .map((move) => calculateMoveResult(attacker, config, field, move))
      .filter((result) => !result.error && result.damageValues?.length);
    const bestResult = results.reduce((best, result) => {
      const maxDamage = Math.max(...result.damageValues);

      return !best || maxDamage > best.maxDamage ? { ...result, maxDamage } : best;
    }, null);

    return {
      averageDamagePercent: getAverageDamagePercent(bestResult),
      rank,
      species: attacker.species,
      item: attacker.item,
      move: bestResult?.moveName ? getMoveDisplayName(bestResult.moveName) : 'No damaging move',
      moveType: bestResult?.moveType ?? null,
      percentLabel: bestResult?.percentLabel ?? 'No damage calc',
      koChanceLabel: cleanKoChanceLabel(bestResult?.koChanceLabel ?? 'Unavailable'),
    };
  });
}

function makeOffensiveMetaMatchup(config, metaEntries) {
  const uniqueMoveTypes = uniqueValues(getAnalysisMoves(config).map((move) => move.type));
  const matchups = [];

  for (const type of uniqueMoveTypes) {
    for (const { config: target } of metaEntries) {
      const targetTypes = getSpeciesRecord(target.species)?.types ?? [];
      const multiplier = getTypeMatchupMultiplier(type, targetTypes);

      matchups.push({
        category: getMatchupCategory(multiplier),
        multiplier,
        species: target.species,
        type,
      });
    }
  }

  const counts = countTypeMatchups(matchups);

  return {
    counts,
    uniqueTypes: uniqueMoveTypes,
  };
}

function makeDefensiveMetaMatchup(config, metaEntries) {
  const defenderTypes = getSpeciesRecord(config.species)?.types ?? [];
  const matchups = [];

  for (const { config: attacker } of metaEntries) {
    const moves = getAnalysisMoves(attacker);
    for (const move of moves) {
      const multiplier = getTypeMatchupMultiplier(move.type, defenderTypes);

      matchups.push({
        category: getMatchupCategory(multiplier),
        move: move.name,
        multiplier,
        species: attacker.species,
        type: move.type,
      });
    }
  }

  const counts = countTypeMatchups(matchups);

  return {
    counts,
  };
}

function SelectField({ id, label, onChange, options, value }) {
  return (
    <label className="damage-calc-field" htmlFor={id}>
      <span>{label}</span>
      <select id={id} onChange={(event) => onChange(event.target.value)} value={value}>
        {options.map((option) => (
          <option key={option || 'none'} value={option}>
            {option || 'None'}
          </option>
        ))}
      </select>
    </label>
  );
}

function normalizeSearchOption(option, getOptionLabel, getOptionValue) {
  const value = getOptionValue(option);
  const label = getOptionLabel(option);

  return {
    id: toID(value || label || 'none'),
    label: label || 'None',
    value: value ?? '',
    isPopular: option?.isPopular,
  };
}

function SearchableField({
  allowEmpty = true,
  className = '',
  getOptionLabel = (option) => option || 'None',
  getOptionValue = (option) => option,
  id,
  isLabelHidden = false,
  label,
  onChange,
  options,
  placeholder = 'Type to search',
  style,
  value,
}) {
  const normalizedOptions = useMemo(
    () => options.map((option) => normalizeSearchOption(option, getOptionLabel, getOptionValue)),
    [getOptionLabel, getOptionValue, options],
  );
  const selectedOption = normalizedOptions.find((option) => (
    option.value === value || (option.value && value && toID(option.value) === toID(value))
  ));
  const selectedLabel = selectedOption?.value ? selectedOption.label : '';
  const [inputValue, setInputValue] = useState(selectedLabel || value || '');
  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const fieldClassName = ['damage-calc-search-field', className].filter(Boolean).join(' ');
  const filteredOptions = isFiltering && inputValue.trim()
    ? normalizedOptions.filter((option) => {
      const inputId = toID(inputValue);

      return option.label.toLowerCase().includes(inputValue.trim().toLowerCase()) ||
        toID(option.label).includes(inputId) ||
        toID(option.value).includes(inputId);
    })
    : normalizedOptions;

  useEffect(() => {
    setInputValue(selectedLabel || value || '');
  }, [selectedLabel, value]);

  function findMatchingOption(text) {
    const normalizedText = String(text ?? '').trim();

    if (!normalizedText) {
      return allowEmpty ? normalizedOptions.find((option) => option.value === '') : null;
    }

    if (normalizedText.toLowerCase() === 'none') {
      return normalizedOptions.find((option) => option.value === '') ?? null;
    }

    const textId = toID(normalizedText);

    return normalizedOptions.find((option) => (
      option.label.toLowerCase() === normalizedText.toLowerCase() ||
      toID(option.label) === textId ||
      toID(option.value) === textId
    )) ?? null;
  }

  function handleInputChange(event) {
    const nextValue = event.target.value;
    const matchingOption = findMatchingOption(nextValue);

    setInputValue(nextValue);
    setIsFiltering(true);
    setIsOpen(true);

    if (!nextValue && allowEmpty) {
      onChange('');
      return;
    }

    if (matchingOption) {
      onChange(matchingOption.value);
    }
  }

  function handleBlur() {
    const matchingOption = findMatchingOption(inputValue);

    if (matchingOption) {
      setInputValue(matchingOption.value ? matchingOption.label : '');
      onChange(matchingOption.value);
    } else {
      setInputValue(selectedLabel || value || '');
    }

    setIsOpen(false);
    setIsFiltering(false);
  }

  function handleFocus() {
    setIsOpen(true);
    setIsFiltering(false);
  }

  function handleOptionSelect(option) {
    setInputValue(option.value ? option.label : '');
    onChange(option.value);
    setIsOpen(false);
    setIsFiltering(false);
  }

  return (
    <div className={fieldClassName} style={style}>
      <label className={isLabelHidden ? 'damage-calc-sr-only' : undefined} htmlFor={id}>{label}</label>
      <input
        autoComplete="off"
        id={id}
        onBlur={handleBlur}
        onChange={handleInputChange}
        onClick={handleFocus}
        onFocus={handleFocus}
        placeholder={placeholder}
        role="combobox"
        aria-controls={`${id}-options`}
        aria-expanded={isOpen}
        type="text"
        value={inputValue}
      />
      {isOpen ? (
        <div className="damage-calc-search-options" id={`${id}-options`} role="listbox">
          {filteredOptions.length ? filteredOptions.map((option) => (
            <button
              className={option.isPopular ? 'damage-calc-search-option damage-calc-search-option--popular' : 'damage-calc-search-option'}
              key={`${option.id}-${option.value || 'none'}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handleOptionSelect(option)}
              role="option"
              type="button"
            >
              {option.label}
            </button>
          )) : (
            <span className="damage-calc-search-option damage-calc-search-option--empty">No matches</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

function NatureField({ id, onChange, value }) {
  return (
    <div className="damage-calc-field damage-calc-field--nature">
      <label htmlFor={id}>Nature</label>
      <select id={id} onChange={(event) => onChange(event.target.value)} value={value}>
        {natureNames.map((nature) => (
          <option key={nature} value={nature}>
            {nature}
          </option>
        ))}
      </select>
    </div>
  );
}

function getNatureStatLabelClass(natureRecord, stat) {
  if (natureRecord?.plus === stat) {
    return 'damage-calc-stat-label damage-calc-stat-label--up';
  }

  if (natureRecord?.minus === stat) {
    return 'damage-calc-stat-label damage-calc-stat-label--down';
  }

  return 'damage-calc-stat-label';
}

function ToggleField({ checked, label, onChange }) {
  return (
    <label className="damage-calc-toggle">
      <input checked={checked} onChange={(event) => onChange(event.target.checked)} type="checkbox" />
      <span>{label}</span>
    </label>
  );
}

function TypeIcons({ types }) {
  return (
    <span className="damage-calc-types">
      {types.map((type) => {
        const icon = getTypeIcon(type);

        return icon ? <img alt={type} key={type} src={icon} /> : <span key={type}>{type}</span>;
      })}
    </span>
  );
}

function MoveTypeIcon({ type }) {
  const icon = getTypeIcon(type);

  if (!icon) {
    return <span className="damage-calc-move-type-icon damage-calc-move-type-icon--empty" aria-hidden="true" />;
  }

  return <img className="damage-calc-move-type-icon" src={icon} alt="" title={type} />;
}

function PokemonSearchRow({ config, id, onSpeciesChange }) {
  const species = getSpeciesRecord(config.species);
  const sprite = getPokemonSprite(species?.spriteId ?? species?.id ?? config.species);
  const nameLength = (species?.name ?? config.species).length;

  return (
    <div className="damage-calc-pokemon-search">
      {sprite ? (
        <img alt="" className="damage-calc-pokemon-search__sprite" loading="lazy" src={sprite} />
      ) : (
        <span aria-hidden="true" className="damage-calc-pokemon-search__sprite damage-calc-pokemon-search__sprite--empty" />
      )}
      <SearchableField
        allowEmpty={false}
        className="damage-calc-pokemon-search__name"
        id={id}
        isLabelHidden
        label="Pokemon"
        onChange={onSpeciesChange}
        options={speciesOptions.map((option) => option.name)}
        placeholder="Pokemon"
        style={{ '--pokemon-name-length': nameLength }}
        value={config.species}
      />
      {species?.types?.length ? (
        <div className="damage-calc-type-field">
          <span className="damage-calc-type-names">{species.types.join(' / ')}</span>
          <TypeIcons types={species.types} />
        </div>
      ) : null}
    </div>
  );
}

function StatEditor({ config, id, onNatureChange, onStatChange }) {
  const statPoints = normalizeStatPoints(config.statPoints);
  const statPointTotal = getStatPointTotal(statPoints);
  const statPointTotalId = `${id}-stat-point-total`;
  const natureRecord = natureByName.get(config.nature);
  const championBaseStats = getChampionBaseStatsForConfig(config);
  const championStats = getChampionsStats(config);

  function getStatPointOptions(stat) {
    const remainingForStat = CHAMPIONS_TOTAL_STAT_POINTS - statPointTotal + statPoints[stat];
    const max = Math.min(CHAMPIONS_MAX_STAT_POINTS, remainingForStat);

    return statPointOptions.filter((points) => points <= max);
  }

  return (
    <section className="damage-calc-section damage-calc-stats-section">
      <div className="damage-calc-stats-heading">
        <span className="damage-calc-section__label">Stats</span>
        <SpreadOrigin origin={config.spreadOrigin} scope={config.spreadScope} />
      </div>
      {!!config.unavailable?.length && <p className="set-transfer__warning" role="status">Not available in this calc: {config.unavailable.map((value) => formatPascalCase(value)).join(', ')}.</p>}
      <NatureField
        id={`${id}-nature`}
        onChange={onNatureChange}
        value={config.nature}
      />
      <div className="damage-calc-field damage-calc-stat-total">
        <label htmlFor={statPointTotalId}>Stat Points</label>
        <output id={statPointTotalId}>{statPointTotal} / {CHAMPIONS_TOTAL_STAT_POINTS}</output>
      </div>
      <div className="damage-calc-stat-grid damage-calc-stat-grid--champions">
        <span aria-hidden="true" />
        <span>Champions Stat</span>
        <span>Stat Points</span>
        <span>Stat Stage</span>
        <span>Total</span>
        {stats.map((stat) => (
          <React.Fragment key={stat}>
            <strong className={getNatureStatLabelClass(natureRecord, stat)}>{statLabels[stat]}</strong>
            <span className="damage-calc-stat-value">{championBaseStats?.[stat] ?? '-'}</span>
            <select
              aria-label={`${statLabels[stat]} stat points`}
              onChange={(event) => onStatChange('statPoints', stat, event.target.value)}
              value={statPoints[stat]}
            >
              {getStatPointOptions(stat).map((points) => (
                <option key={points} value={points}>
                  {points}
                </option>
              ))}
            </select>
            {stat === 'hp' ? (
              <span aria-hidden="true" />
            ) : (
              <select
                aria-label={`${statLabels[stat]} stat stage`}
                onChange={(event) => onStatChange('boosts', stat, clampNumber(event.target.value, -6, 6))}
                value={config.boosts[stat]}
              >
                {statStageOptions.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage > 0 ? `+${stage}` : stage}
                  </option>
                ))}
              </select>
            )}
            <span className="damage-calc-stat-value damage-calc-stat-value--total">
              {championStats
                ? stat === 'hp'
                  ? championStats[stat]
                  : applyStatStage(championStats[stat], config.boosts[stat])
                : '-'}
            </span>
          </React.Fragment>
        ))}
      </div>
    </section>
  );
}

function BattleModifiersEditor({ config, id, onChange }) {
  const modifiers = getBattleModifiers(config);
  const activeStatus = modifiers.status && statusOptions.find(([value]) => value === modifiers.status)?.[1];
  const activeEffects = [activeStatus, ...battleToggles.flatMap(([key, label]) => modifiers[key] ? [label] : [])].filter(Boolean);

  return (
    <details className="damage-calc-battle-section">
      <summary>
        <span className="damage-calc-section__label">Battle</span>
        {activeEffects.length > 0 && <span className="damage-calc-battle-section__effects">
          {activeEffects.join(' \u00b7 ')}
        </span>}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="damage-calc-section damage-calc-battle-section__controls">
        <label className="damage-calc-field" htmlFor={`${id}-status`}>
          <span>Status</span>
          <select id={`${id}-status`} value={modifiers.status} onChange={(event) => onChange('status', event.target.value)}>
            {statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="damage-calc-toggle-grid">
          {battleToggles.map(([key, label]) => <ToggleField key={key} checked={modifiers[key]} label={label} onChange={(value) => onChange(key, value)} />)}
        </div>
      </div>
    </details>
  );
}

function MoveDamageControl({ id, index, moveOptionsForSpecies, onMoveChange, result, value }) {
  const totalClassName = result.isTopDamage
    ? 'damage-calc-move-total__text damage-calc-move-total__text--best'
    : 'damage-calc-move-total__text';
  const isStatusMove = result.category === 'Status';
  const selectedMove = getMoveRecord(value || result.moveName);
  const moveType = result.moveType ?? selectedMove?.type;

  return (
    <div className="damage-calc-move-slot">
      <div className="damage-calc-move-picker damage-calc-move-picker--description">
        <MoveTypeIcon type={moveType} />
        <SearchableField
          className="damage-calc-move-search"
          getOptionLabel={(move) => getMoveDisplayName(move.name)}
          getOptionValue={(move) => move.name}
          id={`${id}-move-${index + 1}`}
          isLabelHidden
          label={`Move ${index + 1}`}
          onChange={(nextValue) => onMoveChange(index, nextValue)}
          options={moveOptionsForSpecies}
          placeholder="Choose a move"
          value={value}
        />
        <ChampionsDescription kind="moves" name={value} label={value ? getCanonicalMoveName(value) : undefined} />
      </div>
      <div className="damage-calc-move-total">
        {result.error ? (
          <span className="damage-calc-move-total__error">{result.error}</span>
        ) : isStatusMove ? (
          <span aria-hidden="true" className="damage-calc-move-total__text damage-calc-move-total__text--empty">
            <span>&nbsp;</span>
            <span className="damage-calc-move-total__ko">&nbsp;</span>
          </span>
        ) : (
          <span className={totalClassName}>
            <span>{result.percentLabel}</span>
            {result.koChanceLabel ? <span className="damage-calc-move-total__ko">({result.koChanceLabel})</span> : null}
          </span>
        )}
      </div>
    </div>
  );
}

function MovesetEditor({ config, field, id, moveOptionsForSpecies, onMoveChange, opponent }) {
  const results = useMemo(
    () => (config.moves ?? []).slice(0, 4).map((move) => calculateMoveResult(config, opponent, field, move)),
    [config, field, opponent],
  );
  const highestDamage = Math.max(
    ...results
      .filter((result) => !result.error && result.damageValues?.length)
      .map((result) => Math.max(...result.damageValues)),
  );

  return (
    <section className="damage-calc-section damage-calc-moveset">
      <span className="damage-calc-moveset__label">Moves</span>
      {Array.from({ length: 4 }, (_, index) => (
        <MoveDamageControl
          id={id}
          key={`${id}-move-${index + 1}`}
          index={index}
          moveOptionsForSpecies={moveOptionsForSpecies}
          onMoveChange={onMoveChange}
          result={{
            ...(results[index] ?? { error: 'Choose a move.', moveName: config.moves?.[index] }),
            isTopDamage:
              Number.isFinite(highestDamage)
              && Math.max(...(results[index]?.damageValues ?? [])) === highestDamage,
          }}
          value={config.moves?.[index] ?? ''}
        />
      ))}
    </section>
  );
}

function MatchupChart({ counts, mode = 'offense' }) {
  return (
    <div className={`damage-calc-matchup-chart damage-calc-matchup-chart--${mode}`}>
      {Object.entries(matchupCategories).map(([category, label]) => (
        <div className={`damage-calc-matchup-stat damage-calc-matchup-stat--${category}`} key={category}>
          <strong>{counts[category] ?? 0}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

function AverageDamageMetric({ isInverse = false, label, value }) {
  return (
    <div className="damage-calc-average-damage">
      <span>{label}</span>
      <strong style={{ color: getAverageDamageColor(value, isInverse) }}>{formatAverageDamagePercent(value)}</strong>
    </div>
  );
}

function ExpandButton({ isExpanded, label, onClick }) {
  const Icon = isExpanded ? ChevronDown : ChevronRight;

  return (
    <button className="damage-calc-expand-button" type="button" onClick={onClick}>
      <Icon size={16} aria-hidden="true" />
      {label}
    </button>
  );
}

function DamageRowsGrid({ rows }) {
  return (
    <div className="damage-calc-analysis-table">
      {rows.map((row) => (
        <div key={`${row.rank}-${row.species}`} className="damage-calc-analysis-row">
          <div className="damage-calc-analysis-row__pokemon">
            <RankPill>{row.rank}</RankPill>
            <strong>{row.species}</strong>
          </div>
          <span className="damage-calc-analysis-row__move">
            <MoveTypeIcon type={row.moveType} />
            <ChampionsDescription kind="moves" name={row.move}>{row.move}</ChampionsDescription>
          </span>
          <span>{row.percentLabel}</span>
          {row.koChanceLabel ? <small>{row.koChanceLabel}</small> : <small aria-hidden="true">&nbsp;</small>}
        </div>
      ))}
    </div>
  );
}

function MetaAnalysisModal({ config, field, onClose }) {
  const [showOffensiveDamage, setShowOffensiveDamage] = useState(false);
  const [showDefensiveDamage, setShowDefensiveDamage] = useState(false);
  const species = getSpeciesRecord(config.species);
  const metaEntries = useMemo(() => getTopMetaConfigs(20), []);
  const damageRows = useMemo(() => makeMetaDamageRows(config, field, metaEntries), [config, field, metaEntries]);
  const defensiveDamageRows = useMemo(() => makeDefensiveDamageRows(config, field, metaEntries), [config, field, metaEntries]);
  const offensiveMatchup = useMemo(() => makeOffensiveMetaMatchup(config, metaEntries), [config, metaEntries]);
  const defensiveMatchup = useMemo(() => makeDefensiveMetaMatchup(config, metaEntries), [config, metaEntries]);
  const offensiveAverageDamage = useMemo(() => getAverageDamagePercentFromRows(damageRows), [damageRows]);
  const defensiveAverageDamage = useMemo(() => getAverageDamagePercentFromRows(defensiveDamageRows), [defensiveDamageRows]);
  const sprite = getPokemonSprite(species?.spriteId ?? species?.id ?? config.species);

  return (
    <NativeDialog className="damage-calc-modal__card" aria-labelledby="damage-calc-meta-title" onClose={onClose}>
        <header className="damage-calc-modal__header">
          <div className="damage-calc-modal__pokemon">
            {sprite ? <img alt="" src={sprite} /> : null}
            <div>
              <h2 id="damage-calc-meta-title">Meta Analysis</h2>
              <strong>{config.species}</strong>
              <span>{species?.types?.join(' / ')}</span>
            </div>
          </div>
          <button data-dialog-close="" className="damage-calc-icon-button" type="button" onClick={onClose} aria-label="Close meta analysis">
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <section className="damage-calc-analysis-summary">
          <span><strong>Ability</strong>{config.ability || 'None'}</span>
          <span><strong>Item</strong>{config.item || 'None'}</span>
          <span><strong>Nature</strong>{config.nature}</span>
          <span><strong>Stat Points</strong>{formatStatPointSummary(config.statPoints)}</span>
          <span><strong>Moves</strong>{(config.moves ?? []).filter(Boolean).map(getMoveDisplayName).join(' / ') || 'None'}</span>
        </section>

        <div className="damage-calc-analysis-grid">
          <section className="damage-calc-analysis-section damage-calc-analysis-section--wide">
            <h3>Offensive Meta Matchup</h3>
            {offensiveMatchup.uniqueTypes.length ? (
              <>
                <AverageDamageMetric label="Average Damage Dealt %" value={offensiveAverageDamage} />
                <div className="damage-calc-analysis-type-line">
                  <strong>Move Types</strong>
                  <span>{offensiveMatchup.uniqueTypes.join(' / ')}</span>
                </div>
                <MatchupChart counts={offensiveMatchup.counts} />
              </>
            ) : (
              <p className="damage-calc-analysis-empty">Choose at least one damaging move.</p>
            )}
            <ExpandButton
              isExpanded={showOffensiveDamage}
              label={`${showOffensiveDamage ? 'Hide' : 'Show'} Best Damage Into Top 20`}
              onClick={() => setShowOffensiveDamage((current) => !current)}
            />
            {showOffensiveDamage ? <DamageRowsGrid rows={damageRows} /> : null}
          </section>

          <section className="damage-calc-analysis-section damage-calc-analysis-section--wide">
            <h3>Defensive Meta Matchup</h3>
            <AverageDamageMetric isInverse label="Average Damage Taken %" value={defensiveAverageDamage} />
            <MatchupChart counts={defensiveMatchup.counts} mode="defense" />
            <ExpandButton
              isExpanded={showDefensiveDamage}
              label={`${showDefensiveDamage ? 'Hide' : 'Show'} Top 20 Best Moves Into Us`}
              onClick={() => setShowDefensiveDamage((current) => !current)}
            />
            {showDefensiveDamage ? <DamageRowsGrid rows={defensiveDamageRows} /> : null}
          </section>
        </div>
    </NativeDialog>
  );
}

function PokemonPanel({ config, field, id, moveOptionsForSpecies, onChange, opponent, analysisOpen, onOpenAnalysis, onCloseAnalysis }) {
  const abilityOptions = getAbilitiesForSpecies(config.species);
  const itemOptionsForSpecies = getItemOptionsForSpecies(config.species);

  function updateField(field, value) {
    onChange((current) => {
      const next = { ...current, [field]: value,
        ...(field === 'nature' && current.spreadOrigin && current.nature !== value && { spreadOrigin: 'edited' }) };

      if (field === 'species') {
        return getSpeciesRecord(value) ? makePokemonConfigForSpecies(value) : next;
      }

      return next;
    });
  }

  function updateStat(group, stat, value) {
    onChange((current) => ({
      ...current,
      ...(group === 'statPoints' && current.spreadOrigin && { spreadOrigin: 'edited' }),
      [group]: {
        ...current[group],
        [stat]: group === 'statPoints' ? clampStatPointChange(current[group], stat, value) : value,
      },
    }));
  }

  function updateBattleModifier(modifier, value) {
    onChange((current) => ({
      ...current,
      battleModifiers: {
        ...defaultBattleModifiers,
        ...(current.battleModifiers ?? {}),
        [modifier]: value,
      },
    }));
  }

  function updateMove(index, value) {
    onChange((current) => {
      if (value && !getLearnableMoves(current.species).some((move) => move.name === value)) return current;

      const nextMoves = [...(current.moves ?? ['', '', '', ''])];
      nextMoves[index] = value;

      return {
        ...current,
        moves: nextMoves,
      };
    });
  }

  return (
    <article className="damage-calc-card" id={`${id}-panel`}>
      <PokemonSearchRow config={config} id={`${id}-species`} onSpeciesChange={(value) => updateField('species', value)} />

      <div className="damage-calc-card__controls">
        <div className="damage-calc-described-picker">
          <SearchableField
            className="damage-calc-field"
            id={`${id}-ability`}
            label="Ability"
            onChange={(value) => updateField('ability', value)}
            options={abilityOptions}
            placeholder="None"
            value={abilityOptions.includes(config.ability) ? config.ability : ''}
          />
          <ChampionsDescription kind="abilities" name={config.ability} label={config.ability} />
        </div>
        <div className="damage-calc-described-picker">
          <SearchableField
            className="damage-calc-field"
            id={`${id}-item`}
            label="Item"
            onChange={(value) => updateField('item', value)}
            options={itemOptionsForSpecies}
            placeholder="None"
            value={itemOptionsForSpecies.includes(config.item) ? config.item : ''}
          />
          <ChampionsDescription kind="items" name={config.item} label={config.item} />
        </div>
      </div>

      <hr className="damage-calc-divider" />

      <MovesetEditor
        config={config}
        field={field}
        id={id}
        moveOptionsForSpecies={moveOptionsForSpecies}
        onMoveChange={updateMove}
        opponent={opponent}
      />

      <hr className="damage-calc-divider" />

      <StatEditor
        config={config}
        id={id}
        onNatureChange={(value) => updateField('nature', value)}
        onStatChange={updateStat}
      />

      <hr className="damage-calc-divider" />

      <BattleModifiersEditor config={config} id={id} onChange={updateBattleModifier} />

      <hr className="damage-calc-divider" />

      <button className="damage-calc-meta-button" aria-haspopup="dialog" type="button" onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        onOpenAnalysis();
      }}>
        <BarChart3 size={16} aria-hidden="true" />
        Meta Analysis
      </button>

      {analysisOpen ? (
        <MetaAnalysisModal config={config} field={field} onClose={onCloseAnalysis} />
      ) : null}
    </article>
  );
}

function getBattleModifiers(config) {
  return {
    ...defaultBattleModifiers,
    ...(config.battleModifiers ?? {}),
  };
}

function makeDamageField(field, attacker, defender) {
  const attackerModifiers = getBattleModifiers(attacker);
  const defenderModifiers = getBattleModifiers(defender);

  return new Field({
    gameType: CHAMPIONS_GAME_TYPE,
    terrain: field.terrain || undefined,
    weather: field.weather || undefined,
    attackerSide: {
      isFireBoost: attackerModifiers.isFireBoost,
      isHelpingHand: attackerModifiers.isHelpingHand,
    },
    defenderSide: {
      isLightScreen: defenderModifiers.isLightScreen,
      isReflect: defenderModifiers.isReflect,
    },
  });
}

function getMoveOverridesForReporting(moveRecord) {
  if (toID(moveRecord?.name) === 'lastrespects') {
    return {
      basePower: LAST_RESPECTS_REPORTING_BASE_POWER,
    };
  }

  return undefined;
}

function calculateMoveResult(attacker, defender, field, moveName) {
  if (!moveName) {
    return {
      error: 'Choose a move.',
      moveName,
    };
  }

  try {
    const attackerPokemon = makePokemon(attacker);
    const defenderPokemon = makePokemon(defender);
    const moveRecord = getMoveRecord(moveName);

    if (moveRecord?.category === 'Status') {
      return {
        category: moveRecord.category,
        damageValues: [],
        desc: '',
        error: null,
        koChanceLabel: '',
        maxHp: defenderPokemon.maxHP(),
        moveName: moveRecord.name,
        moveType: moveRecord.type,
        percentLabel: '',
      };
    }

    const move = new CalcMove(GEN, moveRecord?.name ?? moveName, {
      ability: attacker.ability || undefined,
      isCrit: getBattleModifiers(attacker).isCrit,
      item: attacker.item || undefined,
      overrides: getMoveOverridesForReporting(moveRecord),
      species: getSpeciesRecord(attacker.species)?.calcName ?? attacker.species,
    });
    const calculation = calculate(GEN, attackerPokemon, defenderPokemon, move, makeDamageField(field, attacker, defender));
    const damageValues = getDamageRollTotals(calculation.damage);
    const maxHp = defenderPokemon.maxHP();
    const category = move.category;
    const moveNameResult = move.name;
    const moveType = move.type;

    if (isZeroDamageResult(damageValues)) {
      return {
        category,
        damageValues,
        desc: '',
        error: null,
        koChanceLabel: '',
        maxHp,
        moveName: moveNameResult,
        moveType,
        percentLabel: '0%',
      };
    }

    const desc = calculation.desc();

    return {
      category,
      damageValues,
      desc,
      error: null,
      koChanceLabel: formatKoChance(desc, damageValues, maxHp),
      maxHp,
      moveName: moveNameResult,
      moveType,
      percentLabel: formatPercentRange(damageValues, maxHp),
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Unable to calculate damage.',
      moveName,
    };
  }
}

export function DamageCalcView() {
  const { params, updateParams, openDetails, closeDetails } = useViewParams();
  const [defaults, setDefaults] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [transferResult, setTransferResult] = useState(null);
  const [activePanel, setActivePanel] = useState(0);
  const pokemonTrack = useRef(null);
  const firstSet = params.get('p1');
  const secondSet = params.get('p2');
  const detail = params.get('detail');
  const rawTransfer = params.get('set');
  const ready = defaults && (!rawTransfer || transferResult?.raw === rawTransfer);
  const pokemonOne = useMemo(() => ready ? readSharedPokemon(firstSet, (rawTransfer && transferResult?.config) || defaults.pokemon[0]) : null,
    [defaults, firstSet, rawTransfer, ready, transferResult]);
  const pokemonTwo = useMemo(() => ready ? readSharedPokemon(secondSet, defaults.pokemon[1]) : null, [defaults, ready, secondSet]);
  const terrain = params.get('terrain');
  const weather = params.get('weather');
  const field = {
    terrain: terrainOptions.includes(terrain) ? terrain : '',
    weather: weatherOptions.includes(weather) ? weather : '',
  };
  const pokemonOneMoveOptions = useMemo(() => getMoveOptionsForSpecies(pokemonOne?.species), [pokemonOne?.species]);
  const pokemonTwoMoveOptions = useMemo(() => getMoveOptionsForSpecies(pokemonTwo?.species), [pokemonTwo?.species]);

  useEffect(() => {
    let ignored = false;

    loadDamageCalcData()
      .then((scopes) => {
        if (ignored) {
          return;
        }

        setDefaults({ scopes, pokemon: getDefaultPokemonConfigs() });
      })
      .catch((error) => {
        if (!ignored) {
          setLoadError(error);
        }
      });

    return () => {
      ignored = true;
    };
  }, []);

  useEffect(() => {
    if (!defaults || !rawTransfer) return;
    let ignored = false;
    const transfer = readSetTransfer(rawTransfer);
    const scope = transfer && resolveTransferScope(defaults.scopes, transfer.scope);
    loadChampionsSpreads(scope).catch(() => null).then((reports) => {
      if (!ignored) setTransferResult({ raw: rawTransfer, config: transfer && makeTransferredPokemon(transfer, reports) });
    }).catch(() => { if (!ignored) setTransferResult({ raw: rawTransfer, config: null }); });
    return () => { ignored = true; };
  }, [defaults, rawTransfer]);

  function updateField(fieldName, value) {
    updateParams({ set: null, [fieldName]: value, p1: firstSet ?? JSON.stringify(pokemonOne), p2: secondSet ?? JSON.stringify(pokemonTwo) }, { replace: true });
  }

  function updatePokemon(key, next) {
    updateParams({ set: null, p1: JSON.stringify(key === 'p1' ? next(pokemonOne) : pokemonOne),
      p2: JSON.stringify(key === 'p2' ? next(pokemonTwo) : pokemonTwo) }, { replace: true });
  }

  function selectPanel(index) {
    const track = pokemonTrack.current;
    track.scrollTo({ left: index === 0 ? 0 : track.scrollWidth - track.clientWidth });
  }

  function syncActivePanel({ currentTarget: track }) {
    const maxScroll = track.scrollWidth - track.clientWidth;
    setActivePanel(maxScroll > 0 && track.scrollLeft > maxScroll / 2 ? 1 : 0);
  }

  useEffect(() => {
    if (!detail || !pokemonTrack.current) return;
    const track = pokemonTrack.current;
    if (track.clientWidth > 0 && track.scrollWidth > track.clientWidth) {
      track.scrollTo({ left: detail === 'p2' ? track.scrollWidth - track.clientWidth : 0, behavior: 'instant' });
    }
  }, [defaults, detail]);

  if (loadError) {
    return <section className="workspace damage-calc-workspace"><p className="empty-state">Could not load Damage Calc data.</p></section>;
  }

  if (!pokemonOne || !pokemonTwo) {
    return <section className="workspace damage-calc-workspace"><p className="empty-state">Loading Damage Calc...</p></section>;
  }

  return (
    <section className="workspace damage-calc-workspace">
      <header className="workspace-header damage-calc__head">
        <div>
          <h1 id="damage-calc-title">
            <Calculator size={34} aria-hidden="true" />
            Damage Calc
          </h1>
          <span className="damage-calc-format-pill">Pokemon Champions Doubles</span>
        </div>
      </header>

      <section className="damage-calc" aria-labelledby="damage-calc-title">
        <div className="damage-calc__grid">
          {rawTransfer && !transferResult?.config && <p className="set-transfer__warning" role="status">This set could not be loaded in Damage Calc.</p>}
          <div className="damage-calc__field-controls" role="group" aria-label="Battlefield">
            <SelectField id="damage-calc-weather" label="Weather" onChange={(value) => updateField('weather', value)}
              options={weatherOptions} value={field.weather} />
            <SelectField id="damage-calc-terrain" label="Terrain" onChange={(value) => updateField('terrain', value)}
              options={terrainOptions} value={field.terrain} />
          </div>
          <div className="damage-calc__switcher" role="group" aria-label="Switch Pokemon panels">
            {[pokemonOne, pokemonTwo].map(({ species: name }, index) => {
              const species = getSpeciesRecord(name);
              const panelId = index === 0 ? 'pokemon-one-panel' : 'pokemon-two-panel';

              return (
                <button key={panelId} type="button" aria-controls={panelId} aria-pressed={activePanel === index}
                  aria-label={`Show ${name}, Pokemon ${index + 1}`} title={name} onClick={() => selectPanel(index)}>
                  <NameWithSprite kind="pokemon" id={species?.spriteId ?? species?.id} name={name}>{name}</NameWithSprite>
                </button>
              );
            })}
          </div>
          <div className="damage-calc__pokemon-track" ref={pokemonTrack} onScroll={syncActivePanel}>
            <PokemonPanel
              config={pokemonOne}
              field={field}
              id="pokemon-one"
              moveOptionsForSpecies={pokemonOneMoveOptions}
              onChange={(next) => updatePokemon('p1', next)}
              opponent={pokemonTwo}
              analysisOpen={detail === 'p1'}
              onOpenAnalysis={() => openDetails('p1', undefined, { p1: JSON.stringify(pokemonOne), p2: JSON.stringify(pokemonTwo) })}
              onCloseAnalysis={closeDetails}
            />
            <PokemonPanel
              config={pokemonTwo}
              field={field}
              id="pokemon-two"
              moveOptionsForSpecies={pokemonTwoMoveOptions}
              onChange={(next) => updatePokemon('p2', next)}
              opponent={pokemonOne}
              analysisOpen={detail === 'p2'}
              onOpenAnalysis={() => openDetails('p2', undefined, { p1: JSON.stringify(pokemonOne), p2: JSON.stringify(pokemonTwo) })}
              onCloseAnalysis={closeDetails}
            />
          </div>

        </div>
      </section>
    </section>
  );
}
