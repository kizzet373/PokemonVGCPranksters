import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateChampionsDamage } from '../src/data/championsDamage.js';
import { getBenchmarkHitOptions, getBenchmarkMove, getDamageBenchmark, isBenchmarkMove, makeBenchmarkCombatant, resolveBenchmarkHits } from '../src/data/damageBenchmark.js';

const zero = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const pokemon = (id, config = {}) => makeBenchmarkCombatant({ id }, { nature: 'Serious', points: zero, ...config });
const run = (mode, member, opponent, move, field) => getDamageBenchmark({ mode, member, opponent, move: getBenchmarkMove(move), field });
const incineroar = pokemon('incineroar');
const rillaboom = pokemon('rillaboom');

test('KO uses the lowest roll and reports the budget impact of the exact minimum', () => {
  const member = { ...incineroar, statPoints: { ...zero, hp: 32, def: 32, spe: 2 } };
  const result = run('ko', member, rillaboom, 'Flare Blitz');
  assert.equal(result.current.ko, false);
  assert.ok(result.current.max >= result.current.currentHp);
  assert.deepEqual(result.target.points, { atk: 7 });
  assert.equal(result.target.toFree, 7);
  assert.equal(result.target.damage.ko, true);
  const previous = calculateChampionsDamage({ ...member, statPoints: { ...member.statPoints, atk: 6 } }, rillaboom, {}, 'Flare Blitz');
  assert.ok(previous.calculation.range()[0] < previous.currentHp);
});

test('survival finds a cheapest combined HP and Defense spread, requiring at least 1 HP', () => {
  const result = run('survive', rillaboom, incineroar, 'Flare Blitz');
  assert.equal(result.current.survive, false);
  assert.equal(result.target.total, 15);
  assert.deepEqual(result.target.points, { hp: 2, def: 13 });
  assert.equal(result.target.damage.currentHp - result.target.damage.max, 1);
  for (let hp = 0; hp <= 14; hp++) {
    const result = calculateChampionsDamage(incineroar, { ...rillaboom, statPoints: { ...zero, hp, def: 14 - hp } }, {}, 'Flare Blitz');
    assert.ok(result.calculation.range()[1] >= result.currentHp);
  }
});

test('weather, screens, and remaining HP change the guarantee', () => {
  const plain = run('ko', incineroar, rillaboom, 'Flare Blitz');
  assert.equal(run('ko', incineroar, rillaboom, 'Flare Blitz', { weather: 'Rain' }).target, null);
  assert.ok(run('ko', incineroar, rillaboom, 'Flare Blitz', { weather: 'Sun' }).current.min > plain.current.max);
  assert.equal(run('ko', incineroar, { ...rillaboom, hpPercent: 85 }, 'Flare Blitz').target.total, 0);
  const screen = run('survive', { ...rillaboom, battleModifiers: { isReflect: true } }, incineroar, 'Flare Blitz');
  assert.equal(screen.target.total, 0);
  const splash = run('ko', incineroar, rillaboom, 'Heat Wave');
  assert.ok(run('ko', incineroar, rillaboom, 'Heat Wave', { singleTarget: true }).current.min > splash.current.max);
});

test('variable hit counts default conservatively and split Dragon Darts hits the defender once', () => {
  const ko = run('ko', rillaboom, incineroar, 'Rock Blast');
  const survival = run('survive', incineroar, rillaboom, 'Rock Blast');
  assert.equal(ko.hits, 2);
  assert.equal(survival.hits, 5);
  assert.equal(run('survive', incineroar, rillaboom, 'Rock Blast', { hits: 3 }).hits, 3);
  assert.ok(survival.current.max > ko.current.max);
  const split = run('survive', rillaboom, pokemon('dragapult'), 'Dragon Darts', { splitDarts: true });
  const focused = run('survive', rillaboom, pokemon('dragapult'), 'Dragon Darts');
  assert.equal(split.hits, 1);
  assert.equal(split.current.max * 2, focused.current.max);
});

test('Population Bomb defaults to one hit for KO and ten hits for survival', () => {
  const attacker = pokemon('maushold', { ability: 'Technician' });
  const defender = { ...rillaboom, hpPercent: 35 };
  const automatic = run('ko', attacker, defender, 'Population Bomb');
  assert.equal(automatic.hits, 1);
  assert.equal(automatic.current.hitCount, 1);
  assert.equal(automatic.current.ko, false);
  assert.equal(automatic.conditional, false);
  const chosen = run('ko', attacker, defender, 'Population Bomb', { hits: 10 });
  assert.equal(chosen.current.ko, true);
  assert.equal(chosen.current.hitCount, 10);
  assert.equal(chosen.conditional, true);
  assert.equal(chosen.current.min, automatic.current.min * 10);
  const survival = run('survive', defender, attacker, 'Population Bomb');
  assert.equal(survival.hits, 10);
  assert.equal(survival.current.survive, false);
  const partial = run('survive', defender, attacker, 'Population Bomb', { hits: 1 });
  assert.equal(partial.current.survive, true);
  assert.equal(partial.conditional, true);
});

test('Triple Axel uses the first strike for the KO minimum and increasing power for later hits', () => {
  const attacker = pokemon('weavile');
  const one = run('ko', attacker, rillaboom, 'Triple Axel');
  const two = run('ko', attacker, rillaboom, 'Triple Axel', { hits: 2 });
  const three = run('survive', rillaboom, attacker, 'Triple Axel');
  assert.deepEqual([one.hits, two.hits, three.hits], [1, 2, 3]);
  assert.ok(two.current.max > one.current.max * 2);
  assert.ok(three.current.max > two.current.max);
});

test('hit-count options respect Skill Link, Loaded Dice, fixed hits, and invalid overrides', () => {
  const cases = [
    ['Population Bomb', 'Technician', '', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
    ['Population Bomb', 'Technician', 'Loaded Dice', [4, 5, 6, 7, 8, 9, 10]],
    ['Population Bomb', 'Skill Link', 'Loaded Dice', [10]],
    ['Triple Axel', 'Technician', '', [1, 2, 3]],
    ['Triple Axel', 'Technician', 'Loaded Dice', [3]],
    ['Triple Axel', 'Skill Link', '', [3]],
    ['Rock Blast', '', 'Loaded Dice', [4, 5]],
    ['Double Hit', '', '', [2]],
  ];
  for (const [move, ability, item, expected] of cases) {
    const attacker = pokemon('maushold', { ability, item });
    const record = getBenchmarkMove(move);
    assert.deepEqual(getBenchmarkHitOptions(attacker, record), expected, move);
    assert.equal(resolveBenchmarkHits('ko', attacker, record, { hits: 11 }).hits, expected[0]);
  }
  assert.deepEqual(getBenchmarkHitOptions(pokemon('dragapult'), getBenchmarkMove('Dragon Darts'), { splitDarts: true }), [1]);
});

test('result reports the hits applied when Parental Bond adds a strike', () => {
  const attacker = pokemon('kangaskhanmega', { ability: 'Parental Bond' });
  assert.equal(run('ko', attacker, rillaboom, 'Fake Out').current.hitCount, 2);
  assert.equal(run('ko', attacker, rillaboom, 'Rock Slide').current.hitCount, 1);
});

test('full-HP Focus Sash and Sturdy are not reported as a guaranteed KO', () => {
  for (const [field, value] of [['item', 'Focus Sash'], ['ability', 'Sturdy']]) {
    const protectedPokemon = { ...rillaboom, [field]: value };
    assert.equal(run('ko', incineroar, protectedPokemon, 'Flare Blitz').target, null);
    assert.equal(run('survive', protectedPokemon, incineroar, 'Flare Blitz').target.total, 0);
    assert.ok(run('ko', incineroar, { ...protectedPokemon, hpPercent: 95 }, 'Flare Blitz').target);
  }
  const lowHp = { ...pokemon('basculegion', { item: 'Focus Sash' }), hpPercent: 100 };
  assert.equal(run('ko', rillaboom, lowHp, 'Bullet Seed', { hits: 5 }).current.ko, true);
});

test('handles immunities, status moves and Defense-based attacks without misleading targets', () => {
  const immune = run('ko', incineroar, pokemon('rotomwash', { ability: 'Levitate' }), 'High Horsepower');
  assert.equal(immune.current.max, 0);
  assert.equal(immune.target, null);
  assert.equal(run('ko', incineroar, rillaboom, 'Protect'), null);
  assert.equal(isBenchmarkMove(getBenchmarkMove('Guillotine')), false);
  const bodyPress = run('ko', rillaboom, { ...incineroar, hpPercent: 30 }, 'Body Press');
  assert.deepEqual(Object.keys(bodyPress.target.points), ['def']);
});
