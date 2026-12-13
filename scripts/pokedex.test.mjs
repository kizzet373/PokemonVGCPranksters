import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { championsPokedex, parseChampionsRoster } from './champions-pokedex-roster.mjs';
import { learnableMovesForRow } from '../src/data/pokemonSearch.js';

test('the Pokédex contains Champions entries with stable National Dex numbers and form IDs', async () => {
  const { pokemon, rosterSource } = JSON.parse(await readFile(new URL('../public/data/pokedex.json', import.meta.url), 'utf8'));
  const numbers = [...new Set(pokemon.map(({ dexNumber }) => dexNumber))];
  assert.match(rosterSource, /champions\/formats-data\.ts$/);
  assert.ok(numbers.length >= 250);
  assert.ok(numbers.every((number, index) => index === 0 || number > numbers[index - 1]));
  assert.equal(new Set(pokemon.map(({ id }) => id)).size, pokemon.length);
  assert.ok(pokemon.every(({ championsId }) => championsId));
  assert.deepEqual(pokemon.find(({ id }) => id === 'venusaur').typing, ['grass', 'poison']);
  assert.ok(pokemon.some(({ id }) => id === 'wigglytuff'));
  assert.ok(!pokemon.some(({ id }) => ['bulbasaur', 'mewtwo', 'charizard-gmax'].includes(id)));
  assert.equal(pokemon.find(({ id }) => id === 'charizard-mega-x').dexNumber, 6);
  assert.equal(pokemon.find(({ id }) => id === 'meowstic-female-mega').name, 'Mega Meowstic Female');
  const learnsets = JSON.parse(await readFile(new URL('../public/data/champions-learnsets.json', import.meta.url), 'utf8'));
  const aquaTauros = pokemon.find(({ id }) => id === 'tauros-paldea-aqua-breed');
  assert.ok(learnableMovesForRow(aquaTauros, null, learnsets).includes('wavecrash'));
});

test('roster filtering uses each form independently and handles upstream ID aliases', () => {
  const roster = parseChampionsRoster(`export const FormatsData = {
    charizard: { tier: 'RU' }, charizardmegas: { isNonstandard: null, tier: 'RU' },
    charizardgmax: { isNonstandard: 'Past', tier: 'Illegal' },
    taurospaldeaaqua: { tier: 'RU' }, bulbasaur: { tier: 'Illegal' },
  };`);
  const rows = ['charizard', 'charizard-mega-s', 'charizard-gmax', 'tauros-paldea-aqua-breed', 'bulbasaur'].map((id) => ({ id }));
  assert.deepEqual(championsPokedex(rows, roster).map(({ id }) => id), ['charizard', 'charizard-mega-s', 'tauros-paldea-aqua-breed']);
  assert.throws(() => parseChampionsRoster('export const changed = {}'), /Invalid Champions roster/);
});
