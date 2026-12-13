import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { School, SCHOOL_ORIGIN, SCHOOL_CAM, SCHOOL_SPAWN } from '../src/school.js';
import { Room, ROOM_ORIGIN, ROOM_SPAWN } from '../src/room.js';
import { setInteriorCameraGoal } from '../src/concept-camera.js';
import { QuestManager } from '../src/quests.js';
import { freshSave, validateGameSave } from '../src/save.js';
import { newPlaySettings } from '../src/play-settings.js';
import { initialActivityState } from '../src/island-activities.js';

const previousDocument = globalThis.document;
const drawing = new Proxy({}, {get:() => () => {}});
globalThis.document = {createElement:() => ({getContext:() => drawing})};
test.after(() => {
  if (previousDocument === undefined) delete globalThis.document;
  else globalThis.document = previousDocument;
});

function fixture(save = freshSave()) {
  const noop = new Proxy({}, {get:() => () => {}});
  const player = {pos:SCHOOL_ORIGIN.clone(), celebrate() {}};
  const scene = new THREE.Scene();
  const options = {player, ui:noop, effects:noop, audio:noop, voice:noop};
  const writes = [];
  const quests = new QuestManager({...options, scene, save, persist:() => {
    writes.push(structuredClone(validateGameSave(save)));
    return true;
  }});
  const school = new School(scene, {...options, quests});
  return {school, quests, save, writes};
}

test('教室と自宅は入っただけでは戻らず、奥へ歩かずに出口の輪へ直行できる', () => {
  const {school}=fixture();
  school.enter();
  const room=Object.assign(Object.create(Room.prototype),{
    player:{pos:ROOM_ORIGIN.clone()},pieces:[],exitGlow:new THREE.Group(),pickRing:new THREE.Group(),
    climate:{skyColor(){}},glass:{material:{}},
  });
  for(const [place,origin,spawn,exitZ] of [[school,SCHOOL_ORIGIN,SCHOOL_SPAWN,5.3],[room,ROOM_ORIGIN,ROOM_SPAWN,3.5]]){
    const pos=place.player.pos;
    pos.set(origin.x+spawn.x,origin.y,origin.z+spawn.z);
    assert.notEqual(place.update(.016,0),'exit');
    pos.z=origin.z+exitZ;
    assert.equal(place.update(.016,.5),'exit');
  }
});

test('小さい縦画面のマットは少し外でも選べ、床と２枚の隙間は誤答にしない', () => {
  const {school}=fixture();
  school.enter(); school.startRound();
  const width=320,height=568;
  const camera=new THREE.PerspectiveCamera(64,width/height,.1,700), aim=new THREE.Vector3();
  setInteriorCameraGoal(SCHOOL_ORIGIN,SCHOOL_CAM,SCHOOL_ORIGIN,camera,camera.position,aim);
  camera.lookAt(aim);camera.updateMatrixWorld();
  const ray=new THREE.Raycaster(), chosen=[];
  school.select=pad=>chosen.push(pad);
  const point=pad=>pad.top.getWorldPosition(new THREE.Vector3()).project(camera);
  const tap=p=>{
    ray.setFromCamera(p,camera);
    return school.tap(ray,(p.x+1)*width/2,(1-p.y)*height/2,width,height);
  };
  school.group.updateMatrixWorld(true);
  for(const pad of school.pads){
    const p=point(pad);
    p.y+=2*20/height;
    assert.ok(tap(p));
    assert.equal(ray.intersectObjects(school.padMeshes,false).length,0);
    assert.equal(chosen.pop(),pad);
  }
  assert.equal(tap(new THREE.Vector2(0,-.65)),false);
  const [a,b]=school.pads;
  a.group.position.set(0,0,-5.6);b.group.position.set(0,0,-2);
  school.group.updateMatrixWorld(true);
  assert.ok(tap(point(a).lerp(point(b),.5)));
  assert.equal(chosen.length,0);
  assert.ok(tap(point(b)));
  assert.equal(chosen.pop(),b);
});

function solve(school) {
  if (school.game === 'order') {
    for (const pad of [...school.pads].sort((a,b) => a.n-b.n)) school.select(pad);
  } else school.select(school.pads.find(pad => pad.n === school.answer));
}

test('星や第一島の設定にかかわらず、学校で遊んだ記録から次の回の個数が決まる', t => {
  const {school, save, writes} = fixture();
  save.stars = 1000;
  save.playSettings = newPlaySettings();
  save.playSettings.domains.count.level = 3;
  for (const [level, limit] of [3, 5, 8, 10].entries()) {
    for (let i = 0; i < 4; i++) {
      if (school.round % 3 !== 1) t.mock.method(Math, 'random', () => .999, {times:1});
      school.startRound();
      if (school.game === 'order') {
        assert.ok(school.orderMax > 0 && school.orderMax <= 6);
      } else {
        assert.equal(school.answer, limit);
        assert.equal(new Set(school.pads.map(pad => pad.n)).size, 3);
      }
      solve(school);
      assert.equal(school.roundLevel, level);
      assert.equal(school.state, 'done');
      school.finish({});
      assert.equal(writes.length, level * 4 + i + 1);
      const saved = writes.at(-1);
      assert.equal(saved.stars, 1000 + writes.length);
      assert.equal(saved.islandActivities.practice.school.finished, writes.length);
      assert.equal(saved.observations, undefined);
    }
  }
});

test('マットの上で待つ・お願いを聞く・学校を出るだけでは再挑戦を増やさない', () => {
  const {school, save, writes} = fixture();
  school.startRound();
  const wrong = school.pads.find(pad => pad.n !== school.answer);
  school.player.pos.set(SCHOOL_ORIGIN.x + wrong.lx, SCHOOL_ORIGIN.y, SCHOOL_ORIGIN.z + wrong.lz);
  for (let i=0; i<6; i++) school.update(.6, i*.6);
  assert.equal(school.retries, 1);
  assert.ok(school.boardView.highlight >= 0);
  school.repeat();
  solve(school);
  assert.deepEqual(save.islandActivities.practice.school.recent, [{key:'count:' + school.answer, retries:1, help:false}]);
  school.startRound();
  const last = school.pads.find(pad => pad.n === school.orderMax);
  school.select(last);
  school.select(last);
  assert.equal(school.retries, 1);
  school.exit();
  assert.equal(writes.length, 1);
  assert.equal(save.islandActivities.practice.school.finished, 1);
});

test('何度も迷ったら次の回で範囲を戻し、途中の別の遊びはそのまま残す', () => {
  const {school, save, writes} = fixture();
  const current = initialActivityState('I05-Q02');
  save.islandActivities = {version:1, completed:['I03-Q01'], current:structuredClone(current)};
  for (let round = 0; round < 4; round++) { school.startRound(); solve(school); }
  assert.equal(save.islandActivities.practice.school.level, 1);
  for (let round = 0; round < 4; round++) {
    school.startRound();
    if (round !== 2) {
      if (school.game === 'order') {
        const wrong = school.pads.find(pad => pad.n === 2);
        school.select(wrong);
        school.update(2.1, 2.1);
        school.select(wrong);
      } else {
        for (const wrong of school.pads.filter(pad => pad.n !== school.answer)) school.select(wrong);
      }
    }
    solve(school);
    assert.equal(school.roundLevel, 1);
  }
  school.startRound();
  assert.equal(school.roundLevel, 0);
  assert.deepEqual(writes.at(-1).islandActivities.current, current);
  assert.deepEqual(writes.at(-1).islandActivities.completed, ['I03-Q01']);
});

test('星の保存に失敗した時は初回も次の回も学校の記録を戻し、二重完了しない', () => {
  for (const first of [true, false]) {
    const {school, quests, save} = fixture();
    if (!first) { school.startRound(); solve(school); }
    const before = structuredClone(save);
    let calls = 0;
    quests.persist = () => { calls++; return false; };
    school.startRound();
    solve(school);
    school.finish({});
    assert.equal(calls, 1);
    assert.equal(quests.saveFailed, true);
    assert.deepEqual(save, before);
  }
});
