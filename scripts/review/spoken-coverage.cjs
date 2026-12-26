// Run from checkout with CEJC's extracted TSV, Jiten Drama CSV and extracted JMdict JSON in artifacts/gaps.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {PUBLIC_DIR,ROOT_DIR}=require('../lib/paths.cjs');
const dir=path.join(ROOT_DIR,'artifacts/gaps'), out=path.join(dir,'report');
fs.mkdirSync(out,{recursive:true});
const window={};
for(const f of ['vocabulary','n5','n4','n3','n2','n1','daily','conversation','spelling'].map(x=>'data/'+x+'-data.js').concat('js/spelling.js'))
  vm.runInNewContext(fs.readFileSync(path.join(PUBLIC_DIR,'assets',f),'utf8'),{window});
const norm=x=>window.JP_NORMALIZE_SPELLING(x).toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const pair=(w,k)=>norm(w)+'|'+norm(k);
// Reproduce the pre-expansion baseline even after the selected words are published.
const cards=Object.values(window.JP_VOCABULARY).flatMap(b=>Object.values(b).flat()).filter(w=>w.topic!=='高頻口語');
assert.equal(new Set(cards.map(w=>w.id)).size,10016);
const forms=new Set(), readings=new Set(), written=new Set(),coveredIds=new Set();
for(const w of cards){
  for(const a of [w,...w.aliases,...(w.oldSpellings||[]).map(word=>({word,reading:w.reading}))]){
    if(!a.word)continue;
    forms.add(pair(a.word,a.reading||w.reading));
    readings.add(norm(a.reading||w.reading)); written.add(norm(a.word));
  }
}
const extras=new Set(Object.values(window.JP_CONVERSATION).flat().map(w=>norm(w.word)));
const exact=new Map(),kanaOnly=new Map(),pos=new Map();
function add(m,k,v){if(!m.has(k))m.set(k,[]);m.get(k).push(v)}
const jm=JSON.parse(fs.readFileSync(path.join(dir,'jmdict-eng-3.6.2.json'),'utf8')).words;
for(const e of jm){
  pos.set(e.id,[...new Set(e.sense.flatMap(s=>s.partOfSpeech))].join(' '));
  for(const k of e.kana){
    const kanji=e.kanji.filter(x=>k.appliesToKanji.includes('*')||k.appliesToKanji.includes(x.text));
    if(kanji.length) add(kanaOnly,norm(k.text),e.id);
    for(const a of kanji.length?kanji:[k])add(exact,pair(a.text,k.text),e.id);
  }
}
function ids(w,k){
  // The kana-only architecture entry (rigid frame) is not the food sense.
  if(norm(w)==='らーめん'&&norm(k)==='らーめん')return ['1137720'];
  const hits=exact.get(pair(w,k)) || (norm(w)===norm(k) && kanaOnly.get(norm(k))) || [];
  return [...new Set(hits)];
}
for(const w of cards){
  if(w.jmdictId)coveredIds.add(String(w.jmdictId));
  for(const a of [w,...w.aliases]){
    if(!a.word)continue;
    const found=ids(a.word,a.reading||w.reading);
    if(found.length===1)coveredIds.add(found[0]);
  }
}
const variants=new Set();
for(const k of forms){
  const r=k.split('|')[1];
  if(/^[おご]/.test(r))variants.add(r.slice(1));
  if(/する$/.test(r))variants.add(r.slice(0,-2));
  if(/曜日$/.test(r))variants.add(r.slice(0,-1));
}
const types={名詞:/^n|^adv|^suf|^ctr|^vs/,動詞:/^v|^aux-v/,形容詞:/^adj/,形状詞:/^adj|^n|^adv/,副詞:/^adv|^adj|^exp/,感動詞:/^int|^exp|^adv/,代名詞:/^pn|^n/,連体詞:/^adj/,接続詞:/^conj|^exp/};
const rows=new Map();
function row(w,k){
  const match=ids(w,k), id=match.length===1?match[0]:null;
  const key=id?'id'+id:pair(w,k);
  if(!rows.has(key))rows.set(key,{w,k,match,id,c:0,z:0,d:0,dp:'',sub:[],p:new Set(),notes:new Set(),covered:false});
  const x=rows.get(key);
  if(forms.has(pair(w,k))||coveredIds.has(id))x.covered=true;
  if(readings.has(norm(k)))x.notes.add('同讀音');
  if(written.has(norm(w)))x.notes.add('同寫法');
  if(variants.has(norm(k))||(/^[おご]/.test(norm(k))&&readings.has(norm(k).slice(1))))x.notes.add('可能已有相關卡');
  if(extras.has(norm(w)))x.notes.add('會話專區');
  return x;
}
const tsv=fs.readdirSync(dir,{recursive:true}).find(x=>x.endsWith('suw_token.tsv'));
const data=fs.readFileSync(path.join(dir,tsv),'utf8').trim().split(/\r?\n/).slice(1);
let skipped=0;
for(const line of data){
  const [,k,w,p,,,count,, ,chat]=line.split('\t',10);
  if(!/^(名詞-普通名詞|動詞|形容詞|形状詞-一般|形状詞-タリ|副詞|代名詞|連体詞|感動詞|接続詞)/.test(p)){skipped++;continue}
  const x=row(w,norm(k));
  x.c+=Number(count);x.z+=Number(chat)||0;x.p.add(p.split('-')[0]);
  x.sub.push(w+'('+norm(k)+')');
}
const drama=fs.readFileSync(path.join(dir,'drama.csv'),'utf8').trim().split(/\r?\n/).slice(1);
for(const line of drama){
  const [w,k,d]=line.split(',');
  assert(+d>0);
  const x=row(w,k);
  if(!x.d||x.d>+d){x.d=+d;x.dp=w;x.dk=k}
}
const groups={both:[],cejc:[],drama:[],review:[],covered:[]};
for(const x of rows.values()){
  const codes=x.id?pos.get(x.id):'';
  const badPOS=x.id&&x.c&&![...x.p].some(p=>codes.split(' ').some(c=>types[p]?.test(c)));
  if(badPOS)x.notes.add('詞性疑義');
  const group=x.covered?'covered':(!x.id||badPOS)?'review':x.d&&x.c?'both':x.c?'cejc':'drama';
  if(x.c&&x.d&&norm(x.dk)!==norm(x.k))x.notes.add('日劇異讀');
  if(/^[月火水木金土日]曜$/.test(x.w)&&written.has(norm(x.w+'日')))x.notes.add('已收曜日全稱');
  if(['知れる','御座る','勿体','出でる','放題','小学','婆','爺'].includes(x.w))x.notes.add('先查接續或切詞');
  x.codes=codes;
  x.group=group;
  if(!x.id)x.notes.add(x.match.length?'多個辭典項':'未精確對上');
  if(x.c&&!x.z)x.notes.add('其他會話');
  if(!x.c&&!/(^| )(v\w*|n|adj-\w+|adv|int|exp|conj|pn)( |$)/.test(codes))x.notes.add('查詞性');
  groups[group].push(x);
}
const head=['序號','詞形','讀音','CEJC詞性','雜談次數','全部會話次數','日劇排名','日劇詞形','日劇讀音','JMdict ID','JMdict詞性','提示','CEJC原詞形'];
function csvCell(v){const s=String(v);return '"'+(/^[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}
const sort=(a,b)=>b.z-a.z||(a.d||Infinity)-(b.d||Infinity)||b.c-a.c;
function saveCSV(file,rows){
  fs.writeFileSync(path.join(out,file),'\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n');
}
const summary={cards:cards.length,cejcRows:data.length,skipped,dramaRows:drama.length,jmdict:jm.length};
const survey=groups.both.filter(x=>x.z>0).sort(sort);
const shortlist=survey.filter(x=>x.z>=10&&x.d<=10000&&!x.notes.size&&!x.p.has('感動詞'));
summary.shortlist=shortlist.length;
summary.selectedCEJCRows=summary.cejcRows-skipped;
const previous=fs.readFileSync(path.join(ROOT_DIR,'docs/CHAT-GAPS.md'),'utf8').split(/\r?\n/).map(l=>l.split('|').slice(1,3).map(s=>s.trim())).filter(([,k])=>/^[ぁ-ゖー]+$/.test(k));
const compare=previous.map(([w,k])=>{
  const root=({'寄り道する':'寄り道','ご祝儀':'祝儀','お墓参り':'墓参り'})[w]||w;
  const reading=root===w?k:w.endsWith('する')?k.slice(0,-2):k.slice(1);
  const found=ids(root,reading);
  const x=rows.get(found.length===1?'id'+found[0]:pair(root,reading));
  return [w,k,x?.w||'',x?.c?x.z:'',x?.c||'',x?.d||'',x?.group||'未匹配'];
});
saveCSV('previous36.csv',[['原詞','讀音','比對詞','雜談次數','全部會話次數','日劇排名','分組'],...compare]);
saveCSV('priority.csv',[head,...shortlist.map((x,i)=>[i+1,x.w,x.k,[...x.p].join('/'),x.z,x.c,x.d,x.dp,x.dk,x.id,x.codes,'',x.sub.join(' / ')])]);
for(const [g,list] of Object.entries(groups)){
  list.sort(sort);
  summary[g]={total:list.length,chat:list.filter(x=>x.z).length,ten:list.filter(x=>x.z>=10).length};
  const csv=[head.join(',')];
  for(const [i,x] of list.entries()){
    const r=[i+1,x.w,x.k,[...x.p].join('/'),x.c?x.z:'',x.c||'',x.d||'',x.dp,x.dk||'',x.match.join(' / '),x.codes,[...x.notes].join('/'),x.sub.join(' / ')];
    csv.push(r.map(csvCell).join(','));
  }
  if(g==='both')fs.writeFileSync(path.join(out,'chat.csv'),'\ufeff'+csv.slice(0,survey.length+1).join('\r\n')+'\r\n');
  fs.writeFileSync(path.join(out,g+'.csv'),'\ufeff'+csv.join('\r\n')+'\r\n');
}
assert.equal(Object.values(groups).flat().length,rows.size);
assert.equal(compare.length,36);
assert.equal(groups.both.reduce((n,x)=>n+x.sub.length,0)+groups.cejc.concat(groups.review,groups.covered).reduce((n,x)=>n+x.sub.length,0),data.length-skipped);
for (const item of survey) assert(item.id&&item.c>=item.z&&item.d>0&&!item.covered);
for(const item of shortlist)assert(!forms.has(pair(item.w,item.k)));
for(const [w,k,z,d] of [['野球','やきゅう',159,3941],['酔っ払う','よっぱらう',51,3588],['豆腐','とうふ',133,5617]])assert(survey.some(x=>x.w===w&&x.k===k&&x.z===z&&x.d===d));
const reportRows=groups.both.concat(groups.cejc).sort(sort).map(x=>[x.w,x.k,[...x.p].join('/'),x.z,x.c,x.d,x.id,[...x.notes].join('/'),x.dp,shortlist.includes(x)]);
const template=fs.readFileSync(path.join(__dirname,'spoken-report.html'),'utf8');
fs.writeFileSync(path.join(out,'index.html'),template.replace('/*ROWS*/',()=>JSON.stringify([reportRows,compare]).replaceAll('<','\\u003c')));
console.log(summary);
fs.writeFileSync(path.join(out,'counts.json'),JSON.stringify(summary,null,2));
