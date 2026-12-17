import assert from 'node:assert/strict';
import test from 'node:test';
import { withMetaChampionStats, withPokedexMeta } from '../src/data/pokedexMeta.js';
import { matchesPokemonFilters } from '../src/data/pokemonFilters.js';
import { indexPokemonStats } from '../src/data/pokemonSearch.js';

test('Pokédex adds scoped tournament metrics and full detail data without replacing its catalog fields', () => {
  const base = { id: 'charizard', name: 'Charizard', dexNumber: 6, baseStats: { hp: 78 } };
  const mega = { id: 'charizard-mega-y', name: 'Mega Charizard Y', dexNumber: 6 };
  const unused = { id: 'bulbasaur', name: 'Bulbasaur', dexNumber: 1 };
  const report = { id: mega.id, name: 'mega charizard y', count: 17, usagePercent: 12, record: { winRate: 52 },
    topSets: [{ item: 'charizardite y' }], topAbilities: [{ ability: 'drought' }], baseAbilities: [{ ability: 'blaze' }] };
  const [baseRow, megaRow, unusedRow] = withPokedexMeta([base, mega, unused], [report], new Map());
  assert.equal(baseRow.baseStats, base.baseStats);
  assert.equal(baseRow.championsStats.hp, 98);
  assert.equal(unusedRow, unused);
  assert.equal(megaRow.dexNumber, 6);
  assert.equal(megaRow.name, mega.name);
  assert.equal(megaRow.count, 17);
  assert.equal(megaRow.usagePercent, 12);
  assert.equal(megaRow.record.winRate, 52);
  assert.equal(megaRow.topSets[0].item, 'charizardite y');
  assert.equal(megaRow.meta, report);
});

test('both views use the same Champions values for report overrides, forms, and catalog fallbacks', () => {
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
  const metaRows = withMetaChampionStats(report, stats, dex);
  const dexRows = withPokedexMeta(dex, report, stats);

  assert.deepEqual(dexRows.slice(0, 3).map((row) => row.championsStats), metaRows.map((row) => row.championsStats));
  assert.equal(dexRows[0].championsStats.speed, 171);
  assert.equal(dexRows[1].championsStats.attack, 132);
  assert.equal(dexRows[2].championsStats.speed, 74);
  assert.equal(dexRows[3].championsStats.speed, 65);
  assert.equal(dexRows[3].meta, undefined);
  const filters = { types: [], ranges: { speed: { min: '65', max: '65' } } };
  assert.ok(matchesPokemonFilters(dexRows[3], filters));
  assert.ok(!matchesPokemonFilters(dex[3], filters));
  assert.equal(withPokedexMeta(dex, metaRows, stats)[0].championsStats.speed, 171);
});

test('form aliases resolve to the right Pokédex entry without duplicating older report rows', () => {
  const dex = [
    { id: 'tauros', name: 'Tauros' },
    { id: 'tauros-paldea-aqua-breed', name: 'Tauros (Paldea Aqua Breed)' },
    { id: 'meowstic-male-mega', name: 'Mega Meowstic Male' },
  ];
  const name = 'paldean tauros aqua breed';
  const stats = indexPokemonStats([{ name, pokeApiName: dex[1].id }]);
  const rows = withPokedexMeta(dex, [
    { id: 'tauros-paldea-aqua', name, count: 42 },
    { id: dex[1].id, name, count: 2 },
    { id: 'meowstic-m-mega', name: 'mega meowstic-m', count: 12 },
  ], stats);
  assert.deepEqual(rows.map(({ count }) => count), [undefined, 42, 12]);
});
