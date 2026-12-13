import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLAND_ACTIVITIES } from '../src/island-activities.js';
import { ACTIVITY_PATH, activityFit } from '../src/activity-path.js';

test('じっさいの44件だけに、分野と段階がある', () => {
  const ids = ISLAND_ACTIVITIES.map(({ id }) => id).sort();
  assert.equal(ids.length, 44);
  assert.deepEqual(Object.keys(ACTIVITY_PATH).sort(), ids);
  assert.equal(Object.isFrozen(ACTIVITY_PATH), true);
  const domains = new Set(['color', 'shape', 'count', 'language', 'memory', 'observe', 'logic']);
  for (const { domain, stage } of Object.values(ACTIVITY_PATH)) {
    assert.ok(domains.has(domain));
    assert.ok([1, 2, 3].includes(stage));
  }
  assert.deepEqual(new Set(Object.values(ACTIVITY_PATH).map(({ domain }) => domain)), domains);
  assert.deepEqual(new Set(Object.values(ACTIVITY_PATH).map(({ stage }) => stage)), new Set([1, 2, 3]));
});

test('数の比較・増減・分配・不足を実物の活動へ結び付ける', () => {
  for (const [id, domain, stage] of [
    ['I03-Q01', 'count', 2],
    ['I05-Q01', 'count', 2],
    ['I06-Q01', 'count', 2],
    ['I05-Q02', 'logic', 2],
    ['I07-Q01', 'logic', 3],
    ['I08-Q01', 'count', 3],
  ]) assert.deepEqual(ACTIVITY_PATH[id], { domain, stage });
});

test('島順とは独立に、ふくしゅうと難しい挑戦を置く', () => {
  assert.deepEqual(ACTIVITY_PATH['I06-Q04'], { domain: 'observe', stage: 1 });
  assert.deepEqual(ACTIVITY_PATH['I08-H02'], { domain: 'logic', stage: 1 });
  assert.deepEqual(ACTIVITY_PATH['I04-Q04'], { domain: 'count', stage: 3 });
  assert.deepEqual(ACTIVITY_PATH['I08-Q03'], { domain: 'count', stage: 2 });
});

test('希望の段階が最優先で、難しすぎるより復習を優先する', () => {
  assert.equal(activityFit('I01-Q01', 0), 0);
  assert.equal(activityFit('I03-Q01', 1), 0);
  assert.equal(activityFit('I04-Q04', 2), 0);
  assert.equal(activityFit('I03-Q01', 0), 2);
  assert.equal(activityFit('I01-Q02', 1), 1);
  assert.equal(activityFit('I04-Q04', 0), 4);
  assert.equal(activityFit('I01-Q02', 2), 2);
  assert.equal(activityFit('I99-Q99', 1), Infinity);
  assert.equal(activityFit('I01-Q01', 3), Infinity);
});
