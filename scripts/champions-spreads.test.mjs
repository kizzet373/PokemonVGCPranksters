import assert from 'node:assert/strict';
import test from 'node:test';
import { getObservedSpread, spreadSourcesForScope, topSetSpreadKey } from '../src/data/championsSpreads.js';

const points = [2, 32, 0, 0, 0, 32];
const topSet = { ability: 'rough skin', item: 'life orb', attacks: ['protect', 'earthquake'] };
const pokemon = { id: 'garchomp', topSets: [topSet] };
const ladder = { type: 'ladder', species: { garchomp: [['jolly', 40], [points, 32]] } };
const tournament = { type: 'tournament', species: { garchomp: { [topSetSpreadKey(topSet)]: ['adamant', 70] } } };

test('selects data for the same regulation without looking ahead', () => {
  const older = { type: 'showdown', month: '2026-10', format: 'm-c' };
  const latest = { ...older, month: '2026-11' };
  const future = { ...older, month: '2026-12' };
  const other = { ...latest, format: 'm-b' };
  assert.equal(spreadSourcesForScope([older, latest, future, other], { month: '2026-11', format: 'M-C' }).showdown, latest);
  assert.equal(spreadSourcesForScope([older, latest, future, other], { month: '2026-12', format: 'M-D' }).showdown, undefined);
});

test('a Showdown pair takes precedence over separate stats', () => {
  const showdown = { type: 'showdown', species: { garchomp: ['naive', points, 24] } };
  assert.deepEqual(getObservedSpread({ showdown, ladder, tournament }, pokemon), {
    nature: 'naive', points, spreadPercent: 24, source: showdown,
  });
});

test('a matching tournament set supplies nature independently of ladder points', () => {
  const reversed = { ...pokemon, topSets: [{ ...topSet, attacks: [...topSet.attacks].reverse() }] };
  const match = getObservedSpread({ ladder, tournament }, reversed);
  assert.equal(match.nature, 'adamant');
  assert.equal(match.natureSource, tournament);
  assert.equal(match.source, ladder);
  assert.deepEqual(match.points, points);
  const different = { ...pokemon, topSets: [{ ...topSet, item: 'choice scarf' }] };
  assert.equal(getObservedSpread({ ladder, tournament }, different).nature, 'jolly');
  assert.equal(getObservedSpread({ tournament }, pokemon).points, undefined);
});

test('keeps distinct forms separate', () => {
  assert.equal(getObservedSpread({ ladder }, { id: 'garchomp-mega-z' }), null);
  const showdown = { type: 'showdown', species: { basculegion: ['adamant', points], basculegionf: ['modest', points] } };
  assert.equal(getObservedSpread({ showdown }, { name: 'Basculegion \u2640' }).nature, 'modest');
});
