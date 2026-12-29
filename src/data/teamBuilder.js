import { Sets, Teams } from '@pkmn/sets';
import { Generations, toID } from '@smogon/calc';
import { championsDamageGeneration, getChampionsDamageStats } from './championsDamage.js';
import { getChampionsBaseStats, maxPerStat, maxPoints, totalPoints } from './championsStatPoints.js';
import { readStatPoints } from './tournamentSpreads.js';
import { cleanPrepOpponent, cleanPrepPlans } from './matchupPrep.js';
import { getAdjustedCalcStats } from '../utils/championStats.js';
import { multiplierFor, typeList } from '../utils/typeMatchups.js';
import { getLearnsetMoveIds } from './championsLearnsets.js';
import { getObservedSpread, spreadStats } from './championsSpreads.js';
import { rankCalcMoveOptions } from './calcMoveOptions.js';
import { customNatureOptions, defaultChampionsSpread } from './defaultChampionsSpread.js';
import { readTransferScope, resolveTransferredSpread, resolveTransferSpecies, spreadOriginLabels, transferSpreadEntry } from './setTransfer.js';

export const slotCount = 6;
export const storageKey = 'vgc-pranksters:teams:v1';
export { getChampionsBaseStats, maxPerStat, maxPoints, totalPoints } from './championsStatPoints.js';
export const matchupOpponentLimit = 50;
export const statLabels = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
export const generation = Generations.get(9);
const megaStonesBySpecies = new Map([...generation.items].flatMap((item) =>
  Object.values(item.megaStone ?? {}).map((name) => [toID(name), item])));
export const natures = [...generation.natures, ...customNatureOptions].sort((a, b) => a.name.localeCompare(b.name));
const blankPoints = () => Object.fromEntries(spreadStats.map((stat) => [stat, 0]));
const asText = (value, max = 100) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const makeId = () => globalThis.crypto.randomUUID?.() ?? Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16)).join('-');

export function makeTeam(name = 'Untitled Team', slots = []) {
  return { id: makeId(), name, slots: Array.from({ length: slotCount }, (_, index) => slots[index] ?? null) };
}

function cleanMember(member) {
  if (!member || !asText(member.species) || !Array.isArray(member.moves ?? [])) throw new Error('A team member has invalid data.');
  const points = { ...blankPoints(), ...Object.fromEntries(spreadStats.filter((key) => member.points?.[key] != null).map((key) => [key, member.points[key]])) };
  if (Object.values(points).some((value) => !Number.isInteger(value) || value < 0 || value > maxPerStat)
    || totalPoints(points) > maxPoints) throw new Error(`${member.species} exceeds the Champions stat-point limits (32 per stat, 66 total).`);
  if (member.moves?.length > 4) throw new Error(`${member.species} has more than four moves.`);

  return {
    species: asText(member.species), nickname: asText(member.nickname, 32), item: asText(member.item), ability: asText(member.ability),
    nature: asText(member.nature), moves: Array.from({ length: 4 }, (_, index) => asText(member.moves?.[index])), points,
    ...(Object.hasOwn(spreadOriginLabels, member.spreadOrigin) && { spreadOrigin: member.spreadOrigin }),
    ...(member.spreadScope && { spreadScope: readTransferScope(member.spreadScope) }),
  };
}

function cleanTeam(team, id) {
  if (!Array.isArray(team?.slots) || team.slots.length > slotCount) throw new Error('Each team must have up to six slots.');
  const clean = makeTeam(asText(team.name, 64) || 'Untitled Team', team.slots.map((slot) => slot == null ? null : cleanMember(slot)));
  const plans = cleanPrepPlans(team.plans, clean.slots);
  return { ...clean, ...(id ? { id } : {}), ...(plans.length && { plans, activePlan: plans.find((plan) => plan.id === team.activePlan)?.id ?? plans[0].id }) };
}

export function readLibrary(storage) {
  const raw = storage.getItem(storageKey);
  if (!raw) return null;
  const saved = JSON.parse(raw);
  if (saved.version !== 1 || !Array.isArray(saved.teams) || !saved.teams.length) throw new Error('Saved teams could not be read.');
  return { teams: saved.teams.map((team) => cleanTeam(team, asText(team.id))), active: asText(saved.active) };
}

export function writeLibrary(storage, { teams, active }) {
  const saved = JSON.stringify({ version: 1, teams, active });
  if (storage.getItem(storageKey) !== saved) storage.setItem(storageKey, saved);
}

export function makeDamageCalcMember(config, calcName, scope) {
  const { species, item } = resolveTransferSpecies({ species: calcName, item: config.item },
    (name) => generation.species.get(toID(name)), generation);
  if (!species || species.isNonstandard) return null;
  const megaStone = megaStonesBySpecies.get(species.id);
  const ability = megaStone && Object.values(species.abilities ?? {}).some((name) => toID(name) === toID(config.ability))
    ? '' : config.ability;
  return cleanMember({
    ...config, species: species.id, item: megaStone ? megaStone.name : item?.name ?? config.item, ability,
    points: config.statPoints, spreadOrigin: config.spreadOrigin ?? 'edited', spreadScope: config.spreadScope ?? scope,
  });
}

function speciesClauseKey(id) {
  const species = generation.species.get(toID(id));
  return toID(species?.baseSpecies ?? species?.name ?? id);
}

export function teamDestinationBlocker(team, member) {
  if (team.slots.every(Boolean)) return 'Full';
  if (team.slots.some((entry) => entry && speciesClauseKey(entry.species) === speciesClauseKey(member.species))) {
    return 'Duplicate species';
  }
  return '';
}

export function saveDamageCalcMember(storage, teamId, member, name) {
  const { teams, active } = readLibrary(storage) ?? { teams: [], active: '' };
  const clean = cleanMember(member);
  const target = teamId ? teams.find(({ id }) => id === teamId) : makeTeam(`${name.slice(0, 59)} Team`);
  if (!target) throw new Error('That team is no longer available.');
  const blocker = teamDestinationBlocker(target, clean);
  if (blocker) throw new Error(`Cannot add to ${target.name}: ${blocker.toLowerCase()}.`);
  const slot = target.slots.indexOf(null);
  const next = { ...target, slots: target.slots.map((entry, index) => index === slot ? clean : entry) };
  writeLibrary(storage, { teams: teamId ? teams.map((team) => team.id === teamId ? next : team) : [...teams, next],
    active: active || next.id });
  return next;
}

export function getMemberStats(species, member) {
  const rawStats = getChampionsBaseStats(species);
  if (!rawStats) return null;
  return {
    base: getAdjustedCalcStats(rawStats),
    total: getChampionsDamageStats(rawStats, member.nature, member.points),
  };
}

export function buildTeamCatalog({ learnsets, usage, itemUsage, moveUsage, spreads, pokemonStats, metaScope }) {
  const megaById = new Map();
  for (const item of generation.items) {
    for (const [base, mega] of Object.entries(item.megaStone ?? {})) megaById.set(toID(mega), { base, item: item.name });
  }
  const megaAbilities = new Map((pokemonStats.mega?.pokemon ?? [])
    .filter((entry) => entry.ability && entry.verificationStatus !== 'pending-authoritative-source')
    .map((entry) => [toID(entry.id), generation.abilities.get(toID(entry.ability))?.name ?? entry.ability]));
  const entries = new Map((usage.pokemon ?? []).map((entry) => [toID(entry.id ?? entry.name), entry]));
  const speciesStats = new Map((pokemonStats.pokemon ?? []).map((entry) => [toID(entry.pokeApiName ?? entry.name), entry]));
  const species = [...generation.species].filter((entry) => !entry.isNonstandard && Object.hasOwn(learnsets.species, entry.id))
    .map((entry) => {
      const mega = megaById.get(entry.id);
      const base = mega ? generation.species.get(toID(mega.base)) : entry;
      const report = entries.get(entry.id);
      const abilityNames = [...new Set([
        ...Object.values(base?.abilities ?? {}),
        ...(speciesStats.get(base?.id)?.abilities ?? []).map(({ name }) => name.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())),
        ...(mega ? report?.baseAbilities ?? [] : report?.topAbilities ?? []).map(({ ability }) => generation.abilities.get(toID(ability))?.name),
      ].filter(Boolean))];
      const byId = new Map(abilityNames.map((ability) => [toID(ability), ability]));
      const abilities = [...byId.values()];
      const name = mega ? `Mega ${entry.name.replace(/-Mega(?=-|$)/, '').replaceAll('-', ' ')}` : entry.name;
      return { ...entry, name, showdownName: entry.name, report, mega, abilities, speciesClauseId: toID(base?.baseSpecies ?? base?.name ?? entry.name),
        megaAbility: mega ? megaAbilities.get(entry.id) ?? Object.values(entry.abilities ?? {})[0] : null };
    }).sort((a, b) => (b.report?.count ?? 0) - (a.report?.count ?? 0) || a.name.localeCompare(b.name));
  const byId = new Map(species.map((entry) => [entry.id, entry]));
  const lookup = new Map(species.flatMap((entry) => [[entry.id, entry], [toID(entry.name), entry]]));
  const matchupOpponents = [...entries]
    .sort(([aId, a], [bId, b]) => (b.count ?? 0) - (a.count ?? 0) || (a.name ?? aId).localeCompare(b.name ?? bId))
    .slice(0, matchupOpponentLimit)
    .map(([id]) => byId.get(id)).filter(Boolean);
  const items = [...new Set((itemUsage.items ?? []).map(({ name }) => generation.items.get(toID(name)))
    .filter((item) => item && !item.isNonstandard && !item.megaStone).map(({ name }) => name))].sort((a, b) => a.localeCompare(b));

  return { species, byId, lookup, items, learnsets, moveUsage: moveUsage?.species ?? {}, matchupOpponents, spreads, metaScope };
}

export function moveOptions(catalog, species) {
  if (!species) return [];
  const moves = getLearnsetMoveIds(catalog.learnsets, species.id).map((id) => generation.moves.get(id)).filter(Boolean);
  return rankCalcMoveOptions(moves, catalog.moveUsage[species.id]);
}

export function makeMember(catalog, species) {
  const report = species.report;
  const top = report?.topSets?.[0];
  const rankedMoves = moveOptions(catalog, species);
  const moves = [...new Set([...(top?.attacks ?? []).map((name) => rankedMoves.find((move) => move.id === toID(name))?.name).filter(Boolean),
    ...rankedMoves.filter((move) => move.isPopular).map((move) => move.name)])].slice(0, 4);
  const spread = getObservedSpread(catalog.spreads, report ?? species, [species.id]);
  const ability = species.abilities.find((name) => toID(name) === toID(species.mega ? report?.baseAbilities?.[0]?.ability : top?.ability));
  return cleanMember({
    species: species.id, ability: ability ?? species.abilities[0], item: species.mega?.item ?? catalog.items.find((name) => toID(name) === toID(top?.item)),
    nature: natures.find((nature) => nature.id === toID(spread?.nature))?.name ?? 'Serious', moves,
    points: spread?.points ? Object.fromEntries(spreadStats.map((stat, index) => [stat, spread.points[index]])) : blankPoints(),
  });
}

export function makeMetaBenchmarkSet(catalog, species) {
  const baseStats = getChampionsBaseStats(species);
  if (!baseStats) return null;
  const set = species.report?.topSets?.[0];
  const item = species.mega?.item ?? generation.items.get(toID(set?.item))?.name ?? set?.item ?? '';
  const ability = species.mega ? species.megaAbility : generation.abilities.get(toID(set?.ability))?.name ?? set?.ability ?? '';
  const observed = getObservedSpread(catalog.spreads, species.report ?? species, [species.id]);
  const fallback = defaultChampionsSpread(baseStats, (set?.attacks ?? [])
    .filter((move) => championsDamageGeneration.moves.get(toID(move))?.category === 'Status').length, toID(item));
  const observedNature = natures.find((nature) => toID(nature.name) === toID(observed?.nature));
  const observedPoints = readStatPoints(observed?.points);
  return {
    species, item, ability, nature: observedNature?.name ?? fallback.nature,
    points: observedPoints ? Object.fromEntries(spreadStats.map((stat, index) => [stat, observedPoints[index]])) : fallback.statPoints,
    moves: set?.attacks ?? [],
  };
}

export function makeTransferredMember(catalog, transfer, reports) {
  const { species, item } = resolveTransferSpecies(transfer, (name) => catalog.lookup.get(toID(name)), generation);
  if (!species) return null;
  const defaults = makeMember(catalog, species);
  const moves = transfer.moves?.map((move) => generation.moves.get(toID(move))?.name ?? move) ?? defaults.moves;
  const heldItem = species.mega?.item ?? (transfer.moves ? item?.name ?? transfer.item : defaults.item);
  const ability = transfer.moves ? species.abilities.find((value) => toID(value) === toID(transfer.ability))
    ?? (species.mega && toID(species.megaAbility) === toID(transfer.ability) ? ''
      : generation.abilities.get(toID(transfer.ability))?.name ?? transfer.ability) : defaults.ability;
  const observed = getObservedSpread(reports, transferSpreadEntry(transfer, species));
  const baseStats = getChampionsBaseStats(species);
  const fallback = defaultChampionsSpread(baseStats, moves.filter((move) => generation.moves.get(toID(move))?.category === 'Status').length, toID(heldItem));
  const spread = resolveTransferredSpread(transfer, observed, fallback, (name) => natures.find((nature) => toID(nature.name) === toID(name))?.name);
  return cleanMember({ ...defaults, ...spread, moves, ability, item: heldItem, spreadScope: transfer.scope });
}

export function exportShowdown(team, catalog) {
  return team.slots.filter(Boolean).map((member) => {
    const species = catalog.byId.get(member.species);
    return Sets.exportSet({
      species: species?.mega?.base ?? species?.showdownName ?? member.species, name: member.nickname,
      level: 50, item: member.item, ability: member.ability, nature: member.nature,
      moves: member.moves.filter(Boolean), evs: member.points,
    }).trimEnd();
  }).join('\n\n');
}

export function teamBackup(teams) {
  return JSON.stringify({ version: 1, teams: teams.map(({ name, slots, plans, activePlan }) => ({ name, slots, plans, activePlan })) }, null, 2);
}

function parseShowdown(input) {
  return Teams.importTeams(input.replace(/^(?:Stat Points|SPs?):/gim, 'EVs:')
    .replace(/^HP\+\/(Atk|SpA)- Nature[ \t]*$/gim, (_, stat) => `HPBoostMinus${stat} Nature`));
}

function showdownNature(value) {
  const id = toID(value);
  return ({ hpboostminusatk: 'HP+/Atk-', hpboostminusspa: 'HP+/SpA-' })[id] ?? generation.natures.get(id)?.name ?? value;
}

export function makeScoutedOpponent(catalog, team) {
  return team.slice(0, slotCount).flatMap((member) => {
    const { species, item } = resolveTransferSpecies({ species: member.species ?? member.id, name: member.name, item: member.item },
      (name) => catalog.lookup.get(toID(name)), generation);
    const pastedEvs = member.evs && spreadStats.map((stat) => member.evs[stat] ?? 0);
    const points = readStatPoints(member.points ?? member.statPoints ?? pastedEvs);
    const set = cleanPrepOpponent({ species: species?.id ?? member.species ?? member.id ?? member.name,
      name: species?.name ?? member.name ?? member.species, item: item?.name ?? member.item ?? species?.mega?.item,
      ability: generation.abilities.get(toID(member.ability))?.name ?? member.ability,
      nature: showdownNature(member.nature), points, evs: !points ? pastedEvs : undefined,
      moves: (member.attacks ?? member.moves ?? []).map((move) => generation.moves.get(toID(move))?.name ?? move) });
    return set ? [set] : [];
  });
}

export function importPrepOpponent(value, catalog) {
  const text = value.trim();
  if (!text || text.length > 20_000) throw new Error('Paste up to 20,000 characters of team text.');
  const simple = text.split(/[\r\n/,]+/).map((line) => line.trim()).filter(Boolean);
  if (simple.every((name) => catalog.lookup.has(toID(name)))) {
    if (simple.length > slotCount) throw new Error('An opponent team can have up to six Pokemon.');
    return { opponent: makeScoutedOpponent(catalog, simple.map((species) => ({ species }))) };
  }
  if (!/(?:@|\||^===|^\s*[-~]\s|^\s*(?:Ability|Level|EVs|SPs?|Stat Points|IVs)\s*:|\bNature\s*$)/im.test(text)) {
    throw new Error('The list contains a Pokemon not found in the Champions roster.');
  }
  const parsed = parseShowdown(text);
  if (parsed.length !== 1 || !parsed[0].team.length || parsed[0].team.length > slotCount) throw new Error('Paste one team with up to six Pokemon.');
  const opponent = makeScoutedOpponent(catalog, parsed[0].team.map((set) => ({ ...set,
    species: set.gender === 'F' && catalog.lookup.has(`${toID(set.species)}f`) ? `${toID(set.species)}f` : set.species,
    name: set.species,
    item: set.item || 'No Item',
  })));
  if (opponent.length !== parsed[0].team.length || opponent.some((entry) => !catalog.byId.has(entry.species))) {
    throw new Error('The paste contains a Pokemon not found in the Champions roster.');
  }
  return { opponent, title: asText(parsed[0].name, 64) };
}

export function importTeams(text, catalog) {
  const input = text.trim();
  if (!input || input.length > 2_000_000) throw new Error('Choose a team file or paste team text (up to 2 MB).');
  if (input.startsWith('{')) {
    const backup = JSON.parse(input);
    if (backup.version !== 1 || !Array.isArray(backup.teams) || !backup.teams.length) throw new Error('This is not a Team Builder backup.');
    return backup.teams.map(cleanTeam);
  }

  const parsed = parseShowdown(input);
  if (!parsed.length) throw new Error('No Showdown teams found.');
  return parsed.map(({ name, team }) => {
    if (!team.length || team.length > slotCount) throw new Error('Each team needs one to six Pokemon.');
    return makeTeam(asText(name, 64) || 'Imported Team', team.map((set) => {
      const genderedId = set.gender === 'F' ? `${toID(set.species)}f` : '';
      const original = catalog.lookup.get(genderedId) ?? catalog.lookup.get(toID(set.species));
      if (!original) throw new Error(`Pokemon not found in the Champions roster: ${set.species || 'unknown'}.`);
      const item = generation.items.get(toID(set.item));
      const mega = Object.entries(item?.megaStone ?? {}).find(([base]) => toID(base) === original.id);
      const species = catalog.byId.get(toID(mega?.[1])) ?? original;
      const ability = species.abilities.find((name) => toID(name) === toID(set.ability));
      return cleanMember({
        species: species.id, nickname: set.name, item: item?.name ?? (set.item || species.mega?.item),
        ability: ability ?? (species.mega && toID(set.ability) === toID(species.megaAbility) ? species.abilities[0] : set.ability),
        nature: showdownNature(set.nature),
        moves: set.moves?.map((move) => generation.moves.get(toID(move))?.name ?? move), points: set.evs,
      });
    }));
  });
}

export function teamCoverage(slots, catalog) {
  const members = slots.filter(Boolean).map((member) => ({ member, species: catalog.byId.get(member.species) })).filter(({ species }) => species);
  return [...generation.types].filter(({ name }) => name !== '???' && name !== 'Stellar').map(({ name, effectiveness }) => {
    let weak = 0;
    let resist = 0;
    let hits = 0;
    for (const { member, species } of members) {
      const multiplier = species.types.reduce((power, type) => power * (effectiveness[type] ?? 1), 1);
      if (multiplier > 1) weak += 1;
      if (multiplier < 1) resist += 1;
      if (member.moves.some((moveName) => {
        const move = generation.moves.get(toID(moveName));
        return move && move.category !== 'Status' && (generation.types.get(toID(move.type))?.effectiveness[name] ?? 1) > 1;
      })) hits += 1;
    }
    return { name, weak, resist, hits };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

const matchupTiers = new Map([0, 0.25, 0.5, 1, 2, 4].map((value, index) => [value, index]));

function matchupTyping(species) {
  const types = species.report?.typing?.length ? species.report.typing
    : championsDamageGeneration.species.get(species.id)?.types ?? species.types ?? [];
  return [...new Set(types.map(toID))].filter((type) => typeList.includes(type));
}

function matchupMoves(names) {
  return names.flatMap((name) => {
    const id = toID(name);
    const champions = championsDamageGeneration.moves.get(id);
    const standard = generation.moves.get(id);
    const type = toID(champions?.type ?? standard?.type);
    const category = champions?.category ?? standard?.category;
    return typeList.includes(type) && ['Physical', 'Special'].includes(category)
      ? [{ id, name: champions?.name ?? standard.name, type }]
      : [];
  });
}

function bestTypeHit(attackTypes, defenseTypes) {
  return attackTypes.length ? Math.max(...attackTypes.map((type) => multiplierFor(type, defenseTypes))) : null;
}

export function getWorstMatchups(slots, catalog) {
  const team = slots.flatMap((member) => {
    const species = member && catalog.byId.get(member.species);
    const types = species ? matchupTyping(species) : [];
    return types.length ? [{ species, name: member.nickname || species.name, types,
      attackTypes: [...new Set(matchupMoves(member.moves).map(({ type }) => type))] }] : [];
  });
  if (!team.length) return [];

  return catalog.matchupOpponents.flatMap((species) => {
    const commonSet = species.report?.topSets?.[0];
    if (!commonSet?.attacks?.length) return [];
    const types = matchupTyping(species);
    const moves = matchupMoves(commonSet.attacks);
    if (!types.length || !moves.length) return [];
    const attackTypes = [...new Set(moves.map(({ type }) => type))];
    const members = team.map(({ species, name, types: defenseTypes, attackTypes: offenseTypes }) => ({
      species, name,
      outgoing: bestTypeHit(offenseTypes, types),
      incoming: bestTypeHit(attackTypes, defenseTypes),
    }));
    const bestHits = members.flatMap(({ outgoing }) => outgoing === null ? [] : [outgoing]);
    // An empty moveslot gives no offensive information. Treat it as neutral for ranking only.
    const score = members.reduce((sum, { incoming, outgoing }) => (
      sum + matchupTiers.get(incoming) - matchupTiers.get(outgoing ?? 1)
    ), 0);
    const answers = members.filter(({ incoming, outgoing }) => incoming <= 1 && outgoing > 1).length;
    return score > 0 ? [{ species, types, moves, members, score, answers,
      bestHit: bestHits.length ? Math.max(...bestHits) : null,
      weak: members.filter(({ incoming }) => incoming > 1).length }] : [];
  }).sort((a, b) => b.score - a.score || a.answers - b.answers || (b.species.report.count ?? 0) - (a.species.report.count ?? 0)
    || a.species.name.localeCompare(b.species.name));
}
