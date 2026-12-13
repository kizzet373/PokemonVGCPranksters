import { readFile, rename, writeFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { championsPokedex, parseChampionsRoster } from './champions-pokedex-roster.mjs';

const root = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const licenseUrl = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/LICENSE.md';
const rosterPath = 'data/mods/champions/formats-data.ts';
const rosterSource = `https://github.com/smogon/pokemon-showdown/blob/master/${rosterPath}`;
const names = ['pokemon', 'pokemon_species', 'pokemon_species_names', 'pokemon_types', 'pokemon_stats', 'pokemon_abilities', 'abilities', 'types'];
const output = new URL('../public/data/pokedex.json', import.meta.url);
const temporary = new URL('pokedex.json.tmp', output);
async function readSource(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(25_000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

const [roster, entries] = await Promise.all([
  readSource(`https://raw.githubusercontent.com/smogon/pokemon-showdown/master/${rosterPath}`).then(parseChampionsRoster),
  Promise.all(names.map(async (name) => [name, parse(await readSource(`${root}${name}.csv`), { columns: true, skip_empty_lines: true })])),
]).catch(async (error) => {
  const previous = await readFile(output, 'utf8').then(JSON.parse).catch(() => null);
  if (previous?.rosterSource !== rosterSource || !previous.pokemon?.length) throw error;
  console.warn(`Kept the existing Champions Pokédex: ${error.message}`);
  return [];
});
if (!entries) process.exit(0);
const tables = Object.fromEntries(entries);

const identifiers = (rows) => new Map(rows.map(({ id, identifier }) => [id, identifier]));
const englishNames = new Map(tables.pokemon_species_names.filter(({ local_language_id }) => local_language_id === '9')
  .map(({ pokemon_species_id, name }) => [pokemon_species_id, name]));
const speciesIds = identifiers(tables.pokemon_species);
const typeIds = identifiers(tables.types);
const abilityIds = identifiers(tables.abilities);
const statKeys = ['hp', 'attack', 'defense', 'specialAttack', 'specialDefense', 'speed'];

function group(rows) {
  const result = new Map();
  for (const row of rows) {
    if (!result.has(row.pokemon_id)) result.set(row.pokemon_id, []);
    result.get(row.pokemon_id).push(row);
  }
  return result;
}

const types = group(tables.pokemon_types);
const stats = group(tables.pokemon_stats);
const abilities = group(tables.pokemon_abilities);
const titleCase = (value) => value.replace(/(?:^|-)([a-z])/g, (match, letter) => `${match.startsWith('-') ? ' ' : ''}${letter.toUpperCase()}`);
const pokemon = tables.pokemon.flatMap(({ id, identifier, species_id, is_default }) => {
  const species = speciesIds.get(species_id);
  const english = englishNames.get(species_id) ?? titleCase(species ?? identifier);
  const form = species && identifier.startsWith(`${species}-`) ? identifier.slice(species.length + 1) : '';
  const formParts = form.split('-');
  const mega = formParts.includes('mega');
  const megaVariant = titleCase(formParts.filter((part) => part !== 'mega').join('-'));
  const name = is_default === '1' ? english : mega
    ? `Mega ${english}${megaVariant ? ` ${megaVariant}` : ''}`
    : form ? `${english} (${titleCase(form)})` : titleCase(identifier);
  const typing = (types.get(id) ?? []).sort((a, b) => a.slot - b.slot).map(({ type_id }) => typeIds.get(type_id)).filter(Boolean);
  const baseStats = Object.fromEntries((stats.get(id) ?? []).map(({ stat_id, base_stat }) => [statKeys[Number(stat_id) - 1], Number(base_stat)]));
  if (!typing.length || !statKeys.every((stat) => Number.isFinite(baseStats[stat]))) return [];
  return [{ id: identifier, pokeApiId: Number(id), dexNumber: Number(species_id), name, typing, baseStats,
    abilities: (abilities.get(id) ?? []).sort((a, b) => a.slot - b.slot).map(({ ability_id }) => abilityIds.get(ability_id)).filter(Boolean) }];
}).sort((a, b) => a.dexNumber - b.dexNumber || a.pokeApiId - b.pokeApiId);

if (new Set(pokemon.map(({ dexNumber }) => dexNumber)).size < 1000 || new Set(pokemon.map(({ id }) => id)).size !== pokemon.length) {
  throw new Error('Incomplete or invalid Pokédex source');
}

const eligible = championsPokedex(pokemon, roster);
if (eligible.length < 250) throw new Error('Champions roster returned too few supported forms');
const matched = new Set(eligible.map(({ championsId }) => championsId));
const missing = [...roster].filter((id) => !matched.has(id));
if (missing.length) console.warn(`No PokéAPI form matched these Champions IDs: ${missing.join(', ')}`);

const license = 'pokedex-data-license.txt';
const next = `${JSON.stringify({ source: 'https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv', license,
  rosterSource, rosterLicense: 'champions-learnsets-license.txt', pokemon: eligible })}\n`;
const licenseFile = new URL(license, output);
if (!await readFile(licenseFile, 'utf8').catch((error) => { if (error.code !== 'ENOENT') throw error; return null; })) {
  await writeFile(licenseFile, await readSource(licenseUrl));
}
if (next !== await readFile(output, 'utf8').catch((error) => { if (error.code !== 'ENOENT') throw error; return null; })) {
  await writeFile(temporary, next);
  await rename(temporary, output);
}
console.log(`Pokedex: ${eligible.length} Champions Pokemon and forms`);
