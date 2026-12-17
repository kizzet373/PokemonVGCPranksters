import assert from 'node:assert/strict';
import test from 'node:test';
import { countSpeedInvestment, serializeCommonSpeeds } from './common-speed-report.mjs';
import { championsTierSpeed, commonSpeedProfile } from '../src/data/speedTierProfiles.js';

test('common speed pools spreads by Speed points before choosing a nature', () => {
  const counts = new Map();
  for (const [points, nature] of [[32, 'Timid'], [32, 'Timid'], [0, 'Sassy'], [0, 'Brave'], [0, 'Sassy'], [33, 'Timid']]) {
    countSpeedInvestment(counts, { id: 'slow-bro-mega', statPoints: [0, 0, 0, 0, 0, points], nature });
  }
  countSpeedInvestment(counts, { id: 'slow-bro', statPoints: [0, 0, 0, 0, 0, 32], nature: 'Timid' });
  assert.deepEqual(serializeCommonSpeeds(counts), {
    slowbro: [32, 'timid', 1, 1],
    slowbromega: [0, 'sassy', 3, 5],
  });
});

test('Champions Speed uses stat points, the adjusted base, and the observed nature', () => {
  const pokemon = { id: 'example' };
  const report = { species: { example: [0, 'sassy', 3, 5] }, reference: {
    showdown: { type: 'showdown', month: '2026-10', species: { example: ['timid', [0, 0, 0, 0, 0, 32]] } },
  } };
  const common = commonSpeedProfile(report, pokemon);
  assert.equal(common.points, 0);
  assert.equal(common.nature, 'Sassy');
  assert.equal(championsTierSpeed(100, common), 126);
  assert.equal(championsTierSpeed(100, { points: 32, nature: 'Timid' }), 189);
  assert.equal(commonSpeedProfile({ reference: report.reference }, pokemon).source, 'Showdown spread / 2026-10');
  assert.equal(commonSpeedProfile(report, { id: 'unobserved' }), null);
});
