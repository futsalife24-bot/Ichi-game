import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { islandRules, FIRST_TYPES, firstCountForLevel } from '../src/island-rules.js';
import { QuestManager } from '../src/quests.js';
import { freshSave, validateGameSave } from '../src/save.js';
import { newPlaySettings } from '../src/play-settings.js';
import { addAdaptiveEvidence } from '../src/adaptive-play.js';
import { addEvidence, suggest } from '../src/suggestions.js';

function fixture() {
  const save = freshSave();
  const noop = new Proxy({}, { get: () => () => {} });
  let writes = 0;
  const quest = new QuestManager({ starter: true, scene: new THREE.Scene(), world: {}, animals: { list: [] },
    player: { pos: new THREE.Vector3(), celebrate() {} }, ui: noop, audio: noop, voice: noop, effects: noop,
    save, persist: () => { writes++; validateGameSave(save); return true; } });
  quest.spawnSpots = n => Array.from({ length: n }, (_, i) => ({ x: i * 3, z: 0 }));
  return { save, quest, get writes() { return writes; } };
}

function begin(f, type) {
  f.quest.stop();
  f.save.questIdx = FIRST_TYPES.indexOf(type);
  assert.equal(f.quest.begin(), true);
  assert.equal(f.quest.quest.type, type);
}

function complete(f) {
  const need = f.quest.quest.need;
  for (let i = 0; i < need; i++) {
    const item = f.quest.items.find(value => value.alive && value.correct);
    assert.ok(item);
    f.quest.onCorrect(item);
  }
  assert.equal(f.quest.state, 'done');
}

test('第一島の場所と遊びの種類は維持する', () => {
  assert.deepEqual(FIRST_TYPES, ['color', 'count', 'shape', 'animal']);
  const first = islandRules(1);
  for (const feature of ['trees', 'digging', 'jump', 'school', 'garden', 'shop', 'room']) assert.equal(first[feature], false);
  assert.equal(islandRules(2).trees, true); assert.equal(islandRules(2).jump, true);
  assert.equal(islandRules(2).shop, false); assert.equal(islandRules(3).shop, true); assert.equal(islandRules(3).room, true);
  assert.equal(islandRules(4).number, 4); assert.equal(islandRules(8).number, 8);
  assert.throws(() => islandRules(9));
});

test('数は数遊びの完了だけで回り、手動設定ごとの範囲を守る', () => {
  for (const [level, maximum] of [[0, 1], [1, 3], [2, 5], [3, 10]]) {
    const f = fixture();
    f.save.playSettings = newPlaySettings();
    f.save.playSettings.domains.count.level = level;
    for (let i = 0; i < maximum + 2; i++) {
      begin(f, 'count');
      const expected = i % maximum + 1;
      assert.equal(firstCountForLevel(level, i), expected);
      assert.equal(f.quest.quest.need, expected);
      assert.equal(f.quest.quest.card.progress.need, expected);
      assert.equal(f.quest.items.length, expected + 1);
      f.quest.stop();
      begin(f, 'color'); f.quest.stop();
      assert.equal(f.save.observations.domains.count.completed, i);
      begin(f, 'count'); assert.equal(f.quest.quest.need, expected);
      complete(f);
    }
  }
});

test('色と形は設定ごとの候補数と実物数になり、星は変えない', () => {
  const f = fixture();
  f.save.stars = 1000;
  f.save.playSettings = newPlaySettings();
  for (const [type, levels, pools, choices] of [
    ['color', 4, [3, 4, 6, 8], [2, 3, 4, 5]],
    ['shape', 2, [3, 5], [2, 3]],
  ]) for (let level = 0; level < levels; level++) {
    f.save.playSettings.domains[type].level = level;
    begin(f, type);
    assert.equal(f.quest.activityLevel, level);
    assert.equal(f.quest.activitySettings.automatic, false);
    assert.equal(f.quest.items.length, choices[level]);
    const ids = (type === 'color' ? ['aka','ao','kiiro','midori','pink','orange','murasaki','shiro']
      : ['maru','sankaku','shikaku','hoshi','haato']).slice(0, pools[level]);
    assert.ok(ids.includes(f.quest.quest.target.id));
    assert.ok(f.quest.items.every(item => ids.includes(item.data.id)));
    assert.equal(f.quest.items.filter(item => item.correct).length, 1);
  }
});

test('自動設定は実際の八完了後の次問に反映し、途中終了と他分野は進めない', () => {
  const f = fixture();
  begin(f, 'count'); assert.equal(f.quest.quest.need, 1); f.quest.stop();
  assert.equal(f.save.observations.domains.count.completed, 0);
  for (let i = 0; i < 8; i++) {
    begin(f, 'count'); assert.equal(f.quest.activityLevel, 0); complete(f);
    assert.equal(f.save.adaptivePlay.domains.count.level, i === 7 ? 1 : 0);
  }
  begin(f, 'count');
  assert.equal(f.quest.activityLevel, 1);
  assert.equal(f.quest.quest.need, 3);
  assert.equal(f.quest.evidenceChallenge.taskVersion, 3);
});

test('招待は対象と順番を保ち、正解の実物が少なくても残る', () => {
  const f = fixture();
  f.save.playSettings = newPlaySettings(); f.save.playSettings.domains.color.level = 3;
  f.quest.spawnSpots = () => [{ x: 2, z: 0 }];
  assert.equal(f.quest.startInvitation('I01-Q01'), true);
  assert.equal(f.quest.quest.target.id, 'aka');
  assert.equal(f.quest.items.length, 1);
  assert.equal(f.quest.items[0].correct, true);
  assert.equal(f.save.questIdx, 0);
  f.quest.stop();
  f.quest.spawnSpots = () => [];
  const before = f.writes;
  assert.equal(f.quest.startInvitation('I01-Q03'), false);
  assert.equal(f.writes, before);
  assert.equal(f.quest.state, 'idle');
  assert.equal(f.quest.items.length, 0);
  assert.equal(f.save.questIdx, 0);
});

test('実物が足りない時も声と必要な数と枠を合わせる', () => {
  const f = fixture(); f.save.playSettings = newPlaySettings(); f.save.playSettings.domains.count.level = 3;
  for (let i=0;i<3;i++) { begin(f,'count'); complete(f); }
  f.quest.spawnSpots = () => [{x:0,z:0},{x:3,z:0}];
  begin(f,'count'); assert.equal(f.quest.quest.need,2); assert.equal(f.quest.quest.card.progress.need,2);
  assert.match(f.quest.quest.line.say,/にこ/);
});

test('数の実物が置けない時は活動を中断し、完了回数を進めない', () => {
  const f = fixture(); f.save.questIdx = 1;
  f.quest.spawnSpots = () => [];
  assert.equal(f.quest.begin(), false);
  assert.equal(f.quest.state, 'idle');
  assert.equal(f.quest.quest, null);
  assert.equal(f.save.observations.domains.count.interrupted, 1);
  assert.equal(f.save.observations.domains.count.completed, 0);
});

test('新しい候補数の八完了だけを自動調整と保護者提案へ使う', () => {
  let automatic, proposed;
  const save = freshSave(); save.playSettings = newPlaySettings(); save.playSettings.domains.color.level = 0;
  for (let id = 1; id <= 8; id++) {
    const event = { id, kind: 'color', outcome: 'completed', taskVersion: 1, level: 0,
      hints: 0, selections: 1, repeats: 0 };
    const challenge = { target: ['aka', 'ao', 'kiiro'][id % 3], choices: 2, taskVersion: 3 };
    automatic = addAdaptiveEvidence(automatic, event, challenge, { level: 0, hints: 'auto', automatic: true });
    proposed = addEvidence(proposed, event, challenge, { hints: 'auto' });
  }
  assert.equal(automatic.domains.color.level, 1);
  save.suggestions = proposed;
  assert.equal(suggest(save, 'color').status, 'ready');
  const oldEvent = { id: 9, kind: 'color', outcome: 'completed', taskVersion: 1, level: 0,
    hints: 0, selections: 1, repeats: 0 };
  const oldChallenge = { target: 'aka', choices: 4 };
  const mixed = addEvidence(proposed, oldEvent, oldChallenge, { hints: 'auto' });
  save.suggestions = mixed;
  assert.equal(suggest(save, 'color').status, 'observing');
});

test('誤った実物への連続接触は自動ヒントを一度出し、手動なら待つ', () => {
  for (const mode of ['auto', 'manual']) {
    const f = fixture(); f.save.playSettings = newPlaySettings(); f.save.playSettings.domains.color.hints = mode;
    begin(f, 'color');
    const wrong = f.quest.items.find(item => !item.correct);
    f.quest.onWrong(wrong);
    assert.equal(f.save.observations.active.hints, 0);
    wrong.cool = 0; wrong.observedContact = false;
    f.quest.onWrong(wrong);
    assert.equal(f.save.observations.active.selections, 2);
    assert.equal(f.save.observations.active.hints, mode === 'auto' ? 1 : 0);
    if (mode === 'manual') { f.quest.showHint(); assert.equal(f.save.observations.active.hints, 1); }
  }
});
