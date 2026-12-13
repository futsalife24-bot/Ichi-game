import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';
import { IslandLearning } from '../src/island-learning.js';
import { LearningInvitation, invitationBubblePosition } from '../src/learning-invitation.js';
import { LearningInvitationWorld } from '../src/learning-invitation-world.js';
import { freshSave } from '../src/save.js';
import { conceptWalkHeight } from '../src/concept-terrain.js';
import { INVITATION_WORLD_PLACES } from '../src/learning-invitation-world.js';
import { bubbleLayoutChanged } from '../src/play-controls.js';
import { UI } from '../src/ui.js';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const connection = main.match(/const learning = new IslandLearning\([\s\S]*?onFree: \(\) => refreshActivityInput\(\) \}\);/)[0];
const presentation = main.slice(main.indexOf('const invitationHead ='), main.indexOf('function endAllFishing()'));

class FakeClassList {
  constructor(owner) { this.owner = owner; }
  add(name) { this.owner.className = [...new Set([...this.owner.className.split(' '), name])].join(' ').trim(); }
  remove(name) { this.owner.className = this.owner.className.split(' ').filter(value => value !== name).join(' '); }
  contains(name) { return this.owner.className.split(' ').includes(name); }
  toggle(name, force) { if (force ?? !this.contains(name)) this.add(name); else this.remove(name); }
}
class FakeElement {
  constructor(tag) { this.tagName = tag; this.className = ''; this.classList = new FakeClassList(this); this.children = []; this.dataset = {}; this.style = {}; this.textContent = ''; this.hidden = false; this.rect = null; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(key, value) { this[key] = value; }
  getAttribute(key) { return this[key] ?? null; }
  querySelector(tag) { return this.children.find(child => child.tagName === tag); }
  get firstChild() { return this.children[0] ?? this; }
  getBoundingClientRect() { return this.rect ?? { left: 0, top: 0, width: 230, height: 64, right: 230, bottom: 64 }; }
  getClientRects() { return this.rect ? [this.rect] : []; }
}

function browser(run) {
  const oldDocument = globalThis.document, oldWindow = globalThis.window;
  const elements = new Map();
  const document = {
    body: new FakeElement('body'), head: new FakeElement('head'),
    createElement: tag => {
      const element = new FakeElement(tag);
      element.style.setProperty = (name, value) => { element.style[name] = value; };
      return element;
    }, querySelector: () => null,
    getElementById: id => elements.get(id) ?? null, addEventListener() {},
  };
  const button = new FakeElement('button'); button.children = [{ textContent: '🐤' }, new FakeElement('span')]; elements.set('btnResidentTalk', button);
  globalThis.document = document; globalThis.window = { innerWidth: 1280, innerHeight: 720, speechSynthesis: { cancel() {}, getVoices: () => [] } };
  try { run({ document, elements, button }); } finally { globalThis.document = oldDocument; globalThis.window = oldWindow; }
}

function setup({ failOn = Infinity, initialSave, languageFirst = false } = {}) {
  const save = initialSave ?? freshSave();
  save.observations = { domains: { count: { started: 10 }, shape: { started: 10 }, language: { started: languageFirst ? 0 : 10 }, color: { started: languageFirst ? 10 : 0 } } };
  const scene = new THREE.Scene(), area = { scene, groundAt: (x, z) => conceptWalkHeight(1, x, z) };
  const camera = new THREE.PerspectiveCamera(50, 1280 / 720, .1, 1000);
  camera.position.set(14, 12, 21); camera.lookAt(4, 1, 11);
  let writes = 0, saved = null, refreshes = 0, stopped = 0, blocked = false, questStartAllowed = true, mode = 'play', place = 'island';
  const failedWrites = new Set(Array.isArray(failOn) ? failOn : [failOn]);
  const persist = () => { writes++; if (failedWrites.has(writes) || blocked) return false; saved = structuredClone(save); return true; };
  const questStarts = [];
  const player = { pos: new THREE.Vector3(), setTarget(v) { this.target = v?.clone() ?? null; } };
  const voice = { token: 0, say() { this.token++; }, stop() { stopped++; this.token++; }, busy: false };
  const input = { enabled: true, reset() {}, getMove: () => ({x:0,y:0}) };
  const ui = { panelOpen: false };
  const help = { focused: false, modal: false, stop() {}, start() {} };
  const adventure = { focused: false, modal: false };
  const harborErrands = { focused: false, modal: false };
  const element = id => globalThis.document.getElementById(id);
  const context = {
    IslandLearning, LearningInvitation, LearningInvitationWorld, THREE, scene, camera, window: globalThis.window, save,
    persist, voice, audio: { tap() {} }, effects: { hideGuide() {} }, ui, input, player,
    canExplore: () => !context.invitation.dialogOpen && !context.playTimer.paused,
    quests: { stop() {}, startInvitation(id) { questStarts.push(id); return questStartAllowed && persist(); } }, help, adventure, harborErrands,
    learningAreas: new Map(), endAllFishing() {}, refreshActivityInput() { refreshes++; input.enabled = !context.invitation?.dialogOpen && !context.learning?.opened; },
    islandNumber: () => 1, developerMenuOpen: () => false, harborBusy: () => false,
    playTimer: { paused: false }, saveBlocked: false, islandLoading: false, forestLoading: false, transitioning: false, homePaused: false,
    get mode() { return mode; }, set mode(value) { mode = value; }, get place() { return place; }, set place(value) { place = value; },
    env: () => area, document: globalThis.document, $: element,
    invitationEnv: null, invitationNumber: 0, invitationDialogKnown: false, bubbleLayoutChanged,
  };
  vm.runInNewContext(`let landmark = null; let invitation = null; let invitationOpening = false;\n${connection}\n${presentation}\nthis.learning = learning; this.invitation = invitation; this.invitationWorld = invitationWorld; this.updateInvitation = updateInvitation; this.pauseInvitation = pauseInvitation; this.syncInvitationDialog = syncInvitationDialog;`, context);
  return { context, save, scene, area, player, input, voice, questStarts, setFail: value => { blocked = value; }, setQuestStart: value => { questStartAllowed = value; }, get saved() { return saved; }, get writes() { return writes; }, get refreshes() { return refreshes; }, get stopped() { return stopped; } };
}

function visitResident(s, number = 1) {
  const { context, player, scene } = s;
  const area = number === 1 ? s.area : { group: new THREE.Group(), groundAt: (x, z) => conceptWalkHeight(number, x, z) };
  if (number !== 1) scene.add(area.group);
  context.islandNumber = () => number;
  context.place = number === 1 ? 'island' : number === 2 ? 'second' : `learning-${number}`;
  context.env = () => area;
  const [x, z] = INVITATION_WORLD_PLACES[number].resident;
  player.pos.set(x, area.groundAt(x, z), z);
  context.invitation.beginSession();
  context.updateInvitation(.016, number * 1000);
}

test('主画面の接続で全８島の道脇に近づくと話せて、別画面では隠れる', () => browser(() => {
  for (let number = 1; number <= 8; number++) {
    const s = setup(), { context, player, scene } = s;
    context.invitation.beginSession();
    const area = number === 1 ? s.area : { group: new THREE.Group(), groundAt: (x, z) => conceptWalkHeight(number, x, z) };
    if (number !== 1) scene.add(area.group);
    context.islandNumber = () => number;
    context.place = number < 4 ? number === 2 ? 'second' : number === 3 ? 'town' : 'island' : `learning-${number}`;
    context.env = () => area;
    const [x, z] = INVITATION_WORLD_PLACES[number].resident;
    player.pos.set(x, area.groundAt(x, z), z);
    context.updateInvitation(.016, number * 1000);
    assert.equal(context.invitationWorld.current.number, number);
    assert.ok(context.invitationWorld.nearResident(player.pos));
    assert.equal(context.invitation.nearResident, true);
    assert.equal(context.$('btnResidentTalk').classList.contains('hidden'), false);
    context.help.focused = true; context.updateInvitation(.016, number * 1000 + 1);
    assert.equal(context.invitation.visible, false);
    context.help.focused = false;
    context.place = 'school'; context.updateInvitation(.016, number * 1000 + 2);
    assert.equal(context.invitationWorld.current, null);
    assert.equal(context.$('btnResidentTalk').classList.contains('hidden'), true);
    context.invitationWorld.dispose();
  }
}));

test('風船探しとごほうびの間は誘わず、散歩に戻れば同じ住民と話せる', () => browser(() => {
  const s=setup(), c=s.context;
  visitResident(s);
  let calls=0;
  c.voice.say=()=>{calls++;};
  for (const state of ['wait','active','done','reward']) {
    c.quests.state=state;
    c.updateInvitation(.016,50000);
    assert.equal(c.invitation.visible,false,state);
    assert.ok(c.$('btnResidentTalk').classList.contains('hidden'));
    assert.equal(calls,0);
  }
  c.quests.state='idle';
  c.updateInvitation(.016,51000);
  assert.equal(c.invitation.talk(),true);
}));

test('保留中に別の島へ渡っても、到着先の住民から話せる', () => browser(() => {
  const s = setup(), { context, player, scene } = s;
  context.invitation.beginSession();
  const first = INVITATION_WORLD_PLACES[1].resident;
  player.pos.set(first[0], s.area.groundAt(...first), first[1]);
  context.updateInvitation(.016, 1000);
  assert.equal(context.invitation.state.island, 1);
  const secondArea = { group: new THREE.Group(), groundAt: (x, z) => conceptWalkHeight(2, x, z) };
  scene.add(secondArea.group); context.place = 'second'; context.islandNumber = () => 2; context.env = () => secondArea;
  const second = INVITATION_WORLD_PLACES[2].resident;
  player.pos.set(second[0], secondArea.groundAt(...second), second[1]);
  context.updateInvitation(.016, 2000);
  assert.equal(context.invitation.state.island, 2);
  assert.equal(context.invitation.talk(), true);
  assert.equal(context.invitationWorld.current.number, 2);
  context.invitationWorld.dispose();
}));

test('第一島は会話中の学習入口を止め、選んだら歩く遊びへ戻る', () => browser(() => {
  const s = setup(), { context, save } = s;
  visitResident(s);
  assert.equal(context.invitation.talk(), true);
  context.syncInvitationDialog();
  assert.equal(s.input.enabled, false);
  assert.equal(context.learning.open(1), false);
  assert.equal(context.invitation.respond('accept'), true);
  const id = context.invitation.state.options[0];
  assert.equal(id, 'I01-Q01');
  const before = s.writes;
  assert.equal(context.invitation.choose(id), true);
  assert.deepEqual(s.questStarts, [id]);
  assert.equal(context.learning.opened, false);
  assert.equal(context.invitation.state.phase, 'done');
  assert.equal(context.invitation.dialogOpen, false);
  assert.equal(s.input.enabled, true);
  assert.equal(save.islandActivities?.completed?.includes(id) ?? false, false);
  assert.equal(s.writes - before, 1);
  context.invitationWorld.dispose();
}));

test('第一島の保存失敗と開始不能時は、選択画面と移動を壊さない', () => browser(() => {
  const s = setup({ failOn: 3 }), { context } = s;
  visitResident(s);
  context.invitation.talk(); context.invitation.respond('accept');
  const id = context.invitation.state.options[0];
  assert.equal(context.invitation.choose(id), false);
  assert.deepEqual(s.questStarts, [id]);
  assert.equal(context.learning.opened, false);
  assert.equal(context.invitation.state.phase, 'choice');
  assert.equal(context.invitation.dialogOpen, true);
  context.ui.panelOpen = true;
  const blockedWrites = s.writes;
  assert.equal(context.invitation.choose(id), false);
  assert.equal(s.writes, blockedWrites);
  assert.deepEqual(s.questStarts, [id]);
  context.ui.panelOpen = false;
  s.setQuestStart(false);
  assert.equal(context.invitation.choose(id), false);
  assert.equal(context.invitation.state.phase, 'choice');
  assert.equal(context.invitation.dialogOpen, true);
  assert.equal(context.learning.opened, false);
  assert.deepEqual(s.questStarts, [id, id]);
  s.setQuestStart(true);
  assert.equal(context.invitation.choose(id), true);
  assert.deepEqual(s.questStarts, [id, id, id]);
  assert.equal(context.invitation.dialogOpen, false);
  assert.equal(s.input.enabled, true);
  context.invitationWorld.dispose();
}));

test('開始保存が失敗しても、選択は保存上も完了にならない', () => browser(() => {
  const s = setup({ failOn: 3 }), { context, save } = s;
  visitResident(s);
  assert.equal(context.invitation.talk(), true);
  assert.equal(context.invitation.respond('accept'), true);
  const id = context.invitation.state.options[0];
  assert.equal(id, 'I01-Q01');
  assert.equal(context.invitation.choose(id), false);
  assert.equal(s.writes, 3);
  assert.equal(s.saved.learningInvitation.phase, 'choice');
  assert.equal(context.invitation.state.phase, 'choice');
  assert.equal(context.invitation.dialogOpen, true);
  assert.equal(context.learning.opened, false);
  assert.equal(save.stars, 0);
  assert.equal(s.input.enabled, false);
  assert.deepEqual(s.questStarts, [id]);
  assert.equal(s.input.enabled, false);
  assert.equal(save.stars, 0);
  context.invitationWorld.dispose();
}));

test('第二島の招待保存が失敗したら活動画面を閉じ、次回は同じ途中記録を再開する', () => browser(() => {
  const s = setup({ failOn: 4, languageFirst: true }), { context, save } = s;
  visitResident(s, 2);
  context.invitation.talk(); context.invitation.respond('accept');
  const id = context.invitation.state.options[0];
  assert.equal(id, 'I02-Q03');
  assert.equal(context.invitation.choose(id), false);
  assert.equal(context.learning.opened, false);
  assert.equal(context.invitation.state.phase, 'choice');
  assert.equal(save.islandActivities.current.id, id);
  assert.equal(save.islandActivities.completed.length, 0);
  assert.equal(context.invitation.choose(id), true);
  assert.deepEqual(context.learning.activityState, save.islandActivities.current);
  context.invitationWorld.dispose();
}));

test('第二島の活動完了後に招待保存だけ失敗しても、再入場で報酬や活動を繰り返さない', () => browser(() => {
  const s = setup({ failOn: 6, languageFirst: true }), { context, save } = s;
  visitResident(s, 2);
  context.invitation.talk(); context.invitation.respond('accept');
  const id = context.invitation.state.options[0];
  assert.equal(id, 'I02-Q03');
  assert.equal(context.invitation.choose(id), true);
  assert.equal(context.learning.activityAction({ type: 'pick', value: 'A' }), true);
  assert.equal(context.invitation.state.phase, 'playing');
  assert.equal(save.islandActivities.current.done, true);
  assert.deepEqual(save.islandActivities.completed, [id]);
  const resumed = setup({ initialSave: structuredClone(save) });
  visitResident(resumed, 2);
  assert.equal(resumed.context.invitation.state.phase, 'done');
  assert.equal(resumed.context.learning.opened, false);
  assert.deepEqual(resumed.save.islandActivities.completed, [id]);
  resumed.context.updateInvitation(.016, 2000);
  assert.equal(resumed.context.invitation.visible, false);
  context.invitationWorld.dispose();resumed.context.invitationWorld.dispose();
}));

function secondShore(s = setup()) {
  const c = s.context;
  c.islandNumber = () => 2;
  c.place = 'second';
  s.area.groundAt = (x,z) => conceptWalkHeight(2,x,z);
  s.player.pos.set(0,s.area.groundAt(0,5),5);
  c.invitation.beginSession();
  c.updateInvitation(.016,1000);
  return s;
}

test('声と一緒に出るおさそいも押せて、ほかの字幕に切り替われば操作を残さない', () => browser(() => {
  const s = setup(), c = s.context;
  const ui = Object.assign(Object.create(UI.prototype), {
    subtitleEl:new FakeElement('div'), subName:new FakeElement('div'), subText:new FakeElement('div'),
  });
  c.voice.say = (line, options) => { c.voice.token++; ui.subtitle(line.sub, 3000, options?.who); };
  try {
    secondShore(s);
    const call = ui.subText.firstChild;
    assert.match(call.textContent,/🐑.*いっしょに.*あそぼう/);
    assert.equal(call.tagName,'button');
    call.onclick();
    assert.ok(s.player.target);
    assert.equal(ui.subtitleEl.classList.contains('show'),false);
    assert.equal(ui.subText.children.length,0);
    c.invitationWorld.stopWalk();
    c.updateInvitation(.016,50000);
    assert.equal(ui.subText.firstChild.tagName,'button');
    ui.subtitle('がっこうに ついたよ');
    c.invitation.stopOwnVoice();
    assert.equal(ui.subtitleEl.classList.contains('show'),true);
    assert.equal(ui.subText.children.some(node=>node.tagName==='button'),false);
    assert.equal(s.player.target,null);
  } finally {
    clearInterval(ui.typeTimer); clearTimeout(ui.subTimer); c.invitationWorld.dispose();
  }
}));

test('遠い羊のふきだしも手元のボタンも、押してから到着したときだけ会話を開く', () => browser(({button}) => {
  for (const way of ['ふきだし','手元','羊']) {
    const s = secondShore(), c = s.context, invitation = c.invitation, writes = s.writes;
    assert.equal(invitation.nearResident,false);
    assert.equal(button.classList.contains('hidden'),false);
    assert.match(button.getAttribute('aria-label'),/ひつじさん.*はなす/);
    assert.ok(!invitation.bubble.disabled);
    if (way === '羊') {
      const point = c.invitationWorld.resident.position.clone();
      point.y += .8; point.project(c.camera);
      assert.equal(c.tapResident(0,0),false);
      assert.equal(c.tapResident((1+point.x)*640,(1-point.y)*360),true);
    } else (way === '手元' ? button : invitation.bubble).onclick();
    const target = s.player.target;
    assert.ok(target, way);
    button.onclick();
    assert.equal(s.player.target,target);
    c.updateInvitation(.016,1020);
    assert.equal(invitation.dialogOpen,false);
    assert.match(invitation.bubble.textContent,/いくよ/);
    s.player.pos.copy(target).add(new THREE.Vector3(-2,0,0));
    c.updateInvitation(.016,1100);
    assert.equal(s.player.target,null);
    assert.equal(invitation.dialogOpen,true);
    assert.equal(invitation.state.phase,'awaiting');
    assert.equal(s.writes,writes);
    assert.equal(button.classList.contains('hidden'),true);
    assert.equal(invitation.respond('walk'),true);
    c.updateInvitation(.016,1150);
    assert.equal(invitation.visible,false);
    assert.equal(s.input.enabled,true);
    c.invitationWorld.dispose();
  }
}));

test('行き先変更、スティック、別画面、中断の後に羊が勝手に話し始めない', () => browser(({button}) => {
  for (const action of ['行き先変更','スティック','別画面','中断']) {
    const s = secondShore(), c = s.context;
    button.onclick();
    assert.ok(s.player.target);
    const next = new THREE.Vector3(1,0,-5);
    if (action === '行き先変更') s.player.setTarget(next);
    if (action === 'スティック') s.input.getMove = () => ({x:-1,y:0});
    if (action === '別画面') c.ui.panelOpen = true;
    if (action === '中断') c.playTimer.paused = true;
    c.updateInvitation(.016,1100);
    assert.deepEqual(s.player.target,action === '行き先変更' ? next : null);
    c.ui.panelOpen = false; c.playTimer.paused = false;
    s.player.pos.set(5,1,9);
    c.updateInvitation(.016,1200);
    assert.equal(c.invitation.dialogOpen,false);
    assert.equal(c.invitation.nearResident,true);
    button.onclick();
    assert.equal(c.invitation.dialogOpen,true);
    c.invitationWorld.dispose();
  }
}));

test('ふきだしの先は住民の頭を指し、画面外や操作部に重なる場合は手元のボタンに任せる', () => {
  const viewport = { width: 390, height: 640 }, size = { width: 230, height: 64 };
  const obstacles = [
    { left: 8, top: 480, right: 160, bottom: 632 },
    { left: 280, top: 480, right: 388, bottom: 632 },
    { left: 320, top: 240, right: 388, bottom: 470 },
    { left: 78, top: 572, right: 312, bottom: 632 },
    { left: 8, top: 8, right: 150, bottom: 90 },
    { left: 290, top: 8, right: 388, bottom: 90 },
  ];
  const clear = box => obstacles.every(other => box.left + box.width + 6 <= other.left || box.left >= other.right + 6 || box.top + box.height + 6 <= other.top || box.top >= other.bottom + 6);
  const nearControls = invitationBubblePosition({ x: 75, y: 515, visible: true }, size, viewport, obstacles);
  assert.equal(nearControls, null);
  const offscreen = invitationBubblePosition({ x: -20, y: 300, visible: false }, size, viewport, obstacles);
  assert.equal(offscreen, null);
  const aboveResident = invitationBubblePosition({ x: 190, y: 350, visible: true }, size, viewport, obstacles);
  assert.equal(aboveResident.left + aboveResident.tip, 190);
  assert.equal(clear(aboveResident), true);
  assert.ok(aboveResident.top + aboveResident.height < 350);
  const shifted = invitationBubblePosition({x:145,y:350,visible:true}, {width:108,height:48}, viewport,
    [{left:50,right:108,top:280,bottom:355}]);
  assert.ok(shifted.left >= 114);
  assert.equal(shifted.left + shifted.tip, 145);
  assert.equal(invitationBubblePosition(null,size,viewport,[{left:0,top:0,right:390,bottom:640}]),null);
});

test('主画面は住民の投影位置へふきだしを置き、別画面の音声を止めない', () => browser(({ elements }) => {
  const s = setup(), { context, player, voice } = s;
  const [x, z] = INVITATION_WORLD_PLACES[1].resident;
  player.pos.set(x - 1.7, s.area.groundAt(x - 1.7, z + 1.7), z + 1.7);
  context.invitation.beginSession(); context.updateInvitation(.016, 1000);
  const bubble = context.invitation.bubble;
  assert.equal(bubble.style.visibility, '');
  assert.equal(bubble.style.left.endsWith('px'), true);
  assert.match(bubble.textContent, /はなす/);
  assert.match(bubble['aria-label'], /ひよこさん/);
  player.pos.set(x, s.area.groundAt(x, z), z);
  context.updateInvitation(.016, 1250);
  assert.equal(bubble.style.visibility, 'hidden');
  player.pos.set(x - 1.7, s.area.groundAt(x - 1.7, z + 1.7), z + 1.7);
  const joystick = new FakeElement('div');
  joystick.rect = { left: 0, top: 0, right: 1280, bottom: 460, width: 1280, height: 460 };
  elements.set('joyZone', joystick);
  context.updateInvitation(.016, 1500);
  assert.equal(bubble.style.visibility, 'hidden');
  context.camera.lookAt(-30, 1, -30);
  context.updateInvitation(.016, 1501);
  assert.equal(bubble.style.visibility, 'hidden');
  assert.equal(context.$('btnResidentTalk').classList.contains('hidden'), false);
  elements.delete('joyZone');
  const previousStops = s.stopped;
  voice.say('ずかん'); context.ui.panelOpen = true;
  context.updateInvitation(.016, 1502);
  assert.equal(s.stopped, previousStops);
  context.ui.panelOpen = false; context.updateInvitation(.016, 40000);
  const callStops = s.stopped;
  context.ui.panelOpen = true; context.updateInvitation(.016, 40001);
  assert.equal(s.stopped, callStops + 1);
  context.invitationWorld.dispose();
}));
