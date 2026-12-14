import assert from 'node:assert/strict';
import test from 'node:test';
import { completePokemonSearch, indexPokemonStats, learnableMovesForRow, matchesPokemonSearch, pokemonSearchEntries, pokemonSearchSuggestions, searchTerms } from '../src/data/pokemonSearch.js';
import { countPokemonFilters, matchesPokemonFilters } from '../src/data/pokemonFilters.js';

const learnsets = { species: { raichu: [0], raichumegay: 'raichu', taurospaldeaaqua: [1, 2], basculegionf: [1] }, moves: ['zapcannon', 'wavecrash', 'closecombat'] };
const statsByName = indexPokemonStats([{ name: 'paldean tauros aqua breed', pokeApiName: 'tauros-paldea-aqua-breed', abilities: [{ name: 'anger-point' }] }]);
const tauros = { id: 'tauros-paldea-aqua', name: 'paldean tauros aqua breed', topSets: [{ attacks: ['close combat'] }] };
const mega = { id: 'raichu-mega-y', name: 'mega raichu y', megaStone: 'raichunite y', topAbilities: [{ ability: 'no guard' }], baseAbilities: [{ ability: 'lightning rod' }] };
const matches = (row, query, snapshot = learnsets) => matchesPokemonSearch(row, { terms: searchTerms(query), statsByName, learnsets: snapshot });

test('one search matches name, legal but unreported moves, and abilities together', () => {
  assert.ok(matches(tauros, 'tauros aqua'));
  assert.ok(matches(tauros, 'Wave Crash'));
  assert.ok(matches(tauros, 'Anger Point'));
  assert.ok(matches(tauros, 'tauros, wave crash, anger-point'));
  assert.equal(matches(tauros, 'tauros, zap cannon'), false);
});

test('Mega aliases and pre-Mega ability usage are available to search', () => {
  assert.deepEqual(learnableMovesForRow(mega, null, learnsets), ['zapcannon']);
  assert.ok(matches(mega, 'No Guard, Zap Cannon, Lightning Rod'));
});

test('fall back to reported moves without the learnset snapshot', () => {
  assert.ok(matches(tauros, 'close combat', null));
  assert.equal(matches(tauros, 'wave crash', null), false);
});

test('suggestions include matching moves and abilities once and complete only the last term', () => {
  const rows = [tauros, { ...tauros, id: 'another-tauros' }, mega];
  const entries = (row) => pokemonSearchEntries(row, statsByName, learnsets);
  const label = (name) => name;
  const suggest = (query) => pokemonSearchSuggestions(rows, query, entries, label, label);
  assert.deepEqual(suggest('tauros, w'), []);
  assert.deepEqual(suggest('tauros, wave').map(({ kind, id }) => [kind, id]), [['move', 'wavecrash']]);
  assert.deepEqual(suggest('anger').map(({ kind, id }) => [kind, id]), [['ability', 'angerpoint']]);
  assert.equal(suggest('raichu')[0].kind, 'pokemon');
  assert.equal(completePokemonSearch('tauros, wave', 'Wave Crash'), 'tauros, Wave Crash');
});

test('a selected suggestion matches the exact move or ability without changing earlier terms', () => {
  const terms = searchTerms('tauros, Wave Crash');
  assert.ok(matchesPokemonSearch(tauros, { terms, statsByName, learnsets, kind: 'move' }));
  assert.equal(matchesPokemonSearch(tauros, { terms, statsByName, learnsets, kind: 'ability' }), false);
  const rock = { id: 'test', name: 'test', topSets: [{ attacks: ['stealth rock'] }] };
  assert.ok(matches(rock, 'rock', null));
  assert.equal(matchesPokemonSearch(rock, { terms: ['rock'], statsByName, learnsets: null, kind: 'move' }), false);
});

test('a crowded species search still leaves room for matching moves and abilities', () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({ id: `mega-${i}`, name: `Mega ${i}`, abilities: ['mega sol'], topSets: [{ attacks: ['megahorn'] }] }));
  const entries = (row) => pokemonSearchEntries(row, statsByName, null);
  const suggestions = pokemonSearchSuggestions(rows, 'mega', entries, (name) => name, (name) => name);
  assert.equal(suggestions.length, 12);
  assert.deepEqual(new Set(suggestions.map(({ kind }) => kind)), new Set(['pokemon', 'ability', 'move']));
});

test('Pokédex entries are searchable by number or ability without tournament records', () => {
  const bulbasaur = { id: 'bulbasaur', name: 'Bulbasaur', dexNumber: 1, abilities: ['chlorophyll'], baseStats: { specialAttack: 65 } };
  assert.ok(matches(bulbasaur, '1, chlorophyll'));
  assert.ok(matchesPokemonFilters(bulbasaur, { types: [], ranges: { specialAttack: { min: '65', max: '65' } } }));
});

test('typing and inclusive stat and percentage ranges combine without treating missing data as zero', () => {
  const row = { typing: ['water', 'fighting'], championsStats: { speed: 120 }, usagePercent: 2.5, record: { winRate: 51 } };
  const filters = { types: ['water', 'fighting'], ranges: { speed: { min: '120', max: '130' }, usagePercent: { min: '2.5', max: '' }, winRate: { min: '', max: '' } } };
  assert.equal(countPokemonFilters(filters), 4);
  assert.ok(matchesPokemonFilters(row, filters));
  assert.equal(matchesPokemonFilters({ ...row, championsStats: undefined }, filters), false);
  assert.equal(matchesPokemonFilters(row, { ...filters, types: ['water', 'ghost'] }), false);
});
