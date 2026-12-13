import test from 'node:test';
import assert from 'node:assert/strict';
import {canWalk, bubbleLayoutChanged} from '../src/play-controls.js';

test('中断や選択のあいだだけ歩行を止め、実物活動と配達では歩ける',()=>{
  const play={mode:'play',playTimer:{},ui:{},help:{},adventure:{},harborErrands:{focused:true},learning:{opened:true}};
  for(const key of ['saveBlocked','islandLoading','forestLoading','transitioning','homePaused']){
    assert.equal(canWalk({...play,[key]:true}),false,key);
  }
  for(const key of ['help','adventure','harborErrands','learning']){
    assert.equal(canWalk({...play,[key]:{modal:true}}),false,key);
  }
  for(const blocked of [{mode:'title'},{playTimer:{paused:true}},{ui:{panelOpen:true}},
    {invitation:{dialogOpen:true}},{landmark:{active:true}}]){
    assert.equal(canWalk({...play,...blocked}),false);
  }
  assert.equal(canWalk(play),true);
});

test('吹き出しの静止中だけ再計算を減らし、移動や画面変更にはすぐ追従する',()=>{
  const prev={x:10,y:30,width:568,height:320,mode:'near',visible:true,now:100};
  assert.equal(bubbleLayoutChanged(null,prev),true);
  assert.equal(bubbleLayoutChanged(prev,{...prev,x:10.3,now:349}),false);
  for(const change of [{x:11},{y:29},{width:667},{height:375},{mode:'far'},{visible:false},{now:350}]){
    assert.equal(bubbleLayoutChanged(prev,{...prev,...change}),true);
  }
});
