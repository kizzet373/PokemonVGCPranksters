import assert from 'node:assert/strict';
import test from 'node:test';
import { mergePokemonCatalog } from '../src/data/pokedexMeta.js';
import { matchesPokemonFilters } from '../src/data/pokemonFilters.js';
import { indexPokemonStats } from '../src/data/pokemonSearch.js';

test('the catalog extends the tournament report without replacing its IDs or metrics', () => {
  const base = { id: 'charizard', name: 'Charizard', dexNumber: 6, baseStats: { hp: 78 } };
  const mega = { id: 'charizard-mega-y', name: 'Mega Charizard Y', dexNumber: 6 };
  const unused = { id: 'bulbasaur', name: 'Bulbasaur', dexNumber: 1 };
  const report = { id: mega.id, name: 'mega charizard y', count: 17, usagePercent: 12, record: { winRate: 52 },
    topSets: [{ item: 'charizardite y' }], topAbilities: [{ ability: 'drought' }], baseAbilities: [{ ability: 'blaze' }] };
  const [megaRow, baseRow, unusedRow] = mergePokemonCatalog([report], [base, mega, unused], new Map());
  assert.equal(baseRow.baseStats, base.baseStats);
  assert.equal(baseRow.championsStats.hp, 98);
  assert.equal(unusedRow.id, unused.id);
  assert.equal(megaRow.catalog.dexNumber, 6);
  assert.equal(megaRow.name, report.name);
  assert.equal(megaRow.count, 17);
  assert.equal(megaRow.usagePercent, 12);
  assert.equal(megaRow.record.winRate, 52);
  assert.equal(megaRow.topSets[0].item, 'charizardite y');
  assert.equal(megaRow.catalog, mega);
  assert.equal(baseRow.count, undefined);
});

test('merged rows use Champions values for report overrides, forms, and catalog fallbacks', () => {
  const dex = [
    { id: 'garchomp-mega-z', name: 'Mega Garchomp Z', baseStats: { speed: 149 } },
    { id: 'basculegion', name: 'Basculegion', baseStats: { attack: 110 } },
    { id: 'gourgeist-super', name: 'Gourgeist (Super Size)', baseStats: { speed: 54 } },
    { id: 'bulbasaur', name: 'Bulbasaur', baseStats: { speed: 45 } },
  ];
  const report = [
    { id: 'garchomp-mega-z', name: 'mega garchomp z', baseStats: { spe: 151 } },
    { id: 'basculegion', name: 'basculegion' },
    { id: 'gourgeist-super-size', name: 'gourgeist [super size]' },
  ];
  const stats = indexPokemonStats([{ name: 'basculegion', baseStats: { attack: 112 } }]);
  const rows = mergePokemonCatalog(report, dex, stats);

  assert.equal(rows[0].championsStats.speed, 171);
  assert.equal(rows[1].championsStats.attack, 132);
  assert.equal(rows[2].championsStats.speed, 74);
  assert.equal(rows[3].championsStats.speed, 65);
  assert.equal(rows[3].count, undefined);
  const filters = { types: [], ranges: { speed: { min: '65', max: '65' } } };
  assert.ok(matchesPokemonFilters(rows[3], filters));
  assert.ok(!matchesPokemonFilters(dex[3], filters));
  assert.equal(mergePokemonCatalog(rows.slice(0, 3), dex, stats)[0].championsStats.speed, 171);
});

test('form aliases avoid adding extra catalog rows while preserving reported IDs', () => {
  const dex = [
    { id: 'tauros', name: 'Tauros', pokeApiId: 128 },
    { id: 'tauros-paldea-aqua-breed', name: 'Tauros (Paldea Aqua Breed)' },
    { id: 'meowstic-male-mega', name: 'Mega Meowstic Male' },
  ];
  const name = 'paldean tauros aqua breed';
  const stats = indexPokemonStats([{ name, pokeApiName: dex[1].id }]);
  const rows = mergePokemonCatalog([
    { id: 'tauros-paldea-aqua', name, count: 42 },
    { id: dex[1].id, name, count: 2 },
    { id: 'meowstic-m-mega', name: 'mega meowstic-m', count: 12 },
    { id: '128', name: 'tauros', count: 4 },
  ], dex, stats);
  assert.deepEqual(rows.map(({ catalog }) => catalog?.id), [dex[1].id, dex[1].id, dex[2].id, dex[0].id]);
  assert.deepEqual(rows.map(({ count }) => count), [42, 2, 12, 4]);
});
