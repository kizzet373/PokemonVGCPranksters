import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanPrepPlan, makePrepPlan, prepStandingKey, readStandingReference, resolvePrepStanding, standingReference, togglePrepPick } from '../src/data/matchupPrep.js';
import { buildTeamCatalog, importPrepOpponent, importTeams, makeScoutedOpponent, makeTeam, readLibrary, storageKey, teamBackup } from '../src/data/teamBuilder.js';

const catalog = buildTeamCatalog({
  learnsets: { species: { rillaboom: [0], raichu: [0], raichumegay: 'raichu', incineroar: [0], indeedee: [0], indeedeef: 'indeedee' }, moves: ['protect'] },
  usage: {}, itemUsage: {}, pokemonStats: {},
});

test('plan picks cap at four and keep personal leads a subset of the bring-four', () => {
  let plan = makePrepPlan();
  for (const key of ['a', 'b', 'c', 'd', 'e']) plan = togglePrepPick(plan, 'bring', key);
  assert.deepEqual(plan.bring, ['a', 'b', 'c', 'd']);
  plan = togglePrepPick(plan, 'leads', 'e');
  plan = togglePrepPick(plan, 'leads', 'a');
  plan = togglePrepPick(plan, 'leads', 'b');
  plan = togglePrepPick(plan, 'leads', 'c');
  assert.deepEqual(plan.leads, ['a', 'b']);
  plan = togglePrepPick(plan, 'bring', 'a');
  assert.deepEqual(plan.leads, ['b']);
  for (const index of [0, 1, 2]) plan = togglePrepPick(plan, 'likelyLeads', index);
  assert.deepEqual(plan.likelyLeads, [0, 1]);
});

test('standing links identify the same player after rows are reordered', () => {
  const event = { id: 'event-12' };
  const first = { name: 'P1', placing: 1, team: [1] };
  const second = { name: 'Jos\u00e9', placing: 2, team: [2] };
  const reference = readStandingReference(JSON.stringify(standingReference(event, second, 1)));
  assert.equal(resolvePrepStanding([second, first], reference), second);
  assert.equal(resolvePrepStanding([first, { ...second, placing: 3 }], reference), null);
  assert.equal(readStandingReference('{"tournament":"../test","index":1,"player":"P1"}'), null);
  assert.equal(prepStandingKey(reference), prepStandingKey(standingReference(event, second, 0)));
});

test('imports a roster from Showdown text or plain names without inventing spreads', () => {
  const paste = importPrepOpponent('Raichu @ Raichunite Y\nAbility: Static\nSPs: 32 SpA / 32 Spe\nTimid Nature\n- Protect\n\nRillaboom\n- Protect', catalog);
  assert.deepEqual(paste.opponent.map((member) => member.species), ['raichumegay', 'rillaboom']);
  assert.equal(paste.opponent[0].ability, 'Static');
  assert.equal(paste.opponent[0].item, 'Raichunite Y');
  assert.deepEqual(paste.opponent[0].points, [0, 0, 0, 32, 0, 32]);
  assert.equal(paste.opponent[1].points, null);
  assert.equal(paste.opponent[1].item, 'No Item');
  const ev = importPrepOpponent('Rillaboom\nEVs: 252 HP / 252 Atk / 4 Spe\n- Protect', catalog).opponent[0];
  assert.deepEqual(ev.evs, [252, 252, 0, 0, 0, 4]);
  assert.equal(ev.points, null);
  const names = importPrepOpponent('Rillaboom / Incineroar / Indeedee-F', catalog);
  assert.deepEqual(names.opponent.map((member) => member.species), ['rillaboom', 'incineroar', 'indeedeef']);
  assert.equal(names.opponent[0].item, '');
  assert.throws(() => importPrepOpponent('Rillaboom\nNot a Pokemon', catalog), /not found/);
  assert.throws(() => importPrepOpponent(Array(7).fill('Rillaboom').join(', '), catalog), /up to six/);
});

test('scouted standings preserve reported details without requiring every species to resolve', () => {
  const roster = makeScoutedOpponent(catalog, [
    { id: 'raichu', name: 'raichu', item: 'raichunite y', ability: 'static', attacks: ['protect'], statPoints: [1, 0, 0, 0, 1, 32] },
    { id: 'new-form', name: 'new form' },
  ]);
  assert.equal(roster[0].species, 'raichumegay');
  assert.equal(roster[0].item, 'Raichunite Y');
  assert.deepEqual(roster[0].moves, ['Protect']);
  assert.deepEqual(roster[0].points, [1, 0, 0, 0, 1, 32]);
  assert.equal(roster[1].name, 'new form');
  assert.equal(roster[1].points, null);
});

test('plans survive reload and backup; replaced species are dropped from picks', () => {
  const team = makeTeam('Test', [{ species: 'rillaboom' }, { species: 'incineroar' }]);
  const plan = makePrepPlan({ title: 'Round 1', opponent: [{ species: 'raichu' }] });
  Object.assign(plan, { bring: ['rillaboom', 'incineroar'], leads: ['rillaboom'], likelyLeads: [0], notes: 'Keep fake out for turn two.\n' });
  team.plans = [plan]; team.activePlan = plan.id;
  const storage = new Map([[storageKey, JSON.stringify({ version: 1, teams: [team], active: team.id })]]);
  const saved = readLibrary({ getItem: (key) => storage.get(key) }).teams[0];
  assert.equal(saved.activePlan, plan.id);
  assert.deepEqual(saved.plans[0], cleanPrepPlan(plan, team.slots));
  assert.deepEqual(importTeams(teamBackup([saved]), catalog)[0].plans, saved.plans);
  const changed = cleanPrepPlan(plan, [null, { species: 'incineroar' }]);
  assert.deepEqual(changed.bring, ['incineroar']);
  assert.deepEqual(changed.leads, []);
});
