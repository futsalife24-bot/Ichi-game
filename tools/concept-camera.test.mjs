import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';
import { CONCEPT_LAYOUTS, CONCEPT_CAMERA } from '../src/concept-island-layout.js';
import { conceptHeight, conceptWalkHeight } from '../src/concept-terrain.js';
import { buildConceptBridges } from '../src/concept-structures.js';
import { ConceptScenery } from '../src/concept-scenery.js';
import { buildForestDetail } from '../src/concept-forest-detail.js';
import { conceptBridgeCameraWeight, setConceptCameraGoal, setInteriorCameraGoal } from '../src/concept-camera.js';
import { SCHOOL_CAM, SCHOOL_ORIGIN } from '../src/school.js';
import { ROOM_CAM, ROOM_ORIGIN, Room } from '../src/room.js';
import { makeAvatar, PRESETS } from '../src/characters.js';
import { makeBoat, DOCK } from '../src/forest.js';
import { getHeight, LANDMARKS } from '../src/world.js';

const rabbit = makeAvatar(PRESETS.usagi);
const rabbitBounds = new THREE.Box3().setFromObject(rabbit.root);
const bodyCentre = rabbit.pivot.children[0].position.clone();
const feet = [rabbit.footL.position.clone(), rabbit.footR.position.clone()];
assert.equal(bodyCentre.y, .62);
assert.deepEqual(feet.map(foot => foot.y), [.12, .12]);

function goals(number, position, compactHud = false, visibleHud = false) {
  const view = CONCEPT_LAYOUTS[number].camera ?? CONCEPT_CAMERA;
  const eye = new THREE.Vector3(), target = new THREE.Vector3();
  const weight = setConceptCameraGoal(number, position, view, eye, target, compactHud, visibleHud);
  return { view, eye, target, weight };
}

test('縦の８島では、橋の上も足先から耳まで操作の間に収まる', () => {
  const eye = new THREE.Vector3(), target = new THREE.Vector3();
  for (let n=1; n<=8; n++) {
    const layout = CONCEPT_LAYOUTS[n];
    const bridges = layout.bridges ?? (layout.bridge ? [layout.bridge] : []);
    const points = [layout.spawn ?? [0, 0], ...bridges.flatMap(({a, b}) =>
      [a, b, [(a[0]+b[0])/2, (a[1]+b[1])/2]])];
    for (const [x,z] of points) for (const aspect of [320/568,390/844,768/1024]) {
      const p = new THREE.Vector3(x, 1, z);
      const camera = new THREE.PerspectiveCamera(64, aspect, .1, 700);
      setConceptCameraGoal(n,p,layout.camera??CONCEPT_CAMERA,eye,target,false,true,aspect);
      camera.position.copy(eye); camera.lookAt(target); camera.updateMatrixWorld();
      for (const y of [rabbitBounds.min.y,rabbitBounds.max.y]) {
        const v = p.clone().setY(p.y+y).project(camera);
        assert.ok(Math.abs(v.x)<.25 && v.y>-.36 && v.y<.36 && Math.abs(v.z)<1, `第${n}島 ${x},${z}`);
      }
    }
  }
});

test('縦の教室と部屋は両端と出口が見え、画面から床を指せる', () => {
  for (const [origin,cam] of [[SCHOOL_ORIGIN,SCHOOL_CAM],[ROOM_ORIGIN,ROOM_CAM]]) {
    for (const aspect of [320/568,390/844,768/1024,1]) {
      const camera = new THREE.PerspectiveCamera(64,aspect,.1,700);
      const target = new THREE.Vector3(), ray = new THREE.Raycaster();
      setInteriorCameraGoal(origin,cam,origin,camera,camera.position,target);
      camera.lookAt(target); camera.updateMatrixWorld();
      for (const x of [-cam.halfWidth,0,cam.halfWidth]) for (const z of [cam.front,2*cam.middle-cam.front]) {
        const floor = origin.clone().add(new THREE.Vector3(x,0,z)), v=floor.clone().project(camera);
        assert.ok(Math.abs(v.x)<1 && Math.abs(v.y)<.8 && Math.abs(v.z)<1);
        ray.setFromCamera(v,camera);
        assert.ok(ray.ray.distanceToPoint(floor)<1e-8);
      }
    }
  }
});

test('回転で家具を離しても配置や向きの記録は変わらない', () => {
  const piece = {x:2,z:3,mesh:new THREE.Object3D()};
  const room = Object.create(Room.prototype);
  room.pieces=[piece]; piece.mesh.userData.piece=piece;
  room.pick=()=>{};
  room.tap({intersectObjects:()=>[{object:piece.mesh}]},100,200);
  piece.x=piece.mesh.position.x=-1;
  room.cancelDrag();
  assert.equal(room.drag,null);
  assert.deepEqual([piece.x,piece.z,piece.mesh.position.x,piece.mesh.position.z],[2,3,2,3]);
});

test('通常の大小画面は一段高い約25度の俯瞰方向を全八島で保つ', () => {
  const reference = new THREE.Vector3(-1.8, -17.75, -38).normalize();
  const pitch = Math.atan2(-reference.y, Math.hypot(reference.x, reference.z)) * 180 / Math.PI;
  assert.ok(pitch > 24.9 && pitch < 25.1, '従来の約16度より一段高い俯角にする');
  const seventh = new THREE.Vector3(0, conceptWalkHeight(7, 0, 0), 0);
  const seventhGoal = goals(7, seventh, false, true);
  assert.ok(seventhGoal.weight > .95);
  assert.ok(seventhGoal.target.clone().sub(seventhGoal.eye).normalize().distanceTo(reference) < 1e-12);
  for (const [id, layout] of Object.entries(CONCEPT_LAYOUTS)) {
    const number = Number(id);
    for (const [x, z] of [layout.spawn, layout.hero]) {
      const position = new THREE.Vector3(x, conceptWalkHeight(number, x, z), z);
      for (const compactHud of [false, true]) {
        const { eye, target } = goals(number, position, compactHud, true);
        const direction = target.clone().sub(eye).normalize();
        assert.ok(direction.distanceTo(reference) < 1e-12, `第${number}島の視線角が違う`);
        assert.ok(Math.abs((target.y - eye.y) + 17.75) < 1e-9, `第${number}島の地形追従と視線角`);
        if (number !== 4 || x !== layout.hero[0] || z !== layout.hero[1])
          assert.ok(Math.abs(eye.y - position.y - 18.7 * (number === 6 ? .88 : .84)) < 1e-9, `第${number}島の通常位置の高さ`);
      }
    }
  }
});

test('全八島の到着時は従来より16%近づき、俯角と画面の大小による距離を変えない', () => {
  const previousDistance = Math.hypot(2.4, 18.7, 28);
  for (const [id, layout] of Object.entries(CONCEPT_LAYOUTS)) {
    const number = Number(id), [x, z] = layout.spawn;
    const position = new THREE.Vector3(x, conceptWalkHeight(number, x, z), z);
    for (const compactHud of [false, true]) {
      const { eye } = goals(number, position, compactHud, true);
      assert.ok(Math.abs(eye.distanceTo(position) / previousDistance - (number === 6 ? .88 : .84)) < 1e-9, `第${number}島の寄り具合が違う`);
    }
  }
});

test('第一島の出発画面では船の帆がうさぎを隠さない', () => {
  assert.deepEqual([LANDMARKS.spawn.x, LANDMARKS.spawn.z], CONCEPT_LAYOUTS[1].spawn);
  const [x, z] = CONCEPT_LAYOUTS[1].spawn;
  const position = new THREE.Vector3(x, conceptWalkHeight(1, x, z), z);
  const { eye, target } = goals(1, position, false, true);
  const camera = new THREE.PerspectiveCamera(48, 1280 / 720, .1, 700);
  camera.position.copy(eye); camera.lookAt(target); camera.updateMatrixWorld(true);
  const boat = makeBoat();
  boat.position.set(DOCK.x, getHeight(DOCK.x, DOCK.z), DOCK.z + 2);
  boat.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  for (let y = .2; y <= 2.4; y += .2) {
    for (let dx = -.6; dx <= .6; dx += .15) {
      const point = position.clone().add(new THREE.Vector3(dx, y, 0));
      const direction = point.clone().sub(eye), distance = direction.length();
      raycaster.set(eye, direction.normalize());
      assert.ok(!raycaster.intersectObject(boat, true).some(hit => hit.distance < distance - .02), '船がうさぎのからだを隠す');
    }
  }
  const toPixels = point => (point.clone().project(camera).x + 1) * 640;
  const sail = boat.children.find(object => object.geometry?.type === 'PlaneGeometry');
  assert.ok(sail);
  const sailBounds = new THREE.Box3().setFromObject(sail);
  const sailLeft = Math.min(...[sailBounds.min.x, sailBounds.max.x].flatMap(px =>
    [sailBounds.min.y, sailBounds.max.y].map(py => toPixels(new THREE.Vector3(px, py, sailBounds.min.z)))));
  const rabbitRight = Math.max(...[rabbitBounds.min.x, rabbitBounds.max.x].flatMap(px =>
    [rabbitBounds.min.y, rabbitBounds.max.y].map(py => toPixels(position.clone().add(new THREE.Vector3(px, py, 0))))));
  // ひいて みる ぶんだけ、これまでの30pxの すきまも おなじ ひりつで ちぢむ。
  const clearGap = 30 * Math.hypot(2.4, 9.7, 24) / eye.distanceTo(position);
  assert.ok(sailLeft > rabbitRight + clearGap, `帆とうさぎの間に見える空間がある: ${sailLeft - rabbitRight}`);
});

function bridgeMeshes(number) {
  const scenery = { number, group: new THREE.Group(), solids: [], animated: [] };
  buildConceptBridges(scenery);
  scenery.group.updateMatrixWorld(true);
  return number === 3 ? scenery.group.children.slice(0, 1) : scenery.group.children.slice(0, 3);
}

function bridgeHits(meshes, eye, point) {
  const delta = point.clone().sub(eye);
  const ray = new THREE.Raycaster(eye, delta.clone().normalize(), 0, delta.length() - .03);
  return ray.intersectObjects(meshes, true).length;
}

test('到着地点と橋外は採用画角を厳密に保ち、ほかの島へ影響しない', () => {
  for (const [id, layout] of Object.entries(CONCEPT_LAYOUTS)) {
    const number = Number(id);
    const points = [layout.spawn];
    if (number === 3) points.push([0, -16]);
    if (number === 7) points.push([0, -20]);
    if (number !== 3 && number !== 7) points.push(layout.hero);
    for (const [x, z] of points) {
      const position = new THREE.Vector3(x, conceptWalkHeight(number, x, z), z);
      const { view, eye, target, weight } = goals(number, position);
      assert.equal(weight, 0, `第${number}島 ${x},${z}`);
      assert.ok(eye.equals(position.clone().add(new THREE.Vector3(...view.offset))));
      assert.ok(target.equals(position.clone().add(new THREE.Vector3(...view.lookOffset))));
      assert.equal(view.fov, (layout.camera ?? CONCEPT_CAMERA).fov);
    }
  }
});

test('第三・第七島の橋と出口を滑らかに補正する', () => {
  const bridge3 = CONCEPT_LAYOUTS[3].bridge;
  const bridges = [
    [3, bridge3.a, bridge3.b],
    ...CONCEPT_LAYOUTS[7].bridges.map(({ a, b }) => [7, a, b]),
  ];
  for (const [number, a, b] of bridges) {
    assert.ok(conceptBridgeCameraWeight(number, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) > .95);
    let previous = null;
    for (let step = -20; step <= 1020; step++) {
      const t = step / 1000, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      const position = new THREE.Vector3(x, conceptWalkHeight(number, x, z), z);
      const { view, eye, target, weight } = goals(number, position);
      assert.ok(Number.isFinite(weight) && weight >= 0 && weight <= 1);
      assert.ok(eye.toArray().every(Number.isFinite) && target.toArray().every(Number.isFinite));
      assert.equal(view.fov, CONCEPT_LAYOUTS[number].camera.fov);
      if (previous) {
        // 0.03m ほどの いどうで かめらだけ とびはねない。
        const correction = eye.clone().sub(position);
        assert.ok(correction.distanceTo(previous) < .15, `第${number}島の橋端で視点が飛んだ`);
      }
      previous = eye.clone().sub(position);
    }
    assert.ok(conceptBridgeCameraWeight(number, b[0], b[1]) > .9);
    if (number === 3 || a[0] === 0)
      assert.equal(conceptBridgeCameraWeight(number, a[0], a[1]), 0);
  }
});

test('第四島の木橋と対岸でも、実際の手すりがウサギの足と胴体を隠さない',()=>{
  const scenery={number:4,layout:CONCEPT_LAYOUTS[4],group:new THREE.Group(),solids:[],groundAt:(x,z)=>conceptHeight(4,x,z)};
  buildForestDetail(scenery);scenery.group.updateMatrixWorld(true);
  const bridge=scenery.group.getObjectByName('こうぼうの はし');
  const route = [];
  for (let x = 9; x <= 18; x += .25) route.push([x, 4]);
  route.push([18, 0]);
  let previous = null;
  for(const [x,z] of route){
    const position=new THREE.Vector3(x,conceptWalkHeight(4,x,z),z);
    for(const [compactHud,visibleHud] of [[false,false],[false,true],[true,true]]){
      if (!visibleHud && ![[11, 4], [14, 4], [17, 4], [18, 0]].some(([px, pz]) => x === px && z === pz)) continue;
      const {eye,target,view}=goals(4,position,compactHud,visibleHud);
      for(const part of [...feet,bodyCentre])assert.equal(bridgeHits([bridge],eye,position.clone().add(part)),0,`${x},${z} 小画面=${compactHud} 通常画面=${visibleHud}: 橋が身体を隠す`);
      const camera=new THREE.PerspectiveCamera(view.fov,16/9,.1,450);camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld();
      for(const part of [...feet,bodyCentre])assert.ok(Math.abs(position.clone().add(part).project(camera).y)<.9,`${x},${z}: 身体が画面外`);
      if (visibleHud) {
        const direction = target.clone().sub(eye);
        assert.ok(direction.distanceTo(new THREE.Vector3(-1.8, -17.75, -38)) < 1e-9, `${x},${z}: 視線角が変わった`);
        if (previous && !compactHud && z === 4)
          assert.ok(eye.clone().sub(position).distanceTo(previous) < 1, `${x},${z}: 視点が飛んだ`);
        if (!compactHud) previous = eye.clone().sub(position);
      }
    }
  }
});

test('第三島の実橋ではウサギの足と胴体が見え、時計塔も画面に入る', () => {
  const x = CONCEPT_LAYOUTS[3].hero[0], z = CONCEPT_LAYOUTS[3].hero[1] + 10;
  const position = new THREE.Vector3(x, conceptWalkHeight(3, x, z), z);
  const { view, eye, target } = goals(3, position);
  const originalEye = position.clone().add(new THREE.Vector3(...view.offset));
  const meshes = bridgeMeshes(3);
  assert.ok(bridgeHits(meshes, originalEye, position.clone().add(bodyCentre)) > 0, '元の視点では橋が胴体を隠す');
  for (const part of [...feet, bodyCentre])assert.equal(bridgeHits(meshes, eye, position.clone().add(part)), 0, `橋が身体を隠す: ${part.toArray()}`);

  const camera = new THREE.PerspectiveCamera(view.fov, 16 / 9, .1, 450);
  camera.position.copy(eye); camera.lookAt(target); camera.updateMatrixWorld();
  const foot = position.clone().add(feet[0]).project(camera);
  const body = position.clone().add(bodyCentre).project(camera);
  const towerMiddle = new THREE.Vector3(0, conceptWalkHeight(3, 0, -21) + 10, -21).project(camera);
  assert.ok(foot.y > -.9 && foot.y < .8, '足が画面内にある');
  assert.ok(body.y > -.8 && body.y < .8, '胴体が画面内にある');
  assert.ok(Math.abs(towerMiddle.x) < 1 && towerMiddle.y > -1 && towerMiddle.y < .9, '時計塔の中段も画面内にある');
});

test('第七島の中央橋と左右の橋でも足と胴体が見え、街も画面に入る', () => {
  const meshes = bridgeMeshes(7);
  for (const [x, z] of [[0, -6], [0, 0], [-10, -4], [10, -5]]) {
    const position = new THREE.Vector3(x, conceptWalkHeight(7, x, z), z);
    const { view, eye, target, weight } = goals(7, position);
    assert.ok(weight > .95);
    for (const part of [...feet, bodyCentre])assert.equal(bridgeHits(meshes, eye, position.clone().add(part)), 0, `第七島 ${x},${z} ${part.toArray()}`);
    const camera = new THREE.PerspectiveCamera(view.fov, 16 / 9, .1, 450);
    camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld();
    const foot = position.clone().add(feet[0]).project(camera);
    const city = new THREE.Vector3(0, conceptWalkHeight(7, 0, -20) + 8, -20).project(camera);
    assert.ok(foot.y > -.9 && foot.y < .8, `第七島 ${x},${z} の足が画面外`);
    assert.ok(Math.abs(city.x) < 1 && city.y > -1 && city.y < 1, `第七島 ${x},${z} の街が画面外`);
  }
});

test('第三島の橋全長と出口、第七島の橋出口でも身体が手すりに隠れない', () => {
  const terrain3 = { number: 3, layout: CONCEPT_LAYOUTS[3], group: new THREE.Group(), groundAt: (x, z) => conceptWalkHeight(3, x, z), time: { value: 0 } };
  ConceptScenery.prototype.buildTerrain.call(terrain3);
  terrain3.group.updateMatrixWorld(true);
  const routes = [
    [3, [CONCEPT_LAYOUTS[3].bridge.a, CONCEPT_LAYOUTS[3].bridge.b, [0, -16]]],
    [7, [[0, 15], [0, -16]]],
    [7, [[-17, -4], [-19, -4]]],
    [7, [[17, -5], [19, -5]]],
  ];
  for (const [number, points] of routes) {
    const meshes = bridgeMeshes(number);
    if (number === 3) meshes.push(terrain3.terrain);
    for (let segment = 1; segment < points.length; segment++) {
      const a = points[segment - 1], b = points[segment];
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .25);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        const position = new THREE.Vector3(x, conceptWalkHeight(number, x, z), z);
        for (const [compactHud, visibleHud] of [[false, false], [false, true], [true, true]]) {
          const { eye, target } = goals(number, position, compactHud, visibleHud);
          for (const part of [...feet, bodyCentre]) {
            assert.equal(bridgeHits(meshes, eye, position.clone().add(part)), 0, `第${number}島 ${x.toFixed(2)},${z.toFixed(2)} ${part.toArray()} 小画面=${compactHud}`);
          }
          if (compactHud) {
            const camera = new THREE.PerspectiveCamera(48, 667 / 375, .1, 450);
            camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld();
            const foot = position.clone().add(new THREE.Vector3(0, rabbitBounds.min.y, 0)).project(camera);
            const footY = (1 - foot.y) * 375 / 2;
            assert.ok(footY < 260, `第${number}島 ${x.toFixed(2)},${z.toFixed(2)} の足が下部メニューと重なる: ${footY}`);
          }
        }
      }
    }
  }
});

test('小さい横画面の橋上でもウサギが左右の操作ボタンに重ならない', () => {
  const points = [
    [3, CONCEPT_LAYOUTS[3].bridge.a], [3, [12, -4]], [3, CONCEPT_LAYOUTS[3].bridge.b],
    [4, [11, 4]], [4, [14, 4]], [4, [17, 4]], [4, [18, 0]],
    [7, [0, 0]], [7, [-17, -4]], [7, [-19, -4]], [7, [17, -5]], [7, [19, -5]],
  ];
  for (const [number, [x, z]] of points) {
    const position = new THREE.Vector3(x, conceptWalkHeight(number, x, z), z);
    const { eye, target } = goals(number, position, true, true);
    const camera = new THREE.PerspectiveCamera(48, 667 / 375, .1, 450);
    camera.position.copy(eye); camera.lookAt(target); camera.updateMatrixWorld();
    const pixels = [];
    for (const px of [rabbitBounds.min.x, rabbitBounds.max.x])
      for (const py of [rabbitBounds.min.y, rabbitBounds.max.y])
        for (const pz of [rabbitBounds.min.z, rabbitBounds.max.z]) {
          const point = position.clone().add(new THREE.Vector3(px, py, pz)).project(camera);
          pixels.push([(1 + point.x) * 667 / 2, (1 - point.y) * 375 / 2]);
        }
    const left = Math.min(...pixels.map(point => point[0]));
    const right = Math.max(...pixels.map(point => point[0]));
    const bottom = Math.max(...pixels.map(point => point[1]));
    assert.ok(left > 135 || bottom < 240, `第${number}島 ${x},${z} の身体が左操作へ重なる: ${left},${bottom}`);
    assert.ok(right < 540 || bottom < 245, `第${number}島 ${x},${z} の身体が右操作へ重なる: ${right},${bottom}`);
  }
});

test('小さい横画面では全八島のウサギ全身が下部メニューより上にあり、主役も画面に残る', () => {
  for (const [id, layout] of Object.entries(CONCEPT_LAYOUTS)) {
    const number = Number(id), [x, z] = layout.spawn;
    const position = new THREE.Vector3(x, conceptWalkHeight(number, x, z), z);
    const { view, eye, target } = goals(number, position, true, true);
    for (const fov of [48, 50]) {
      const camera = new THREE.PerspectiveCamera(fov, 667 / 375, .1, 450);
      camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld();
      const pixel = point => {
        const p = point.project(camera);
        return [(1 + p.x) * 667 / 2, (1 - p.y) * 375 / 2];
      };
      const [headX, headY] = pixel(position.clone().add(new THREE.Vector3(0, rabbitBounds.max.y, 0)));
      const [footX, footY] = pixel(position.clone().add(new THREE.Vector3(0, rabbitBounds.min.y, 0)));
      // そらの たかい たてものは、ちかづくと てっぺんが みきれる。まちなみの なかほどを のこす。
      const heroHeight = number === 7 ? 7 : 10;
      const [heroX, heroY] = pixel(new THREE.Vector3(layout.hero[0], conceptWalkHeight(number, ...layout.hero) + heroHeight, layout.hero[1]));
      assert.ok(headX > 100 && headX < 567 && footX > 100 && footX < 567, `第${number}島のウサギが横から外れる`);
      assert.ok(headY >= 90 && headY < footY && footY < 260, `第${number}島のウサギが下部メニューと重なる: ${headY},${footY} FOV=${fov}`);
      assert.ok(heroX > 0 && heroX < 667 && heroY > -5 && heroY < 240, `第${number}島の主役が画面から外れる: ${heroX},${heroY} FOV=${fov}`);
    }
    const normal = goals(number, position);
    assert.ok(!eye.equals(normal.eye) || !target.equals(normal.target));
  }
});

test('通常の横画面でも全八島のウサギ全身を下部ボタンより上へ写す',()=>{
  for(const [id,layout] of Object.entries(CONCEPT_LAYOUTS)){
    const number=Number(id),[x,z]=layout.spawn,position=new THREE.Vector3(x,conceptWalkHeight(number,x,z),z);
    const {eye,target}=goals(number,position,false,true),camera=new THREE.PerspectiveCamera(48,1280/720,.1,450);
    camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld();
    const pixel=point=>{const p=point.project(camera);return [(1+p.x)*640,(1-p.y)*360];};
    const [hx,hy]=pixel(position.clone().add(new THREE.Vector3(0,rabbitBounds.max.y,0)));
    const [fx,fy]=pixel(position.clone().add(new THREE.Vector3(0,rabbitBounds.min.y,0)));
    assert.ok(hx>180&&hx<1100&&fx>180&&fx<1100,`第${number}島の身体が横に外れる`);
    assert.ok(hy>160&&hy<fy&&fy<610,`第${number}島の身体がボタンへ重なる ${hy},${fy}`);
  }
});

test('通常プレイでは島メニューの開閉によらず共通俯瞰を使う', () => {
  const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const cameraGoalSource = source.slice(source.indexOf('function cameraGoal()'), source.indexOf('function snapCamera()'));
  const selected = [], state = { hidden: false };
  const context = {
    mode: 'play', place: 'learning-6', window: { innerWidth: 667, innerHeight: 375 },
    player: { pos: new THREE.Vector3(0, 1, 4) }, cameraSubject: new THREE.Vector3(), landmark: null,
    camTarget: new THREE.Vector3(), lookTarget: new THREE.Vector3(),
    harborErrands: { gathering: { cameraPose: null } },
    islandNumber: () => 6, CONCEPT_LAYOUTS, CONCEPT_CAMERA,
    setConceptCameraGoal: (...args) => selected.push(args.slice(5)),
    $: () => ({ classList: { contains: () => state.hidden } }),
  };
  vm.runInNewContext(`${cameraGoalSource}\ncameraGoal()`, context);
  assert.deepEqual(selected.pop(), [true, true, 667/375]);
  state.hidden = true;vm.runInNewContext('cameraGoal()', context);assert.deepEqual(selected.pop(), [true, true, 667/375]);
  state.hidden = false;context.window.innerHeight = 720;context.window.innerWidth = 1280;
  vm.runInNewContext('cameraGoal()', context);assert.deepEqual(selected.pop(), [false, true, 1280/720]);
  context.window.innerHeight = 667;context.window.innerWidth = 375;
  vm.runInNewContext('cameraGoal()', context);assert.deepEqual(selected.pop(), [false, true, 375/667]);
  context.window.innerHeight = 375;context.window.innerWidth = 667;context.mode = 'title';
  vm.runInNewContext('cameraGoal()', context);assert.deepEqual(selected.pop(), [false, false, 667/375]);
});

test('名物を眺める平行移動は低い描画頻度でも向きを保ち、行き過ぎない',()=>{
  const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  const start=source.indexOf('    const cameraDt ='),end=source.indexOf('    camera.lookAt(lookAt);',start);
  const step=source.slice(start,end+'    camera.lookAt(lookAt);'.length);
  const camera=new THREE.PerspectiveCamera(),lookAt=new THREE.Vector3(.6,.95,-10);
  camera.position.set(2.4,18.7,28);
  const offset=camera.position.clone().sub(lookAt);
  const camTarget=camera.position.clone().add(new THREE.Vector3(0,24,18));
  const lookTarget=lookAt.clone().add(new THREE.Vector3(0,24,18));
  for(const elapsed of [1/60,1/15,1,3]){
    const before=camera.position.distanceTo(camTarget);
    vm.runInNewContext(step,{landmark:{active:true},presentationDt:elapsed,dt:Math.min(.05,elapsed),camera,lookAt,camTarget,lookTarget});
    assert.ok(camera.position.clone().sub(lookAt).distanceTo(offset)<1e-8,'共通の俯瞰方向と距離を保つ');
    assert.ok(camera.position.distanceTo(camTarget)<=before,'目標へ近づく');
    assert.ok(camera.position.y<=camTarget.y&&lookAt.y<=lookTarget.y,'目標を越えて揺れない');
  }
});
