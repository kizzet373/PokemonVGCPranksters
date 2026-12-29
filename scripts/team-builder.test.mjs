import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTeamCatalog, exportShowdown, getMemberStats, getWorstMatchups, importTeams, makeDamageCalcMember, makeMember, makeTeam, makeTransferredMember, readLibrary, saveDamageCalcMember, storageKey, teamBackup, teamCoverage, writeLibrary } from '../src/data/teamBuilder.js';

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

test('transferred Mega keeps its reported base ability and its published spread in backups', () => {
  const member = makeTransferredMember(catalog, {
    species: 'raichu', item: 'raichunite y', ability: 'static', moves: ['protect'],
    points: [2, 0, 0, 32, 0, 32], nature: 'timid', scope: { month: '2026-10', format: 'm-c' },
  });
  assert.equal(member.species, 'raichumegay');
  assert.equal(member.ability, 'Static');
  assert.equal(member.spreadOrigin, 'published');
  assert.equal(member.points.spa, 32);
  assert.deepEqual(importTeams(teamBackup([makeTeam('Imported', [member])]), catalog)[0].slots[0], member);
});

test('Damage Calc sets save into the selected team without changing battle settings or other teams', () => {
  const stored = new Map();
  const storage = { getItem: (key) => stored.get(key), setItem: (key, value) => stored.set(key, value) };
  const active = makeTeam('Active');
  const target = makeTeam('Destination', [makeMember(catalog, catalog.byId.get('rillaboom'))]);
  writeLibrary(storage, { teams: [active, target], active: active.id });
  const member = makeDamageCalcMember({
    ability: 'Static', item: '', moves: ['Protect', '', 'Thunderbolt', ''], nature: 'Timid',
    statPoints: { spa: 32, spe: 32 }, boosts: { spe: 2 }, battleModifiers: { status: 'brn' },
  }, 'Raichu', { id: 'full' });
  assert.equal(member.item, '');
  assert.equal(member.ability, 'Static');
  assert.equal(member.nature, 'Timid');
  assert.equal(member.points.spe, 32);
  assert.equal(member.spreadOrigin, 'edited');
  assert.equal(member.boosts, undefined);
  assert.equal(member.battleModifiers, undefined);
  saveDamageCalcMember(storage, target.id, member, 'Raichu');
  const saved = readLibrary(storage);
  assert.equal(saved.active, active.id);
  assert.deepEqual(saved.teams[0], active);
  assert.deepEqual(saved.teams[1].slots[0], target.slots[0]);
  assert.deepEqual(saved.teams[1].slots[1], member);
  const before = stored.get(storageKey);
  const mega = makeDamageCalcMember({ ...member, ability: 'No Guard', statPoints: member.points }, 'Raichu-Mega-Y');
  assert.equal(mega.species, 'raichumegay');
  assert.equal(mega.item, 'Raichunite Y');
  assert.equal(mega.ability, '');
  assert.throws(() => saveDamageCalcMember(storage, target.id, mega, 'Mega Raichu Y'), /duplicate species/i);
  assert.throws(() => saveDamageCalcMember(storage, 'missing', member, 'Raichu'), /no longer available/i);
  assert.equal(stored.get(storageKey), before);
  assert.equal(saveDamageCalcMember(storage, '', mega, 'Mega Raichu Y').slots[0].species, mega.species);
});

test('Damage Calc does not overwrite a full or unreadable saved team', () => {
  const member = makeDamageCalcMember({ item: '', moves: [], statPoints: {}, nature: 'Serious' }, 'Raichu');
  const full = makeTeam('Full', Array(6).fill(member));
  const storage = { getItem: () => JSON.stringify({ version: 1, teams: [full], active: full.id }),
    setItem: () => assert.fail('Full teams must not be overwritten') };
  assert.throws(() => saveDamageCalcMember(storage, full.id, member, 'Raichu'), /full/i);
  assert.throws(() => saveDamageCalcMember({ ...storage, getItem: () => '{' }, '', member, 'Raichu'));
});

test('Showdown text round-trips an estimated HP-boosting Champions nature', () => {
  const member = makeTransferredMember(catalog, { species: 'rillaboom', item: 'focus sash', moves: ['protect'] });
  assert.equal(member.nature, 'HP+/SpA-');
  assert.equal(member.spreadOrigin, 'estimated');
  assert.equal(importTeams(exportShowdown(makeTeam('Example', [member]), catalog), catalog)[0].slots[0].nature, member.nature);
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

test('worst matchups combine dual typing, current moves, and the opponents\' top sets', () => {
  const scizor = { id: 'scizor', name: 'Scizor', types: ['Bug', 'Steel'] };
  const gastrodon = { id: 'gastrodon', name: 'Gastrodon', types: ['Water', 'Ground'] };
  const makeOpponent = (id, typing, attacks, count) => ({ id, name: id, report: {
    typing, count, topSets: [{ attacks }, { attacks: ['Surf'] }],
  } });
  const fireFlying = makeOpponent('fire-flying', ['fire', 'flying'], ['Heat Wave', 'Will-O-Wisp'], 20);
  const rock = makeOpponent('rock', ['rock'], ['Rock Slide'], 50);
  const steam = makeOpponent('steam', ['water', 'fire'], ['Heat Wave', 'Ice Beam'], 10);
  const matchupCatalog = { matchupOpponents: [rock, fireFlying, steam], byId: new Map([[scizor.id, scizor], [gastrodon.id, gastrodon]]) };
  const slots = [{ species: 'scizor', moves: ['X-Scissor', 'Will-O-Wisp'] }, { species: 'gastrodon', moves: ['Earth Power'] }];
  const worst = getWorstMatchups(slots, matchupCatalog);
  assert.equal(worst[0].species, fireFlying);
  assert.equal(worst[0].weak, 1);
  assert.equal(worst[0].bestHit, 0.25);
  assert.deepEqual(worst[0].moves.map(({ name }) => name), ['Heat Wave']);
  assert.deepEqual(worst[0].members.map(({ outgoing, incoming }) => [outgoing, incoming]), [[0.25, 4], [0, 0.5]]);
  assert.ok(!worst.some(({ species }) => species === rock));
  const adjusted = getWorstMatchups([slots[0], { ...slots[1], moves: ['Ancient Power'] }], matchupCatalog)
    .find(({ species }) => species === fireFlying);
  assert.equal(adjusted.bestHit, 4);
  assert.equal(adjusted.answers, 1);
  assert.ok(adjusted.score < worst[0].score);
});

test('unscouted sets are omitted and support-only teammates do not get a fake 0x hit', () => {
  const member = { species: 'scizor', moves: ['Protect'] };
  const scizor = { id: 'scizor', name: 'Scizor', types: ['Bug', 'Steel'] };
  const withFire = { id: 'with-fire', name: 'Fire threat', report: { typing: ['fire'], topSets: [{ attacks: ['Will-O-Wisp', 'Heat Wave'] }] } };
  const support = { id: 'support', name: 'Support', report: { typing: ['fire'], topSets: [{ attacks: ['Will-O-Wisp'] }] } };
  const matchupCatalog = { matchupOpponents: [withFire, support, scizor], byId: new Map([[scizor.id, scizor]]) };
  const results = getWorstMatchups([member, null], matchupCatalog);
  assert.equal(results.length, 1);
  assert.equal(results[0].bestHit, null);
  assert.equal(results[0].members[0].incoming, 4);
  assert.deepEqual(getWorstMatchups([null], matchupCatalog), []);
});

test('only the top 50 by usage are scored, even if lower ranks would be worse matchups', () => {
  const matchupCatalog = buildTeamCatalog({
    learnsets: { species: { scizor: [], rillaboom: [], charizard: [] } },
    usage: { pokemon: [
      { id: 'charizard', count: 9, topSets: [{ attacks: ['Heat Wave'] }] },
      { id: 'rillaboom', count: 10, topSets: [{ attacks: ['Wood Hammer'] }] },
      ...Array.from({ length: 49 }, (_, i) => ({ id: `missing-${i}`, count: 11 + i })),
    ] },
    itemUsage: {}, pokemonStats: {},
  });
  assert.deepEqual(matchupCatalog.matchupOpponents.map(({ id }) => id), ['rillaboom']);
  const team = [{ species: 'scizor', moves: ['Protect'] }];
  const charizard = matchupCatalog.byId.get('charizard');
  assert.equal(getWorstMatchups(team, { ...matchupCatalog, matchupOpponents: [charizard] })[0].species.id, 'charizard');
  assert.deepEqual(getWorstMatchups(team, matchupCatalog), []);
});
