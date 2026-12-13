import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTeamCatalog, exportShowdown, getMemberStats, importTeams, makeMember, makeTeam, readLibrary, storageKey, teamBackup, teamCoverage } from '../src/data/teamBuilder.js';

const catalog = buildTeamCatalog({
  learnsets: { species: { raichu: [0], raichumegay: 'raichu', rillaboom: [0, 1], indeedeef: [0] }, moves: ['protect', 'woodhammer'] },
  usage: { pokemon: [{ id: 'rillaboom', topSets: [{ ability: 'grassy surge', item: 'assault vest', attacks: ['wood hammer', 'surf'] }] }] },
  itemUsage: { items: [{ name: 'assault vest' }, { name: 'raichunite y' }] },
  pokemonStats: {}, moveUsage: null, spreads: { community: { species: { raichumegay: ['timid', [26, 0, 14, 0, 0, 26]] } } },
});

test('defaults use Champions learnsets, held stones and observed points', () => {
  const raichu = makeMember(catalog, catalog.byId.get('raichumegay'));
  assert.equal(raichu.item, 'Raichunite Y');
  assert.equal(raichu.nature, 'Timid');
  assert.equal(raichu.points.def, 14);
  const rillaboom = makeMember(catalog, catalog.byId.get('rillaboom'));
  assert.equal(rillaboom.item, 'Assault Vest');
  assert.deepEqual(rillaboom.moves, ['Wood Hammer', '', '', '']);
});

test('Showdown export/import preserves Mega identity, base ability, nickname, and points', () => {
  const member = { ...makeMember(catalog, catalog.byId.get('raichumegay')), ability: 'Lightning Rod', nickname: 'Sparky' };
  const team = makeTeam('Example', [member]);
  const text = exportShowdown(team, catalog);
  assert.match(text, /Sparky \(Raichu\) @ Raichunite Y/);
  assert.deepEqual(importTeams(text, catalog)[0].slots, team.slots);
  assert.equal(importTeams('Indeedee (F)\n- Protect', catalog)[0].slots[0].species, 'indeedeef');
});

test('team imports validate size and Champions points, including explicit SPs', () => {
  const valid = importTeams('Rillaboom\nSPs: 32 HP / 32 Atk / 2 Spe\nAdamant Nature\n- Wood Hammer', catalog);
  assert.equal(valid[0].slots[0].points.spe, 2);
  assert.throws(() => importTeams('Rillaboom\nEVs: 32 HP / 32 Atk / 3 Spe', catalog), /stat-point limits/);
  assert.throws(() => importTeams(Array(7).fill('Rillaboom').join('\n\n'), catalog), /one to six/);
  assert.throws(() => importTeams('Unrecognized species\n- Protect', catalog), /not found/);
});

test('the backup preserves names and slot positions without reusing local IDs', () => {
  const team = makeTeam('My Squad', [null, makeMember(catalog, catalog.byId.get('rillaboom'))]);
  const roundTrip = importTeams(teamBackup([team]), catalog)[0];
  assert.notEqual(roundTrip.id, team.id);
  assert.equal(roundTrip.name, team.name);
  assert.deepEqual(roundTrip.slots, team.slots);
  const storage = new Map([[storageKey, JSON.stringify({ version: 1, teams: [team], active: team.id })]]);
  assert.deepEqual(readLibrary({ getItem: (key) => storage.get(key) }), { teams: [team], active: team.id });
});

test('coverage counts the Pokemon typing and damaging moves', () => {
  const coverage = teamCoverage([makeMember(catalog, catalog.byId.get('rillaboom'))], catalog);
  assert.equal(coverage.find(({ name }) => name === 'Fire').weak, 1);
  assert.equal(coverage.find(({ name }) => name === 'Water').resist, 1);
  assert.equal(coverage.find(({ name }) => name === 'Water').hits, 1);
});

test('member stats show Champions-adjusted bases and apply level, investments and nature to totals', () => {
  const rillaboom = catalog.byId.get('rillaboom');
  const member = importTeams('Rillaboom\nSPs: 32 HP / 32 Atk / 2 Spe\nAdamant Nature', catalog)[0].slots[0];
  const stats = getMemberStats(rillaboom, member);
  assert.deepEqual(stats.base, { hp: 120, atk: 145, def: 110, spa: 80, spd: 90, spe: 105 });
  assert.deepEqual(stats.total, { hp: 207, atk: 194, def: 110, spa: 72, spd: 90, spe: 107 });
  assert.equal(getMemberStats(rillaboom, { ...member, nature: 'Serious' }).total.atk, 177);
  assert.equal(getMemberStats(catalog.byId.get('raichumegay'), member).base.spa, 180);
});
