import { readFileSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Generations, toID } from '@smogon/calc';
import { filterMetricEligibleStandings, metricEligibilityNote, metricExclusionCounts } from './metric-filters.mjs';
import { normalizeDataText, normalizePokemon } from './pokemon-normalization.mjs';
import { spreadSpeciesId, topSetSpreadKey } from '../src/data/championsSpreads.js';
import { defaultMetaScope } from '../src/data/metaScopes.js';
import { addPokemonResults, createPokemonResults, serializePokemonResults } from './pokemon-results.mjs';
import { fullReportScope, tournamentReportScopes } from './report-scopes.mjs';
import { withTournamentSpreads } from '../src/data/tournamentSpreads.js';
import { countSpeedInvestment, serializeCommonSpeeds } from './common-speed-report.mjs';
import { teamCompositionLimit as teamComboLimit } from '../src/data/teamCompositionFilters.js';
import { countRosterMatchups, createMatchupCounts, rosterMatchResults, serializeMatchupCounts } from './tournament-matchups.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataDir = path.join(rootDir, 'public', 'data');
const standingsDir = path.join(dataDir, 'standings');
const standingsIndexPath = path.join(dataDir, 'standings-index.json');
const championsMegaMetadataPath = path.join(rootDir, 'src', 'data', 'champions-mega-metadata.json');
const statsDir = path.join(dataDir, 'usage-stats');
const legacyOutputPath = path.join(dataDir, 'usage-stats.json');
const categoryDirs = {
  pokemon: path.join(statsDir, 'pokemon'),
  items: path.join(statsDir, 'items'),
  moves: path.join(statsDir, 'moves'),
};
const teamsDir = path.join(statsDir, 'teams');
const teamFiltersDir = path.join(statsDir, 'team-filters');
const pokemonSeparateMegasDir = path.join(statsDir, 'pokemon-separate-megas');
const pokemonResultsDir = path.join(statsDir, 'pokemon-results');
const commonSpeedDir = path.join(statsDir, 'common-speed');
const matchupDir = path.join(statsDir, 'matchups');
const tournamentSpreadsDir = path.join(dataDir, 'champions-spreads', 'tournament');
const minDetailUsagePercent = 1;
const generation = Generations.get(9);
const validNatures = new Set([...generation.natures].map(({ id }) => id));
const megaStoneAliases = new Map([
  ['charizarditex', ['charizard x', 'mega stone x']],
  ['charizarditey', ['charizard y', 'mega stone y']],
  ['froslassite', ['frosslassite']],
  ['lopunnite', ['lopunite', 'loppunite', 'lopunnyite']],
  ['lucarionite', ['lucarite', 'lucarioite']],
  ['lucarionitez', ['lucarite z', 'lucario z', 'lucarioite z', 'mega stone z']],
  ['skarmorite', ['skarmoryite']],
]);

function parseJsonFile(contents) {
  return JSON.parse(contents.replace(/^\uFEFF/, ''));
}

async function readJson(pathname) {
  return parseJsonFile(await readFile(pathname, 'utf8'));
}

const championsMegaMetadata = parseJsonFile(readFileSync(championsMegaMetadataPath, 'utf8'));
const championsMegaMetadataById = new Map();

for (const pokemon of championsMegaMetadata.pokemon ?? []) {
  const id = toID(pokemon.id);

  if (!id || championsMegaMetadataById.has(id)) {
    throw new Error(`Invalid or duplicate Mega metadata id: ${pokemon.id}`);
  }

  championsMegaMetadataById.set(id, pokemon);
}

function createRecord() {
  return {
    wins: 0,
    losses: 0,
    ties: 0,
  };
}

function createAccumulator() {
  return {
    pokemon: new Map(),
    moves: new Map(),
    items: new Map(),
    teamCombos: new Map(Array.from({ length: 5 }, (_, index) => [index + 2, new Map()])),
    totals: {
      tournaments: 0,
      standings: 0,
      excludedGameOneDrops: 0,
      excludedInvalidStandings: 0,
      recordsWithTeams: 0,
      totalGamesPlayed: 0,
      pokemonSets: 0,
    },
  };
}

function addRecord(target, record = {}) {
  target.wins += record.wins ?? 0;
  target.losses += record.losses ?? 0;
  target.ties += record.ties ?? 0;
}

function gamesPlayed(record = {}) {
  return (record.wins ?? 0) + (record.losses ?? 0) + (record.ties ?? 0);
}

function formatPercent(value) {
  return Number(value.toFixed(4));
}

function winRate(record) {
  const decidedGames = record.wins + record.losses;
  return decidedGames === 0 ? null : formatPercent((record.wins / decidedGames) * 100);
}

function usagePercent(count, total) {
  return total === 0 ? 0 : formatPercent((count / total) * 100);
}

function hasMinimumDetailUsage(count, total) {
  return usagePercent(count, total) >= minDetailUsagePercent;
}

function sortedAttacks(attacks = []) {
  return [...attacks].map(normalizeDataText).filter(Boolean).sort((a, b) => a.localeCompare(b));
}

function setKey(pokemon) {
  return JSON.stringify({
    ability: pokemon.ability ?? null,
    item: pokemon.item ?? null,
    attacks: sortedAttacks(pokemon.attacks),
  });
}

function abilityItemKey(pokemon) {
  return JSON.stringify({
    ability: pokemon.ability ?? null,
    item: pokemon.item ?? null,
  });
}

function addAggregateUsage(aggregate, record) {
  aggregate.count += 1;
  addRecord(aggregate.record, record);
}

function ensureMapEntry(map, key, create) {
  if (!map.has(key)) {
    map.set(key, create());
  }

  return map.get(key);
}

function serializeRecord(record) {
  return {
    ...record,
    games: record.wins + record.losses + record.ties,
    winRate: winRate(record),
  };
}

function formatUsagePokemonName(name) {
  return normalizeDataText(name).replace(/\s+/g, '-');
}

function formatMegaPokemonDisplayName(name) {
  const normalizedName = normalizeDataText(name);
  const match = normalizedName.match(/^(.+?)-mega(?:-([a-z]))?$/i);

  if (!match) {
    return normalizedName;
  }

  return ['mega', match[1], match[2]].filter(Boolean).join(' ');
}

function toUsageBaseStats(baseStats = {}) {
  return {
    hp: baseStats.hp ?? 0,
    attack: baseStats.atk ?? 0,
    defense: baseStats.def ?? 0,
    specialAttack: baseStats.spa ?? 0,
    specialDefense: baseStats.spd ?? 0,
    speed: baseStats.spe ?? 0,
  };
}

function addMegaStoneAlias(megaStoneMap, alias, megaSpecies) {
  if (!alias) {
    return;
  }

  const candidates = megaStoneMap.get(alias) ?? [];

  if (!candidates.some((candidate) => candidate.id === megaSpecies.id)) {
    candidates.push(megaSpecies);
  }

  megaStoneMap.set(alias, candidates);
}

function buildMegaStoneMap() {
  const megaStoneMap = new Map();
  const skippedMegaSpecies = new Set();

  for (const item of generation.items) {
    if (!item.megaStone) {
      continue;
    }

    for (const [baseName, megaName] of Object.entries(item.megaStone)) {
      const species = generation.species.get(toID(megaName));

      if (!baseName || !species) {
        skippedMegaSpecies.add(megaName ?? item.name);
        continue;
      }

      const id = formatUsagePokemonName(species.name);
      const championsMegaMetadataEntry = championsMegaMetadataById.get(toID(id));
      const ability = normalizeDataText(championsMegaMetadataEntry?.ability);

      if (!ability || championsMegaMetadataEntry.verificationStatus === 'pending-authoritative-source') {
        skippedMegaSpecies.add(id);
        continue;
      }

      const megaSpecies = {
        baseId: toID(baseName),
        id,
        name: formatMegaPokemonDisplayName(id),
        typing: species.types.map(normalizeDataText),
        baseStats: toUsageBaseStats(species.baseStats),
        ability,
        megaStone: normalizeDataText(item.name),
      };
      const itemAliases = new Set([item.id, toID(item.name), toID(normalizeDataText(item.name))]);
      const suffix = item.name.match(/\s+([xyz])$/i)?.[1];

      itemAliases.add(toID(`${baseName}ite`));

      if (suffix) {
        itemAliases.add(toID(`${baseName} ${suffix}`));
        itemAliases.add(toID(`${baseName}ite ${suffix}`));
        itemAliases.add(toID(`mega stone ${suffix}`));
      }

      for (const alias of megaStoneAliases.get(item.id) ?? []) {
        itemAliases.add(toID(alias));
      }

      for (const alias of itemAliases) {
        addMegaStoneAlias(megaStoneMap, alias, megaSpecies);
      }
    }
  }

  if (skippedMegaSpecies.size > 0) {
    console.warn(
      `Skipped ${skippedMegaSpecies.size} unresolved or unverified Mega mapping${skippedMegaSpecies.size === 1 ? '' : 's'}; base Pokemon data will remain available.`,
    );
  }

  return megaStoneMap;
}

const megaStoneMap = buildMegaStoneMap();

function separateMegaPokemon(pokemon) {
  const baseId = toID(pokemon.id ?? pokemon.name);
  const megaSpecies = (megaStoneMap.get(toID(pokemon.item)) ?? [])
    .find((candidate) => candidate.baseId === baseId);

  if (!megaSpecies) {
    return pokemon;
  }

  return {
    ...pokemon,
    id: megaSpecies.id,
    name: megaSpecies.name,
    typing: megaSpecies.typing,
    baseStats: megaSpecies.baseStats,
    ability: megaSpecies.ability,
    baseAbility: pokemon.ability ?? null,
    megaStone: megaSpecies.megaStone,
  };
}

function serializeNamedAggregate({ name, count, record, totalRecords }) {
  return {
    name: normalizeDataText(name),
    count,
    usagePercent: usagePercent(count, totalRecords),
    record: serializeRecord(record),
  };
}

function serializeTopPokemon(pokemon, totalPokemonSets) {
  return [...pokemon.values()]
    .filter((entry) => hasMinimumDetailUsage(entry.count, totalPokemonSets))
    .map((entry) => ({
      id: entry.id,
      name: normalizeDataText(entry.name),
      count: entry.count,
      usagePercent: usagePercent(entry.count, totalPokemonSets),
      record: serializeRecord(entry.record),
    }))
    .sort((a, b) => b.count - a.count || (winRate(b.record) ?? -1) - (winRate(a.record) ?? -1) || a.name.localeCompare(b.name))
    .slice(0, 5);
}

function serializeUsageAggregate({ aggregate, totalRecords }) {
  return {
    ...serializeNamedAggregate({ ...aggregate, totalRecords }),
    topPokemon: serializeTopPokemon(aggregate.pokemon, aggregate.pokemonSetCount ?? aggregate.count),
  };
}

function serializePokemonAggregateList(entries, totalRecords, createEntry) {
  return [...entries.values()]
    .filter((entry) => hasMinimumDetailUsage(entry.count, totalRecords))
    .sort(
      (a, b) =>
        b.count - a.count ||
        (winRate(b.record) ?? -1) - (winRate(a.record) ?? -1) ||
        String(a.ability ?? a.item ?? '').localeCompare(String(b.ability ?? b.item ?? '')),
    )
    .slice(0, 5)
    .map((entry, index) => ({
      rank: index + 1,
      ...createEntry(entry),
      count: entry.count,
      usagePercent: usagePercent(entry.count, totalRecords),
      pokemonUsagePercent: usagePercent(entry.count, totalRecords),
      record: serializeRecord(entry.record),
    }));
}

function addPokemonUsage(aggregate, teamMember, record) {
  aggregate.pokemonSetCount += 1;

  const pokemonEntry = ensureMapEntry(aggregate.pokemon, teamMember.id, () => ({
    id: teamMember.id,
    name: teamMember.name,
    count: 0,
    record: createRecord(),
  }));

  pokemonEntry.count += 1;
  addRecord(pokemonEntry.record, record);
}

function combinations(values, size, start = 0, prefix = [], output = []) {
  if (prefix.length === size) {
    output.push(prefix);
    return output;
  }

  for (let index = start; index <= values.length - (size - prefix.length); index += 1) {
    combinations(values, size, index + 1, [...prefix, values[index]], output);
  }

  return output;
}

function addTeamComboUsage(accumulator, team, record) {
  const uniqueTeam = [...new Map(team.map((pokemon) => [pokemon.id, {
    id: pokemon.id,
    name: pokemon.name,
  }])).values()]
    .sort((a, b) => a.id.localeCompare(b.id));

  for (let size = 2; size <= Math.min(6, uniqueTeam.length); size += 1) {
    const comboMap = accumulator.teamCombos.get(size);

    for (const combo of combinations(uniqueTeam, size)) {
      const key = combo.map((pokemon) => pokemon.id).join('|');
      const comboEntry = ensureMapEntry(comboMap, key, () => ({
        pokemon: combo,
        count: 0,
        record: createRecord(),
      }));

      addAggregateUsage(comboEntry, record);
    }
  }
}

function addTournamentToAccumulator(accumulator, tournamentStandings, { separateMegas = false, trackNatures = false, teamsOnly = false } = {}) {
  accumulator.totals.tournaments += 1;
  const standings = tournamentStandings.standings ?? [];
  const metricStandings = filterMetricEligibleStandings(standings);
  const exclusions = metricExclusionCounts(standings);

  accumulator.totals.excludedGameOneDrops += exclusions.gameOneDrops;
  accumulator.totals.excludedInvalidStandings += exclusions.invalidStandings;

  for (const standing of metricStandings) {
    accumulator.totals.standings += 1;

    const team = (standing.team ?? [])
      .map(normalizePokemon)
      .map((pokemon) => (separateMegas ? separateMegaPokemon(pokemon) : pokemon));

    if (team.length === 0) {
      continue;
    }

    accumulator.totals.recordsWithTeams += 1;

    const record = standing.record ?? createRecord();
    accumulator.totals.totalGamesPlayed += gamesPlayed(record);
    accumulator.totals.pokemonSets += team.length;
    if (separateMegas) addTeamComboUsage(accumulator, team, record);
    if (teamsOnly) continue;

    const recordItems = new Set();

    for (const teamMember of team) {

      const pokemonEntry = ensureMapEntry(accumulator.pokemon, teamMember.id, () => ({
        id: teamMember.id,
        name: teamMember.name,
        typing: teamMember.typing,
        baseStats: teamMember.baseStats,
        megaStone: teamMember.megaStone,
        count: 0,
        record: createRecord(),
        sets: new Map(),
        abilityItems: new Map(),
        abilities: new Map(),
        baseAbilities: new Map(),
        items: new Map(),
      }));

      pokemonEntry.count += 1;
      addRecord(pokemonEntry.record, record);

      const key = setKey(teamMember);
      const setEntry = ensureMapEntry(pokemonEntry.sets, key, () => ({
        ability: teamMember.ability ?? null,
        item: teamMember.item ?? null,
        attacks: sortedAttacks(teamMember.attacks),
        count: 0,
        record: createRecord(),
      }));

      setEntry.count += 1;
      addRecord(setEntry.record, record);
      const nature = trackNatures ? toID(teamMember.nature) : '';
      if (validNatures.has(nature)) {
        const natures = setEntry.natures ??= new Map();
        natures.set(nature, (natures.get(nature) ?? 0) + 1);
      }

      const abilityItemEntry = ensureMapEntry(pokemonEntry.abilityItems, abilityItemKey(teamMember), () => ({
        ability: teamMember.ability ?? null,
        item: teamMember.item ?? null,
        count: 0,
        record: createRecord(),
      }));
      addAggregateUsage(abilityItemEntry, record);

      const abilityEntry = ensureMapEntry(pokemonEntry.abilities, teamMember.ability ?? null, () => ({
        ability: teamMember.ability ?? null,
        count: 0,
        record: createRecord(),
      }));
      addAggregateUsage(abilityEntry, record);

      if (teamMember.megaStone) {
        const baseAbilityEntry = ensureMapEntry(pokemonEntry.baseAbilities, teamMember.baseAbility ?? null, () => ({
          ability: teamMember.baseAbility ?? null,
          count: 0,
          record: createRecord(),
        }));
        addAggregateUsage(baseAbilityEntry, record);
      }

      const itemEntry = ensureMapEntry(pokemonEntry.items, teamMember.item ?? null, () => ({
        item: teamMember.item ?? null,
        count: 0,
        record: createRecord(),
      }));
      addAggregateUsage(itemEntry, record);

      const setMoves = new Set((teamMember.attacks ?? []).filter(Boolean));

      for (const move of setMoves) {
        const moveEntry = ensureMapEntry(accumulator.moves, move, () => ({
          name: move,
          count: 0,
          record: createRecord(),
          pokemonSetCount: 0,
          pokemon: new Map(),
        }));

        moveEntry.count += 1;
        addRecord(moveEntry.record, record);
        addPokemonUsage(moveEntry, teamMember, record);
      }

      if (teamMember.item) {
        recordItems.add(teamMember.item);
      }
    }

    for (const item of recordItems) {
      const itemEntry = ensureMapEntry(accumulator.items, item, () => ({
        name: item,
        count: 0,
        record: createRecord(),
        pokemonSetCount: 0,
        pokemon: new Map(),
      }));

      itemEntry.count += 1;
      addRecord(itemEntry.record, record);
    }

    for (const teamMember of team) {
      if (!teamMember.item) {
        continue;
      }

      const itemEntry = accumulator.items.get(teamMember.item);
      addPokemonUsage(itemEntry, teamMember, record);
    }
  }
}

function serializeTeamSize(size, combinations, teamCount) {
  const pokemonIds = new Set();
  for (const combo of combinations) {
    for (const { id } of combo.pokemon) pokemonIds.add(id);
  }

  return {
    size,
    compositionCount: combinations.length,
    uniquePokemonCount: pokemonIds.size,
    combos: combinations
      .slice(0, teamComboLimit)
      .map((combo, index) => ({
        rank: index + 1,
        pokemon: combo.pokemon,
        count: combo.count,
        usagePercent: usagePercent(combo.count, teamCount),
        record: serializeRecord(combo.record),
      })),
  };
}

function serializeTeamStats({ accumulator, generatedAt, scope, standingsIndex, rankedSizes }) {
  const { totals } = accumulator;

  return {
    ...baseStatsFile({
      generatedAt,
      scope,
      standingsIndex,
      totals,
      category: {
        id: 'teams',
        label: 'teams',
      },
      notes: {
        usagePercent: 'Team composition count divided by player records with public teams in this stats file scope.',
        metricEligibility: metricEligibilityNote,
        separateMegas: 'Pokemon holding a real mega stone are reported as their matching Mega species in this file.',
        comboLimit: `Only the top ${teamComboLimit} compositions for each team size are written.`,
        compositionCounts: 'Composition and unique Pokemon counts include all combinations before the display limit.',
      },
    }),
    teamSizes: rankedSizes.map(([size, combos]) => serializeTeamSize(size, combos, totals.recordsWithTeams)),
  };
}

function baseStatsFile({ generatedAt, scope, standingsIndex, totals, category, notes }) {
  return {
    schemaVersion: 1,
    generatedAt,
    scope,
    category,
    source: {
      standingsIndex: 'standings-index.json',
      standingsDirectory: 'standings',
    },
    notes: {
      winRate: 'Wins divided by wins plus losses; ties are tracked but excluded from win-rate denominator.',
      metricEligibility: metricEligibilityNote,
      ...notes,
    },
    totals: {
      ...totals,
      indexedTournaments: standingsIndex.tournamentCount,
      indexedStandings: standingsIndex.standingsCount,
    },
  };
}

function serializeCategoryStats({ accumulator, generatedAt, scope, standingsIndex, includeBaseAbilityNotes = false }) {
  const { totals } = accumulator;
  const pokemonStats = [...accumulator.pokemon.values()]
    .map((pokemonEntry) => ({
      id: pokemonEntry.id,
      name: pokemonEntry.name,
      ...(pokemonEntry.typing?.length ? { typing: pokemonEntry.typing } : {}),
      ...(pokemonEntry.baseStats ? { baseStats: pokemonEntry.baseStats } : {}),
      ...(pokemonEntry.megaStone ? { megaStone: pokemonEntry.megaStone } : {}),
      count: pokemonEntry.count,
      usagePercent: usagePercent(pokemonEntry.count, totals.recordsWithTeams),
      record: serializeRecord(pokemonEntry.record),
      topAbilityItems: serializePokemonAggregateList(pokemonEntry.abilityItems, pokemonEntry.count, (entry) => ({
        ability: normalizeDataText(entry.ability),
        item: normalizeDataText(entry.item),
      })),
      topAbilities: serializePokemonAggregateList(pokemonEntry.abilities, pokemonEntry.count, (entry) => ({
        ability: normalizeDataText(entry.ability),
      })),
      ...(pokemonEntry.megaStone
        ? {
            baseAbilities: serializePokemonAggregateList(pokemonEntry.baseAbilities, pokemonEntry.count, (entry) => ({
              ability: normalizeDataText(entry.ability),
            })),
          }
        : {}),
      topItems: serializePokemonAggregateList(pokemonEntry.items, pokemonEntry.count, (entry) => ({
        item: normalizeDataText(entry.item),
      })),
      topSets: [...pokemonEntry.sets.values()]
        .filter((set) => hasMinimumDetailUsage(set.count, pokemonEntry.count))
        .sort((a, b) => b.count - a.count || (winRate(b.record) ?? -1) - (winRate(a.record) ?? -1))
        .slice(0, 5)
        .map((set, index) => ({
          rank: index + 1,
          ability: normalizeDataText(set.ability),
          item: normalizeDataText(set.item),
          attacks: set.attacks,
          count: set.count,
          usagePercent: usagePercent(set.count, totals.recordsWithTeams),
          pokemonUsagePercent: usagePercent(set.count, pokemonEntry.count),
          record: serializeRecord(set.record),
        })),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    pokemon: {
      ...baseStatsFile({
        generatedAt,
        scope,
        standingsIndex,
        totals,
        category: {
          id: 'pokemon',
          label: 'pokemon',
        },
        notes: {
          usagePercent: 'Pokemon count divided by player records with public teams in this stats file scope.',
          setUsagePercent: 'Set count divided by player records with public teams in this stats file scope.',
          pokemonUsagePercent: 'Set count divided by that Pokemon total set count in this stats file scope.',
          topAbilityItems: 'Ability plus item counts are grouped across all move combinations for that Pokemon.',
          topAbilities: 'Ability counts are grouped across all items and move combinations for that Pokemon.',
          ...(includeBaseAbilityNotes
            ? { baseAbilities: 'For separated mega Pokemon, this stores submitted pre-mega ability usage.' }
            : {}),
          topItems: 'Item counts are grouped across all abilities and move combinations for that Pokemon.',
          detailMinimum: `Top detail lists only include entries with at least ${minDetailUsagePercent}% usage within their modal detail context.`,
        },
      }),
      pokemon: pokemonStats,
    },
    moves: {
      ...baseStatsFile({
        generatedAt,
        scope,
        standingsIndex,
        totals,
        category: {
          id: 'moves',
          label: 'moves',
        },
        notes: {
          usagePercent: 'Pokemon set slots with the move divided by total Pokemon set slots in this stats file scope.',
          detailMinimum: `Top Pokemon detail lists only include entries with at least ${minDetailUsagePercent}% usage within their modal detail context.`,
        },
      }),
      moves: [...accumulator.moves.values()]
        .map((move) => serializeUsageAggregate({ aggregate: move, totalRecords: totals.pokemonSets }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    },
    items: {
      ...baseStatsFile({
        generatedAt,
        scope,
        standingsIndex,
        totals,
        category: {
          id: 'items',
          label: 'items',
        },
        notes: {
          usagePercent: 'Player records with the item divided by player records with public teams in this stats file scope.',
          detailMinimum: `Top Pokemon detail lists only include entries with at least ${minDetailUsagePercent}% usage within their modal detail context.`,
        },
      }),
      items: [...accumulator.items.values()]
        .map((item) => serializeUsageAggregate({ aggregate: item, totalRecords: totals.recordsWithTeams }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    },
  };
}

function statsFileName(scopeId) {
  return `${scopeId}.json`;
}

function ensureScopedAccumulator(map, scope) {
  return ensureMapEntry(map, scope.id, () => ({
    scope,
    accumulator: createAccumulator(),
  })).accumulator;
}

async function removeJsonFiles(dir) {
  let entries = [];

  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }

  await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .map((entry) => rm(path.join(dir, entry.name), { force: true })),
  );
}

async function writeScopeStats(scopeStats) {
  await Promise.all(
    Object.entries(scopeStats).map(([category, stats]) =>
      writeFile(path.join(categoryDirs[category], statsFileName(stats.scope.id)), `${JSON.stringify(stats, null, 2)}\n`, 'utf8'),
    ),
  );
}

async function writeSeparateMegaStats(stats) {
  await writeFile(path.join(pokemonSeparateMegasDir, statsFileName(stats.scope.id)), `${JSON.stringify(stats, null, 2)}\n`, 'utf8');
}

async function writeTeamStats(input) {
  const { accumulator, scope } = input;
  const rankedSizes = [...accumulator.teamCombos].map(([size, combos]) => [size, [...combos.values()]
    .sort((a, b) => b.count - a.count || (winRate(b.record) ?? -1) - (winRate(a.record) ?? -1))]);
  const stats = serializeTeamStats({ ...input, rankedSizes });
  await writeFile(path.join(teamsDir, statsFileName(scope.id)), `${JSON.stringify(stats, null, 2)}\n`, 'utf8');
  const directory = path.join(teamFiltersDir, scope.id);
  await mkdir(directory, { recursive: true });
  const catalog = new Map();
  for (const [size, combos] of rankedSizes) {
    const pokemon = [];
    const indexById = new Map();
    const rows = combos.map((combo) => [combo.count, winRate(combo.record), ...combo.pokemon.map((entry) => {
      if (!indexById.has(entry.id)) {
        indexById.set(entry.id, pokemon.length);
        pokemon.push(entry);
        catalog.set(entry.id, { ...entry, maxSize: size });
      }
      return indexById.get(entry.id);
    })]);
    await writeFile(path.join(directory, `${size}.json`), `${JSON.stringify({ pokemon, rows })}\n`, 'utf8');
  }
  await writeFile(path.join(directory, 'pokemon.json'), `${JSON.stringify([...catalog.values()])}\n`, 'utf8');
}

async function writeTournamentNatures(scopeStats, ...reports) {
  const { id, month, format } = scopeStats.scope;
  if (!format) return;

  const species = {};

  for (const [stats, accumulator] of reports) {
    for (const pokemon of stats.pokemon) {
      const topSet = pokemon.topSets[0];
      const natures = topSet && accumulator.pokemon.get(pokemon.id)?.sets.get(setKey(topSet))?.natures;
      if (!natures?.size) continue;

      const [[nature, count]] = [...natures].sort(([a, ac], [b, bc]) => bc - ac || a.localeCompare(b));
      const total = [...natures.values()].reduce((sum, value) => sum + value, 0);
      const sets = species[spreadSpeciesId(pokemon.id)] ??= {};
      sets[topSetSpreadKey(topSet)] = [nature, Number((100 * count / total).toFixed(1))];
    }
  }

  await writeFile(path.join(tournamentSpreadsDir, `${id}.json`), `${JSON.stringify({ type: 'tournament', month, format, species })}\n`);
}

async function writeCalcMoveUsage(scope, accumulator) {
  const bySpecies = new Map();

  for (const move of accumulator.moves.values()) {
    const moveId = toID(move.name);
    if (!moveId) continue;

    for (const pokemon of move.pokemon.values()) {
      const counts = ensureMapEntry(bySpecies, toID(pokemon.id), () => new Map());
      counts.set(moveId, (counts.get(moveId) ?? 0) + pokemon.count);
    }
  }

  const species = Object.fromEntries([...bySpecies].sort(([a], [b]) => a.localeCompare(b)).map(([id, counts]) => [
    id,
    [...counts].sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b)).map(([move]) => move),
  ]));
  await writeFile(path.join(statsDir, 'calc-moves.json'), `${JSON.stringify({ scopeId: scope.id, species })}\n`);
}

async function main() {
  if (process.argv.includes('--matchups-only')) {
    await writeMatchupReports(await readJson(path.join(statsDir, 'index.json')));
    return;
  }
  const resultsOnly = process.argv.includes('--results-only');
  const teamsOnly = process.argv.includes('--teams-only');
  const speedOnly = process.argv.includes('--speed-only');
  const trackSpeed = !resultsOnly && !teamsOnly;
  const speedScopes = new Map();
  const publishedSpreads = trackSpeed ? (await readJson(path.join(dataDir, 'tournament-spreads.json')).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return {};
  })).tournaments : null;
  const standingsIndex = await readJson(standingsIndexPath);
  const generatedAt = new Date().toISOString();
  const fullScope = fullReportScope;
  const full = createAccumulator();
  const fullSeparateMegas = createAccumulator();
  const scopedAccumulators = new Map();
  const scopedSeparateMegaAccumulators = new Map();
  const resultScopes = new Map([['full', createPokemonResults()]]);

  for (const tournamentId of standingsIndex.tournamentOrder ?? []) {
    const indexEntry = standingsIndex.byTournamentId[tournamentId];

    if (!indexEntry?.file) {
      continue;
    }

    const tournamentStandings = await readJson(path.join(dataDir, indexEntry.file));
    const scopes = tournamentReportScopes(tournamentStandings.tournament);
    if (trackSpeed) {
      const counts = [fullScope, ...scopes].map(({ id }) => ensureMapEntry(speedScopes, id, () => new Map()));
      for (const standing of filterMetricEligibleStandings(tournamentStandings.standings ?? [])) {
        const { team } = withTournamentSpreads(standing, tournamentId, standing.placing, publishedSpreads);
        for (const rawPokemon of team ?? []) {
          const pokemon = separateMegaPokemon(normalizePokemon(rawPokemon));
          for (const count of counts) countSpeedInvestment(count, {
            ...pokemon, nature: rawPokemon.nature, statPoints: rawPokemon.statPoints,
          });
        }
      }
    }
    if (speedOnly) continue;
    if (teamsOnly) {
      const options = { separateMegas: true, teamsOnly: true };
      addTournamentToAccumulator(fullSeparateMegas, tournamentStandings, options);
      for (const scope of scopes) {
        addTournamentToAccumulator(ensureScopedAccumulator(scopedSeparateMegaAccumulators, scope), tournamentStandings, options);
      }
      continue;
    }
    const results = scopes.map(({ id }) => ensureMapEntry(resultScopes, id, createPokemonResults));
    addPokemonResults([resultScopes.get('full'), ...results], tournamentStandings, normalizePokemon, separateMegaPokemon);
    if (resultsOnly) continue;

    addTournamentToAccumulator(full, tournamentStandings);
    addTournamentToAccumulator(fullSeparateMegas, tournamentStandings, { separateMegas: true });
    for (const scope of scopes) {
      addTournamentToAccumulator(ensureScopedAccumulator(scopedAccumulators, scope), tournamentStandings, { trackNatures: true });
      addTournamentToAccumulator(ensureScopedAccumulator(scopedSeparateMegaAccumulators, scope), tournamentStandings,
        { separateMegas: true, trackNatures: true });
    }
  }

  if (trackSpeed) {
    await mkdir(commonSpeedDir, { recursive: true });
    await removeJsonFiles(commonSpeedDir);
    for (const [scopeId, counts] of speedScopes) {
      await writeFile(path.join(commonSpeedDir, statsFileName(scopeId)), `${JSON.stringify({ scopeId, species: serializeCommonSpeeds(counts) })}\n`);
    }
    console.log(`Generated common Speed investments for ${speedScopes.size} scopes.`);
  }
  if (speedOnly) return;

  if (teamsOnly) {
    await mkdir(teamsDir, { recursive: true });
    for (const { scope, accumulator } of [
      { scope: fullScope, accumulator: fullSeparateMegas },
      ...scopedSeparateMegaAccumulators.values(),
    ]) {
      await writeTeamStats({ scope, accumulator, generatedAt, standingsIndex });
    }
    console.log(`Generated team stats for ${scopedSeparateMegaAccumulators.size + 1} scopes.`);
    return;
  }

  await mkdir(pokemonResultsDir, { recursive: true });
  for (const [id, results] of resultScopes) {
    await writeFile(path.join(pokemonResultsDir, statsFileName(id)), `${JSON.stringify(serializePokemonResults(results))}\n`, 'utf8');
  }
  console.log(`Generated Pokemon top results for ${resultScopes.size} scopes.`);
  if (resultsOnly) return;

  await Promise.all([
    mkdir(statsDir, { recursive: true }),
    mkdir(pokemonSeparateMegasDir, { recursive: true }),
    mkdir(teamsDir, { recursive: true }),
    mkdir(tournamentSpreadsDir, { recursive: true }),
    ...Object.values(categoryDirs).map((dir) => mkdir(dir, { recursive: true })),
  ]);

  const scopeEntries = [...scopedAccumulators.values()].sort((a, b) => a.scope.id.localeCompare(b.scope.id));
  await Promise.all([
    removeJsonFiles(pokemonSeparateMegasDir),
    removeJsonFiles(tournamentSpreadsDir),
    removeJsonFiles(teamsDir),
    ...Object.values(categoryDirs).map((dir) => removeJsonFiles(dir)),
  ]);

  const fullStats = serializeCategoryStats({
    accumulator: full,
    generatedAt,
    scope: fullScope,
    standingsIndex,
  });

  await writeScopeStats(fullStats);
  const fullSeparateMegaStats = serializeCategoryStats({
    accumulator: fullSeparateMegas,
    generatedAt,
    scope: fullScope,
    standingsIndex,
    includeBaseAbilityNotes: true,
  });
  await writeSeparateMegaStats({
    ...fullSeparateMegaStats.pokemon,
    notes: {
      ...fullSeparateMegaStats.pokemon.notes,
      separateMegas: 'Pokemon holding a real mega stone are reported as their matching Mega species in this file.',
    },
  });
  await writeTeamStats({
    accumulator: fullSeparateMegas,
    generatedAt,
    scope: fullScope,
    standingsIndex,
  });
  await rm(legacyOutputPath, { force: true });

  const scopedStats = [];

  for (const { scope, accumulator } of scopeEntries) {
    const scopeStats = serializeCategoryStats({
      accumulator,
      generatedAt,
      scope,
      standingsIndex,
    });

    await writeScopeStats(scopeStats);
    const separateMegaEntry = scopedSeparateMegaAccumulators.get(scope.id);
    const separatedScopeStats = serializeCategoryStats({
      accumulator: separateMegaEntry.accumulator,
      generatedAt,
      scope,
      standingsIndex,
      includeBaseAbilityNotes: true,
    });
    await writeSeparateMegaStats({
      ...separatedScopeStats.pokemon,
      notes: {
        ...separatedScopeStats.pokemon.notes,
        separateMegas: 'Pokemon holding a real mega stone are reported as their matching Mega species in this file.',
      },
    });
    await writeTournamentNatures(scopeStats.pokemon,
      [scopeStats.pokemon, accumulator], [separatedScopeStats.pokemon, separateMegaEntry.accumulator]);
    await writeTeamStats({
      accumulator: separateMegaEntry.accumulator,
      generatedAt,
      scope,
      standingsIndex,
    });
    scopedStats.push(scopeStats);
  }

  const statsIndex = {
    schemaVersion: 1,
    generatedAt,
    source: {
      standingsIndex: 'standings-index.json',
      standingsDirectory: 'standings',
    },
    categories: [
      {
        id: 'pokemon',
        label: 'pokemon',
      },
      {
        id: 'items',
        label: 'items',
      },
      {
        id: 'moves',
        label: 'moves',
      },
      {
        id: 'teams',
        label: 'teams',
      },
    ],
    scopes: [
      {
        id: 'full',
        label: 'full metagame',
        type: 'full',
        files: {
          pokemon: `usage-stats/pokemon/${statsFileName('full')}`,
          pokemonSeparateMegas: `usage-stats/pokemon-separate-megas/${statsFileName('full')}`,
          teams: `usage-stats/teams/${statsFileName('full')}`,
          items: `usage-stats/items/${statsFileName('full')}`,
          moves: `usage-stats/moves/${statsFileName('full')}`,
        },
        totals: fullStats.pokemon.totals,
      },
      ...scopedStats.map((scopeStats) => ({
        ...scopeStats.pokemon.scope,
        files: {
          pokemon: `usage-stats/pokemon/${statsFileName(scopeStats.pokemon.scope.id)}`,
          pokemonSeparateMegas: `usage-stats/pokemon-separate-megas/${statsFileName(scopeStats.pokemon.scope.id)}`,
          teams: `usage-stats/teams/${statsFileName(scopeStats.pokemon.scope.id)}`,
          items: `usage-stats/items/${statsFileName(scopeStats.pokemon.scope.id)}`,
          moves: `usage-stats/moves/${statsFileName(scopeStats.pokemon.scope.id)}`,
        },
        totals: scopeStats.pokemon.totals,
      })),
    ],
  };

  await writeFile(path.join(statsDir, 'index.json'), `${JSON.stringify(statsIndex, null, 2)}\n`, 'utf8');
  const calcScope = defaultMetaScope(statsIndex.scopes);
  await writeCalcMoveUsage(calcScope, scopedSeparateMegaAccumulators.get(calcScope.id)?.accumulator ?? fullSeparateMegas);
  console.log(`Generated full usage stats and ${scopeEntries.length} regulation scopes.`);
}

async function writeMatchupReports(index) {
  const scopes = new Map();
  for (const scope of index.scopes) {
    const formats = await Promise.all([scope.files.pokemon, scope.files.pokemonSeparateMegas].map(async (file) => {
      const report = await readJson(path.join(dataDir, file));
      const names = new Map(report.pokemon.filter(({ count }) => count >= 10).map(({ id, name }) => [id, name]));
      return { names, ids: new Set(names.keys()), counts: createMatchupCounts() };
    }));
    scopes.set(scope.id, formats);
  }
  const pairingsDir = path.join(dataDir, 'tournament-pairings');
  const pairingsFiles = new Set(await readdir(pairingsDir).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return [];
  }));
  const indexFile = await readJson(standingsIndexPath);
  for (const tournamentId of indexFile.tournamentOrder) {
    const entry = indexFile.byTournamentId[tournamentId];
    if (!entry?.file) continue;
    const pairingFile = statsFileName(tournamentId);
    if (!pairingsFiles.has(pairingFile) && /^[a-f\d]{24}$/.test(tournamentId)) continue;
    const { tournament, standings } = await readJson(path.join(dataDir, entry.file));
    const pairings = pairingsFiles.has(pairingFile) ? await readJson(path.join(pairingsDir, pairingFile)) : null;
    const formats = [rosterMatchResults(standings, pairings, normalizePokemon),
      rosterMatchResults(standings, pairings, (pokemon) => separateMegaPokemon(normalizePokemon(pokemon)))];
    for (const { id } of [fullReportScope, ...tournamentReportScopes(tournament)]) {
      scopes.get(id)?.forEach(({ ids, counts }, i) => countRosterMatchups(counts, formats[i], ids));
    }
  }
  await mkdir(matchupDir, { recursive: true });
  for (const { id, totals } of index.scopes) {
    const [grouped, split] = scopes.get(id);
    const report = { grouped: serializeMatchupCounts(grouped.counts, grouped.names),
      split: serializeMatchupCounts(split.counts, split.names) };
    for (const mode of Object.values(report)) mode.totalTournaments = totals.tournaments;
    await writeFile(path.join(matchupDir, statsFileName(id)), `${JSON.stringify(report)}\n`);
  }
  console.log(`Generated tournament matchups for ${scopes.size} meta scopes.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
