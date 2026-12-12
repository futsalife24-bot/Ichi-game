import {DOMAINS,newObservations} from './observations.js';
import {FIELDS, activityCost} from './learning-growth.js';
import {ACTIVITY_PATH} from './activity-path.js';
import {ISLAND_ACTIVITIES} from './island-activities.js';

const numberIdeas = [
  ['１つ見つける','第一島で果物を１つ。「同じもの、おうちにもあるかな？」'],
  ['３つまで集める','第二島で木を揺らして、落ちたりんごを一つずつかごへ。'],
  ['５つまで数える','学校で絵を指さしながら数えて、同じ数を探そう。'],
  ['多い・少ないを比べる','第三島で４個と２個を見比べよう。「少ないのはどっち？」'],
  ['10まで数える','第一島で果物を集めたら、指でも同じ数を作ってみよう。'],
  ['合わせる・渡す','第五島の３個と２個。第六島では２個渡すとどうなるかな？'],
  ['友達と分ける','第五島でおやつを２人に。「同じ数にするにはどうする？」'],
  ['足りない分を補う','第八島でパンを１人に１つ。「まだ持っていないのはだれ？」'],
];

export function numberIdeaIndex(save) {
  const progress = save.islandActivities;
  const done = new Set(progress?.completed);
  if (done.has('I05-Q02') || done.has('I07-Q01')) return 7;
  if (done.has('I05-Q01') || done.has('I06-Q01')) return 6;
  if (done.has('I03-Q01')) return progress?.practice?.school?.level === 3 || save.adaptivePlay?.domains.count.level === 3 ? 5 : 4;
  const starter = save.playSettings?.domains.count.level ?? save.adaptivePlay?.domains.count.level ?? 0;
  const school = progress?.practice?.school;
  return Math.min(3, Math.max(starter, school ? school.level + 1 : 0, done.has('I02-H02') ? 2 : 0));
}

function overview(save, root, add) {
  root.replaceChildren();
  const progress = save.islandActivities;
  const idea = numberIdeaIndex(save);
  const banner = add(root,'section',''); banner.className='number-idea';
  add(banner,'strong',`次に一緒に遊ぶなら　${numberIdeas[idea][0]}`);
  add(banner,'p',numberIdeas[idea][1]);
  const route = add(banner,'details','');
  add(route,'summary','数で遊ぶ８つのヒント');
  const list = add(route,'ol','');
  for (const [name, example] of numberIdeas) {
    const row = add(list,'li',''); add(row,'strong',name); add(row,'p',example);
  }
  add(root,'h3','島の遊びとお手伝い');
  add(root,'p','分野ごとに、遊んだ回数と次の遊びを紹介します。順番も、どの島から遊ぶかも自由です。');
  const cards = add(root,'div',''); cards.className='learning-fields';
  for (const [domain, name] of Object.entries(FIELDS)) {
    const log = progress?.growth?.[domain];
    const card = add(cards,'section','');
    const [next] = ISLAND_ACTIVITIES.filter(a => a.island !== 1 && ACTIVITY_PATH[a.id].domain === domain)
      .sort((a,b) => activityCost(progress,a.id) - activityCost(progress,b.id));
    add(card,'strong',name);
    add(card,'span',log ? `完了 ${log.finished}回　手助けを選んだ回 ${log.together}回` : 'これから遊べます');
    if (log?.unknown) add(card,'span',`旧記録で手助けの有無が不明な回 ${log.unknown}回`);
    add(card,'p',`${next.icon} 第${next.island}島　${next.title}`);
  }
  const detail = add(root,'details',''); detail.className='records-guide';
  add(detail,'summary','学校・復習の記録と、次の遊びの選び方');
  const school = progress?.practice?.school;
  add(detail,'p',`かずの がっこう　完了 ${school?.finished ?? 0}回。次は${[3,5,8,10][school?.level ?? 0]}個まで。順番遊びは別の範囲です。`);
  const reviews = Object.entries(progress?.practice ?? {}).filter(([key])=>key!=='school');
  add(detail,'p',`島の短い復習　完了 ${reviews.reduce((n,[,part])=>n+part.finished,0)}回。学校と復習は上の７分野と別に数えます。`);
  add(detail,'p','手助けは「みほん」「いっしょ」を自分で選んだ回です。最初から出る案内は含みません。やり直しが続けば見本を増やし、違う遊びにも慣れたら少し先の遊びを紹介します。予想が外れてもかまいません。発達の判定には使いません。');
}
const activity = {color:'色さがし',shape:'形さがし',count:'数を集める',animal:'鳴き声さがし',moji:'ひらがなさがし'};
export function setupRecordsUI(save, profileLabel) {
  const $=id=>document.getElementById(id);
  $('btnRecords').classList.remove('hidden');
  const add=(parent,tag,text)=>{
    const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  };
  $('btnRecords').onclick=()=>{
    $('recordsHeading').textContent=`${profileLabel} の活動記録`;
    const list=$('recordsList');list.replaceChildren();
    overview(save,$('learningOverview'),add);
    const observations=save.observations??newObservations();
    for(const [domain,label] of Object.entries(DOMAINS)) {
      const d=observations.domains[domain],card=add(list,'section','');
      card.className='record-card';add(card,'h3',label);
      if (!d.started) {add(card,'p','まだ記録がありません');continue;}
      const table=add(card,'table','');table.className='record-table';
      add(table,'caption','これまでの合計');
      const body=add(table,'tbody','');
      for (const [name,value] of [
        ['始めた活動',d.started],['完了した活動',d.completed],
        ['ヒントなしで完了',d.withoutHint],['ヒントありで完了',d.withHint],
        ['途中で終了',d.interrupted],['対象に触れた回数',d.selections],
        ['ヒントが出た回数',d.hints],['お願いの聞き直し',d.repeats],
      ]) {
        const row=add(body,'tr','');add(row,'th',name).scope='row';add(row,'td',`${value}回`);
      }
      if (d.last) {
        const history=add(card,'table','');history.className='record-table record-history';
        add(history,'caption','最近の活動');
        const head=add(add(history,'thead',''),'tr','');
        for (const name of ['項目','前回','最新']) add(head,'th',name).scope='col';
        const rows=add(history,'tbody','');
        const result=e=>e.outcome==='interrupted'?'途中で終了':e.hints?'ヒントありで完了':'ヒントなしで完了';
        for (const [label,value] of [
          ['遊び',e=>activity[e.kind]],['出題設定',e=>String(e.level+1)],
          ['結果',result],['対象への接触',e=>`${e.selections}回`],
        ]) {
          const row=add(rows,'tr','');add(row,'th',label).scope='row';
          for (const e of [d.previous,d.last]) add(row,'td',e?value(e):'—');
        }
      }
    }
    $('recordsPanel').classList.remove('hidden');
  };
  $('recordsClose').onclick=()=>$('recordsPanel').classList.add('hidden');
}
