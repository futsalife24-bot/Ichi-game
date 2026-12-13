import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { canWalk } from '../src/play-controls.js';
import { Life } from '../src/life.js';
import { islandPresentation } from '../src/island-presentation.js';

// 実際の接続コードを模擬環境で実行し、監査で見つかった切替の反例を守る。
const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const activityInput = 'const invitation = {dialogOpen:false};\nconst landmark = null;\n' + main.slice(main.indexOf('const harborBusy ='),main.indexOf("$('btnAdventure').onclick"));
const hudElement = () => ({ textContent:'', classList: { toggle() {} }, querySelector() { return { textContent: '' }; }, setAttribute() {} });

test('報酬の保存失敗を検知したフレームでは後続の島イベントへ進まない', () => {
  const frame = main.match(/function frame\(now\) \{[\s\S]*?\n\}\r?\nrequestAnimationFrame\(frame\);/)[0];
  let events = 0, scheduled = 0;
  const context = {developerMenuOpen:()=>false,homePaused:false, hudPlace:null, last: 0, time: 0, saveBlocked: false, islandLoading:false,forestLoading:false, document: { hidden: false, body:{dataset:{}} }, mode: 'play', islandPresentation,
    $: hudElement, harborErrands: { modal: false, focused: false },
    playTimer: {tick:()=>true,paused:false},
    input: { pointer: null }, place: 'island', islandNumber: () => 1, islandRules: () => ({ name: 'ひろば' }), learning: { opened: false, close() {}, stopSpeech() {} },
    help: { modal: false, focused: false, update() {} }, adventure: { modal: false, focused: false, update() {} },
    ui: { panelOpen: false }, transitioning: false, player: { update() {} }, env() {}, audio: {},
    animals: { update() {} }, quests: { update() { context.saveBlocked = true; } },
    worldEvents() { events++; }, requestAnimationFrame() { scheduled++; },
    boatCheck() {}, syncInvitationDialog() {}, updateInvitation() {}, pauseInvitation() {},
  };
  vm.runInNewContext(activityInput + '\n' + frame + '\nframe(20);', Object.assign(context,{canWalk}));
  assert.equal(context.hudPlace, 'island');
  assert.equal(context.document.body.dataset.learningStage, islandPresentation(1).stage);
  assert.equal(events, 0); assert.equal(scheduled, 2);
});

test('お手伝いへの切替で釣りを解除し、自由遊びに戻っても魚を勝手に得ない', () => {
  let obtained = 0, disposed = 0, reset = 0;
  const life = Object.create(Life.prototype);
  life.scene = { remove() {} };
  life.fishing = { t: 1.39, line: { geometry: { dispose() { disposed++; } } } };
  life.obtain = () => obtained++;
  const input = { enabled: true, reset() { reset++; } };
  const callback = main.match(/onChange: \(\) => \{([\s\S]*?)\n  \},/)[1];
  vm.runInNewContext(activityInput+'\n'+callback, {
    canWalk, $:hudElement, mode:'play', saveBlocked:false, islandLoading:false, forestLoading:false,
    transitioning:false, homePaused:false, playTimer:{}, ui:{}, adventure:{}, harborErrands:{}, learning:{},
    help:{focused:true,modal:true}, life, input,
  });
  assert.equal(life.fishing, null); assert.equal(disposed, 1); assert.equal(reset, 1);
  assert.equal(input.enabled, false);
  life.updateFishing(0.02);
  assert.equal(obtained, 0);
});

test('贈り物の保存失敗後は動物・船・島の処理へ進まない', () => {
  const frame=main.match(/function frame\(now\) \{[\s\S]*?\n\}\r?\nrequestAnimationFrame\(frame\);/)[0];
  let later=0,scheduled=0;
  const context={developerMenuOpen:()=>false,homePaused:false,hudPlace:null,last:0,time:0,saveBlocked:false,islandLoading:false,forestLoading:false,document:{hidden:false,body:{dataset:{}}},mode:'play',place:'island',islandPresentation,
    $:hudElement,harborErrands:{modal:false,focused:false},playTimer:{tick:()=>true,paused:false},input:{pointer:null},
    islandNumber: () => 1, islandRules: () => ({ name: 'ひろば' }), learning: { opened: false, close() {}, stopSpeech() {} }, help:{modal:false,focused:false},
    adventure:{modal:false,focused:true,update(){context.saveBlocked=true;}},ui:{panelOpen:false},transitioning:false,
    player:{update(){}},env(){},audio:{},boatCheck(){later++;},animals:{update(){later++;}},worldEvents(){later++;},
    quests:{state:'idle'},syncInvitationDialog() {},updateInvitation() {},pauseInvitation() {},requestAnimationFrame(){scheduled++;}};
  vm.runInNewContext(activityInput+'\n'+frame+'\nframe(20);', Object.assign(context,{canWalk}));assert.equal(later,0);assert.equal(scheduled,2);
  assert.equal(context.hudPlace, 'island');
  assert.equal(context.document.body.dataset.learningStage, islandPresentation(1).stage);
});

test('船の暗転中に休憩や案内が開いた場合は、到着で入力を有効にしない', () => {
  const code=main.match(/function transition\(fn\) \{[\s\S]*?\n\}/)[0];
  for(const reason of ['modal','harbor','paused','save']){
    const timers=[],context={transitioning:false,mode:'play',saveBlocked:false,islandLoading:false,forestLoading:false,homePaused:false,input:{enabled:true,reset(){}},
      $:hudElement,harborErrands:{modal:false,focused:false},learning:{opened:false,close(){}},ui:{panelOpen:false},fadeEl:{classList:{add(){},remove(){}}},playTimer:{paused:false},help:{modal:false},adventure:{modal:false},setTimeout:f=>timers.push(f)};
    context.arrive=()=>{if(reason==='modal')context.adventure.modal=true;if(reason==='harbor')context.harborErrands.modal=true;if(reason==='paused')context.playTimer.paused=true;if(reason==='save')context.saveBlocked=true;};
    vm.runInNewContext(activityInput+'\n'+code+'\ntransition(arrive);', Object.assign(context,{canWalk}));while(timers.length)timers.shift()();
    assert.equal(context.transitioning,false);assert.equal(context.input.enabled,false);
  }
});

test('学習の選択画面は入力を止め、実物で遊ぶ間は歩ける', () => {
  const context={mode:'play',saveBlocked:false,islandLoading:false,forestLoading:false,homePaused:false,transitioning:false,
    $:hudElement,input:{enabled:true},learning:{opened:true,modal:true,close(){}},ui:{panelOpen:false},
    harborErrands:{focused:false,modal:false},adventure:{focused:false,modal:false},help:{modal:false},playTimer:{paused:false}};
  vm.runInNewContext(activityInput+'\nrefreshActivityInput();', Object.assign(context,{canWalk}));
  assert.equal(context.input.enabled,false);
  context.learning.modal=false;
  vm.runInNewContext('refreshActivityInput();',context);
  assert.equal(context.input.enabled,true);
  context.islandLoading=true;
  vm.runInNewContext('refreshActivityInput();',context);
  assert.equal(context.input.enabled,false);
  context.islandLoading=false;
  vm.runInNewContext('refreshActivityInput();',context);
  assert.equal(context.input.enabled,true);
  context.forestLoading=true;
  vm.runInNewContext('refreshActivityInput();',context);
  assert.equal(context.input.enabled,false);
});
