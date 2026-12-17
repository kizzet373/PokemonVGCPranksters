import assert from 'node:assert/strict';
import test from 'node:test';
import { getObservedSpread, spreadSourcesForScope, topSetSpreadKey } from '../src/data/championsSpreads.js';
import { collectSharedSpreads, inferMegaSpread, megaIdForSet } from './champions-spread-sources.mjs';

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
  assert.equal(spreadSourcesForScope([older, latest, future, other], { id: 'full-m-c', format: 'M-C' }).showdown, future);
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

test('community builds fill gaps without overriding a ranked spread', () => {
  const community = { type: 'community', species: { garchomp: ['jolly', points, 50, 2, 4] } };
  assert.equal(getObservedSpread({ ladder, community }, pokemon).source, ladder);
  assert.deepEqual(getObservedSpread({ community }, pokemon), {
    nature: 'jolly', points, spreadPercent: 50, sampleCount: 2, sampleTotal: 4, source: community,
  });
});

test('groups shared builds by exact Mega form, skipping duplicated and future teams', () => {
  const xSet = ['Raichu', 'Raichunite X', '', '', 'Jolly', [], points];
  const ySet = ['Raichu-Mega-Y', 'Raichunite Y', '', '', 'Timid', [], [32, 0, 10, 0, 0, 24]];
  const team = { date: '2026-12-03', paste: 'a', code: 'replica', sets: [xSet, ySet] };
  const result = collectSharedSpreads([
    team, { ...team, paste: 'b' }, { ...team, date: '2027-01-01', paste: 'c', code: '', sets: [xSet] },
    { ...team, paste: 'd', code: '', sets: [['Heatran', 'Heatranite', '', '', 'Modest', [], [0, 0, 0, 0, 0, 0]]] },
  ], '2026-12');
  assert.deepEqual(result.raichumegax, ['jolly', points, 100, 1, 1]);
  assert.equal(result.raichumegay[0], 'timid');
  assert.equal(result.heatranmega, undefined);
  assert.equal(megaIdForSet('Tatsugiri-Curly', 'Tatsugirinite'), 'tatsugiricurlymega');
  assert.equal(megaIdForSet('Tatsugiri-Droopy', 'Tatsugirinite'), 'tatsugiridroopymega');
});

test('only infers a Mega spread when non-Mega builds cannot change the ranking', () => {
  const spread = { hp: 32 };
  const ranked = [{ percent: 25, statPoints: spread }, { percent: 10 }];
  assert.equal(inferMegaSpread(ranked, 95), spread);
  assert.equal(inferMegaSpread(ranked, 80), null);
  const megaLadder = { ...ladder, megaSpecies: { garchompmegaz: points } };
  const observed = getObservedSpread({ ladder: megaLadder }, { id: 'garchomp-mega-z' });
  assert.deepEqual(observed.points, points);
  assert.equal(observed.inferredMega, true);
  assert.equal(observed.spreadPercent, undefined);
});
