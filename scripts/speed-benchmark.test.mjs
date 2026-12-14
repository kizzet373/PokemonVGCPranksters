import assert from 'node:assert/strict';
import test from 'node:test';
import { effectiveSpeed, getSpeedBenchmark, makeOpponentSpeedSet } from '../src/data/speedBenchmark.js';
import { getMemberStats } from '../src/data/teamBuilder.js';

const rillaboom = { id: 'rillaboom' };
const incineroar = { id: 'incineroar' };
const sneasler = { id: 'sneasler' };
const member = { nature: 'Serious', points: { hp: 32, atk: 15, spe: 7 }, item: '' };
const opponent = (species, points, nature = 'Serious', item = '') => ({ species, points, nature, item });

test('uses Champions Speed and reports a tie separately from the minimum to move first', () => {
  const result = getSpeedBenchmark(member, rillaboom, opponent(incineroar, 32));
  assert.equal(result.mine, getMemberStats(rillaboom, member).total.spe);
  assert.deepEqual(result, { mine: 112, theirs: 112, order: 0, target: 8, change: 1, ties: [7], toFree: 0 });
  const atBudget = getSpeedBenchmark({ ...member, points: { hp: 32, atk: 27, spe: 7 } }, rillaboom, opponent(incineroar, 32));
  assert.equal(atBudget.toFree, 1);
  assert.equal(getSpeedBenchmark(member, rillaboom, opponent(sneasler, 32, 'Jolly')).target, null);
});

test('Tailwind can be enabled on either side and Trick Room shows a ceiling, not a minimum', () => {
  const rival = opponent(incineroar, 32);
  assert.equal(getSpeedBenchmark(member, rillaboom, rival, { yours: { tailwind: true } }).mine, 224);
  assert.equal(getSpeedBenchmark(member, rillaboom, rival, { theirs: { tailwind: true } }).theirs, 224);
  const trickRoom = getSpeedBenchmark(member, rillaboom, rival, { trickRoom: true });
  assert.deepEqual(trickRoom, { mine: 112, theirs: 112, order: 0, target: 6, change: -1, ties: [7], toFree: 0 });
  const range = getSpeedBenchmark(member, rillaboom, rival, { trickRoom: true, theirs: { tailwind: true } });
  assert.equal(range.order, 1);
  assert.equal(range.target, 32);
  assert.equal(getSpeedBenchmark(member, rillaboom, opponent(incineroar, 0), { trickRoom: true }).target, null);
});

test('reports a range of ties when a speed stage rounds two point values to the same speed', () => {
  const result = getSpeedBenchmark(member, rillaboom, opponent(incineroar, 0), { yours: { stage: -1 } });
  assert.deepEqual(result.ties, [15, 16]);
  assert.equal(result.target, 17);
});

test('combined modifiers round after the Speed stage and before the paralysis penalty', () => {
  assert.equal(effectiveSpeed(101, { item: 'Choice Scarf' }), 151);
  assert.equal(effectiveSpeed(101, { item: 'Choice Scarf', tailwind: true }), 303);
  assert.equal(effectiveSpeed(101, { stage: -1, item: 'Choice Scarf', tailwind: true, paralyzed: true }), 100);
  assert.equal(effectiveSpeed(101, { ability: 'Quick Feet', paralyzed: true }), 151);
  assert.equal(effectiveSpeed(101, { ability: 'Swift Swim' }), 101);
  assert.equal(effectiveSpeed(101, { ability: 'Swift Swim', abilityActive: true }), 202);
  assert.equal(effectiveSpeed(101, { ability: 'Unburden', abilityActive: true, item: 'Iron Ball' }), 202);
});

test('common opponents use observed points, fall back to the set, and use the Mega ability', () => {
  const report = { id: 'excadrill-mega', topSets: [{ item: 'excadrite', ability: 'sand rush', attacks: ['iron head'] }] };
  const mega = { id: 'excadrillmega', mega: { item: 'Excadrite' }, megaAbility: 'Piercing Drill', report };
  const spreads = { showdown: { species: { excadrillmega: ['jolly', [8, 32, 0, 0, 0, 26]] } } };
  assert.deepEqual(makeOpponentSpeedSet({ spreads }, mega), { species: mega, ability: 'Piercing Drill', item: 'Excadrite', nature: 'Jolly', points: 26 });
  const fast = { ...sneasler, report: { topSets: [{ item: 'choice scarf', ability: 'unburden' }] } };
  assert.deepEqual(makeOpponentSpeedSet({}, fast), { species: fast, ability: 'Unburden', item: 'Choice Scarf', nature: 'Jolly', points: 32 });
});
