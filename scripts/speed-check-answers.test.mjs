import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSpeedAnswer } from '../src/data/speedCheckAnswers.js';

const racers = (...speeds) => speeds.map((total, index) => ({ id: String(index), result: { total } }));

test('tie is the only correct answer when both racers have the same speed', () => {
  const round = racers(120, 120);
  assert.equal(checkSpeedAnswer(round, ['tie']), true);
  assert.equal(checkSpeedAnswer(round, ['0']), false);
  assert.equal(checkSpeedAnswer(round, ['1']), false);
});

test('a singles answer is checked against the first racer in turn order', () => {
  const round = racers(80, 120); // Trick Room order
  assert.equal(checkSpeedAnswer(round, []), null);
  assert.equal(checkSpeedAnswer(round, ['0']), true);
  assert.equal(checkSpeedAnswer(round, ['1']), false);
  assert.equal(checkSpeedAnswer(round, ['tie']), false);
});

test('Hell mode requires a complete order before scoring', () => {
  const round = racers(140, 130, 120, 110);
  assert.equal(checkSpeedAnswer(round, ['0', '1', '2']), null);
  assert.equal(checkSpeedAnswer(round, ['0', '1', '2', '3']), true);
  assert.equal(checkSpeedAnswer(round, ['0', '1', '3', '2']), false);
});
