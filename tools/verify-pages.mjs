// 公開後の読み取り照合。Gitの原本は送らず、配信された各ファイルをローカルで比較する。
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const sha = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('照合する公開版のコミットを40桁で指定してください');
const site = 'https://futsalife24-bot.github.io/Ichi-game/';
const hash = data => createHash('sha256').update(data).digest('hex');
const files = execFileSync('git', ['ls-tree','-r','--name-only',sha], {encoding:'utf8'})
  .trim().split('\n').filter(path =>
    /^(index\.html|style\.css|manifest\.webmanifest|sw\.js)$/.test(path) ||
    /^(src|vendor|icons)\//.test(path) ||
    /^voice\/(index\.json|gemini\/[^/]+\.mp3)$/.test(path) ||
    /^assets\/(forest\/woodland-kit\.json|harbor\/harbor-kit\.json|islands\/(learning-kit(?:-attachments)?|concept-.|concept-nature)\.json)$/.test(path));
if (!files.includes('index.html') || !files.includes('voice/index.json')) throw Error('配信対象が見つかりません');
const expected = new Map();
// 改行変換を受けた作業ファイルは使わない。音声もまとめて読み取る。
for (let i=0; i<files.length; i+=64) {
  const group = files.slice(i,i+64);
  const input = group.map(file=>sha+':'+file+'\n').join('');
  const batch = execFileSync('git', ['cat-file','--batch'], {input,maxBuffer:192*1024*1024});
  let start=0;
  for (const file of group) {
    const end=batch.indexOf(10,start);
    const header=batch.toString('ascii',start,end).match(/^\w+ blob (\d+)$/);
    if (!header) throw Error('原本を読み取れません '+file);
    const next=end+1+Number(header[1]);
    expected.set(file,hash(batch.subarray(end+1,next)));
    start=next+1;
  }
}
if (process.argv.includes('--local')) {
  console.log(JSON.stringify({sha,files:expected.size,voice:files.filter(p=>p.endsWith('.mp3')).length}));
} else {
  const queue=files.values(), records=[];
  await Promise.all(Array.from({length:6},async()=>{
    for (const path of queue) {
      const record={path,expected:expected.get(path),match:false};
      try {
        const response=await fetch(site+path+'?release='+sha,{redirect:'error',signal:AbortSignal.timeout(60000)});
        record.status=response.status;
        record.actual=hash(Buffer.from(await response.arrayBuffer()));
        record.match=response.ok && record.actual===record.expected;
      } catch (error) { record.error=error.cause?.code??error.message; }
      records.push(record);
    }
  }));
  records.sort((a,b)=>a.path.localeCompare(b.path));
  const allMatch=records.length===expected.size && records.every(r=>r.match);
  console.log(JSON.stringify({checkedAt:new Date().toISOString(),site,releaseSha:sha,allMatch,count:records.length,records},null,2));
  if(!allMatch)process.exitCode=1;
}
