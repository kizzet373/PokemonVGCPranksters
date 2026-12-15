import assert from 'node:assert/strict';
import test from 'node:test';
import { makePrepBenchmarkSet } from '../src/data/prepBenchmark.js';
import { getSpeedBenchmark } from '../src/data/speedBenchmark.js';
import { getBenchmarkMove, getDamageBenchmark, makeBenchmarkCombatant } from '../src/data/damageBenchmark.js';
import { buildTeamCatalog, importPrepOpponent } from '../src/data/teamBuilder.js';

const catalog = buildTeamCatalog({
  learnsets: { species: { rillaboom: [0], incineroar: [0], raichu: [0], raichumegay: 'raichu' }, moves: ['protect'] },
  usage: { pokemon: [{ id: 'rillaboom', topSets: [{ item: 'assault vest', ability: 'grassy surge', attacks: ['wood hammer', 'grassy glide'] }] }] },
  itemUsage: {}, pokemonStats: { mega: { pokemon: [{ id: 'raichu-mega-y', ability: 'No Guard' }] } },
  spreads: { showdown: { species: { rillaboom: ['adamant', [32, 32, 0, 0, 0, 2]] } } },
});
const empty = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const tournament = { tournament: '1000072' };

test('preserves every published part of a scouted set, not the meta set', () => {
  const result = makePrepBenchmarkSet(catalog, { species: 'rillaboom', item: 'Miracle Seed', ability: 'Grassy Surge',
    nature: 'jolly', points: [18, 25, 1, 0, 9, 13], moves: ['Wood Hammer', 'High Horsepower', 'Grassy Glide', 'Fake Out'],
  }, { source: tournament, index: 2 });
  assert.equal(result.key, 'prep-2');
  assert.equal(result.item, 'Miracle Seed');
  assert.equal(result.nature, 'Jolly');
  assert.equal(result.points.spe, 13);
  assert.deepEqual(result.moves, ['Wood Hammer', 'High Horsepower', 'Grassy Glide', 'Fake Out']);
  for (const key of ['nature', 'points', 'ability', 'item', 'moves']) assert.equal(result.provenance[key], 'Published');
  const member = { nature: 'Serious', points: empty, ability: 'Blaze' };
  assert.equal(getSpeedBenchmark(member, catalog.byId.get('incineroar'), { ...result, points: result.points.spe }).theirs, 129);
  const survival = getDamageBenchmark({ mode: 'survive', member: makeBenchmarkCombatant(catalog.byId.get('incineroar'), member),
    opponent: makeBenchmarkCombatant(result.species, result), move: getBenchmarkMove(result.moves[0]) });
  assert.ok(survival.current.max > 0);
});

test('keeps partial provenance and does not treat pasted EVs as Champions points', () => {
  const result = makePrepBenchmarkSet(catalog, { species: 'rillaboom', item: 'Choice Scarf', nature: 'adamant',
    moves: ['Wood Hammer'], evs: [252, 252, 0, 0, 0, 4] });
  assert.equal(result.provenance.nature, 'Pasted');
  assert.equal(result.provenance.points, 'Estimated');
  assert.equal(result.provenance.moves, 'Partial');
  assert.equal(result.provenance.incompatibleEvs, true);
  assert.equal(result.points.spe, 32);
  assert.equal(result.item, 'Choice Scarf');
  assert.equal(result.ability, 'Grassy Surge');
  assert.equal(result.provenance.ability, 'Estimated');
});

test('uses the correct Mega ability and preserves a known empty item and zero points', () => {
  const mega = makePrepBenchmarkSet(catalog, { species: 'raichumegay', item: 'Raichunite Y', ability: 'Static' }, { source: tournament });
  assert.equal(mega.ability, 'No Guard');
  assert.equal(mega.provenance.ability, 'Mega');
  const result = makePrepBenchmarkSet(catalog, { species: 'rillaboom', item: 'No Item', points: [0, 0, 0, 0, 0, 0] });
  assert.equal(result.item, '');
  assert.equal(result.provenance.item, 'Pasted');
  assert.deepEqual(result.points, empty);
  assert.equal(makePrepBenchmarkSet(catalog, { species: 'unknown' }), null);
});

test('itemless Showdown pastes use no item in either benchmark while names-only lists can estimate', () => {
  const paste = importPrepOpponent('Rillaboom\nAbility: Grassy Surge\nSPs: 0 HP\nSerious Nature\n- Wood Hammer', catalog).opponent[0];
  const pasted = makePrepBenchmarkSet(catalog, paste);
  const names = makePrepBenchmarkSet(catalog, importPrepOpponent('Rillaboom', catalog).opponent[0]);
  assert.equal(pasted.item, '');
  assert.equal(pasted.provenance.item, 'Pasted');
  assert.equal(names.item, 'Assault Vest');
  assert.equal(names.provenance.item, 'Estimated');
  assert.equal(makeBenchmarkCombatant(pasted.species, pasted).item, '');
});

test('old itemless pastes stay itemless; unreported or unsupported items are not replaced', () => {
  const legacy = makePrepBenchmarkSet(catalog, { species: 'rillaboom', nature: 'Serious', item: '', moves: ['Wood Hammer'] });
  assert.equal(legacy.item, '');
  assert.equal(legacy.provenance.item, 'Pasted');
  const standings = makePrepBenchmarkSet(catalog, { species: 'rillaboom', item: '' }, { source: tournament });
  assert.equal(standings.item, '');
  assert.equal(standings.provenance.item, 'Unavailable');
  const unsupported = makePrepBenchmarkSet(catalog, { species: 'rillaboom', item: 'Unsupported Item' });
  assert.equal(unsupported.item, '');
  assert.equal(unsupported.provenance.item, 'Unavailable');
});
