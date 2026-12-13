import { CONCEPT_LAYOUTS } from './concept-island-layout.js';

const smooth = (a, b, value) => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function spanWeight(x, z, span) {
  const dx = span.b[0] - span.a[0];
  const dz = span.b[1] - span.a[1];
  const length = Math.hypot(dx, dz);
  const along = ((x - span.a[0]) * dx + (z - span.a[1]) * dz) / length;
  const across = Math.abs((x - span.a[0]) * dz - (z - span.a[1]) * dx) / length;
  const ends = smooth(0, 2.5, along) * (1 - smooth(length - 2.5, length, along));
  const sides = 1 - smooth(span.width / 2 - .7, span.width / 2 + .2, across);
  return ends * sides;
}

// はしの はしから ゆっくり ちかづく ための おもみ。
export function conceptBridgeCameraWeight(number, x, z) {
  if(number===4)return smooth(7.3,10.5,x)*(1-smooth(17,20.8,x))*(1-smooth(1.6,6.2,Math.abs(z-4)));
  if (number === 3) {
    const bridge = CONCEPT_LAYOUTS[3].bridge;
    const exit = 1 - smooth(2, 7, Math.hypot(x - bridge.b[0], z - bridge.b[1]));
    return Math.max(spanWeight(x, z, bridge), exit);
  }
  if (number === 7) {
    let weight = 0;
    for (const bridge of CONCEPT_LAYOUTS[7].bridges) {
      weight = Math.max(weight, spanWeight(x, z, bridge));
      const exit = 1 - smooth(1, 4, Math.hypot(x - bridge.b[0], z - bridge.b[1]));
      weight = Math.max(weight, exit);
      if (bridge !== CONCEPT_LAYOUTS[7].bridges[0]) {
        const otherExit = 1 - smooth(1, 4, Math.hypot(x - bridge.a[0], z - bridge.a[1]));
        weight = Math.max(weight, otherExit);
      }
    }
    return weight;
  }
  return 0;
}

// offset と lookOffset を たもったまま、はしの うえだけ うさぎを みやすくする。
// outPosition と outTarget は さいりようできる Vector3。fov は かえない。
export function setConceptCameraGoal(number, playerPosition, view, outPosition, outTarget, compactHud = false, visibleHud = false, aspect = 16/9) {
  const weight = conceptBridgeCameraWeight(number, playerPosition.x, playerPosition.z);
  if (visibleHud || compactHud) {
    // これまでより ひとだん うえの やく25どで、どの しまも みおろす。
    // ちいさい がめんも おなじ むきを たもち、うさぎを したの ぼたんより うえに おく。
    // だいさんの ななめばしでは、むきを かえずに よこへ すべらせて てすりを よける。
    let sideStep = number === 3 ? 9.6 * weight : 0;
    if (number === 7) {
      const [, left, right] = CONCEPT_LAYOUTS[7].bridges;
      const bridgeWeight = bridge => Math.max(
        spanWeight(playerPosition.x, playerPosition.z, bridge),
        1 - smooth(1, 4, Math.hypot(playerPosition.x - bridge.a[0], playerPosition.z - bridge.a[1])),
        1 - smooth(1, 4, Math.hypot(playerPosition.x - bridge.b[0], playerPosition.z - bridge.b[1])),
      );
      sideStep -= 10.4 * bridgeWeight(left);
      sideStep += 5.6 * bridgeWeight(right);
    }
    // だいよんの はしでは てすりを よけるため、むきを かえずに ちかづく。
    const fourthWeight = number === 4 ? Math.max(
      weight,
      1 - smooth(0, 3, Math.hypot(playerPosition.x - 9, playerPosition.z - 4)),
      1 - smooth(4, 6.5, Math.hypot(playerPosition.x - 18, playerPosition.z)),
    ) : 0;
    // みおろす むきを たもち、うさぎへ 16% ちかづく。だいろくは けしきを たもつ。
    const distanceScale = number === 6 ? .88 : .84;
    const eyeX = 2.4 * distanceScale;
    const eyeY = (18.7 - 5 * fourthWeight) * distanceScale;
    const eyeZ = (28 - 10 * fourthWeight) * distanceScale;
    outPosition.set(playerPosition.x + eyeX + sideStep, playerPosition.y + eyeY, playerPosition.z + eyeZ);
    outTarget.set(playerPosition.x + eyeX + sideStep - 1.8, playerPosition.y + eyeY - 17.75, playerPosition.z + eyeZ - 38);
    if (aspect <= 1) {
      // 手すりを避けた目の位置を保ち、縦の細い画面でも足元を中央寄りに映す。
      outTarget.x = outPosition.x - (eyeX + sideStep) * 38 / eyeZ;
    }
    return weight;
  }
  const lift = number === 4 ? 8 : number === 3 ? 6 : 4.5;
  const lowerAim = number === 4 ? 9 : number === 3 ? 7.5 : 5;
  const stepBack = number === 3 ? -4 : 0;
  outPosition.set(
    playerPosition.x + view.offset[0],
    playerPosition.y + view.offset[1] + lift * weight,
    playerPosition.z + view.offset[2] + stepBack * weight,
  );
  outTarget.set(
    playerPosition.x + view.lookOffset[0],
    playerPosition.y + view.lookOffset[1] - lowerAim * weight,
    playerPosition.z + view.lookOffset[2],
  );
  // ちいさい がめんでは、したの ボタンより うえに からだを うつす。
  if (compactHud) {
    if (number === 3) outTarget.y -= 7;
    else if (number === 7) { outPosition.z += 12 * (1 - weight); outTarget.y -= 4 + 2 * weight; }
    else { outPosition.z += 12; outTarget.y -= 4; }
  }else if(visibleHud){
    if(number===3)outTarget.y-=3.5;
    else{outPosition.z+=6;outTarget.y-=2.5;}
  }
  return weight;
}

// 教室と部屋では、手前の両隅まで入る距離を実際の画角から求める。
export function setInteriorCameraGoal(origin, cam, player, camera, eye, target) {
  if (camera.aspect > 1) {
    const dx = (player.x - origin.x) * cam.follow;
    eye.copy(origin).add(cam.pos).setX(origin.x + dx);
    target.copy(origin).add(cam.look).setX(origin.x + dx);
    return;
  }
  target.copy(origin).add(cam.look).setZ(origin.z + cam.middle);
  eye.copy(cam.pos).sub(cam.look).normalize();
  const halfWidth = Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
  const distance = (cam.halfWidth + .25) / halfWidth + (cam.front - cam.middle) * eye.z;
  eye.multiplyScalar(Math.max(cam.pos.distanceTo(cam.look), distance)).add(target);
}
