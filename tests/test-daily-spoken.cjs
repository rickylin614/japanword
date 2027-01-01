const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const {pathToFileURL}=require('node:url');
const {ROOT_DIR,PUBLIC_DIR}=require('../scripts/lib/paths.cjs');
const window={};
const read=file=>fs.readFileSync(path.join(ROOT_DIR,file),'utf8').trim().split(/\r?\n/).slice(1);
const load=file=>vm.runInNewContext(fs.readFileSync(path.join(PUBLIC_DIR,file),'utf8'),{window});
for(const name of ['vocabulary','n1','n2','n3','n4','n5','daily','spelling'])load('assets/data/'+name+'-data.js');
load('assets/js/spelling.js');
load('assets/data/daily-examples.js');
window.JP_WORD_AUDIO={levels:{}};
load('assets/data/daily-audio.js');
const all=Object.values(window.JP_VOCABULARY).flatMap(bank=>Object.values(bank).flat());
const normalize=s=>window.JP_NORMALIZE_SPELLING(s).toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const keys=new Set(),sourceIds=new Set();
const chosen=all.filter(w=>w.collection==='高頻口語');
assert.equal(chosen.length,1000);
assert.equal(new Set(all.map(w=>w.id)).size,12336);
for(const w of all.filter(w=>!w.collection)){
  for(const a of [w,...w.aliases]) for(const k of [a.word,a.reading])if(k)keys.add(normalize(k));
  for(const old of w.oldSpellings||[])keys.add(normalize(old));
  if(w.jmdictId)sourceIds.add(String(w.jmdictId));
}
const manifest=read('data/vocabulary/daily-spoken.tsv').map(row=>row.split('\t'));
const candidates=new Map(read('docs/spoken/chat.csv').map(row=>{
  const cells=row.slice(1,-1).split('","');
  return [cells[9],cells];
}));
assert.equal(manifest.length,1000);
let prevCount=Infinity,prevRank=0;
const packs=new Set();
for(const [i,w] of chosen.entries()){
  const [word,kana,id,count,rank]=manifest[i];
  assert.equal(word,w.word);assert.equal(kana,w.reading);
  assert(!keys.has(normalize(word))&&!keys.has(normalize(kana)),word);
  assert(!sourceIds.has(id),id);
  keys.add(normalize(word));keys.add(normalize(kana));sourceIds.add(id);
  const source=candidates.get(id);
  assert(source,word);
  assert.deepEqual([source[2],source[4],source[6]],[kana,count,rank]);
  assert(+count>=3&&+rank<=20000&&+rank>0);
  assert(+count<prevCount||(+count===prevCount&&+rank>=prevRank));
  prevCount=+count;prevRank=+rank;
  const example=window.JP_VOCABULARY_EXAMPLES.daily[w.id];
  assert(example.sentence.includes(word)&&example.translation&&example.reading===kana);
  const [pack,slot]=window.JP_WORD_AUDIO.levels.daily[w.id];
  assert.equal(pack,125+Math.floor(i/16));assert.equal(slot,(i%16)*2);
  assert.equal(String(window.JP_EXAMPLE_AUDIO.daily[w.id][0]),String([pack,slot+1]));
  packs.add(pack);
}
const homophones = all.filter(w=>w.collection==='同音異義');
const rows = read('data/vocabulary/daily-homophones.tsv').map(row=>row.split('\t'));
assert.equal(rows.length,320);
assert.equal(homophones.length,320);
assert.equal(rows.filter(r=>r[4]==='優先').length,134);
assert.equal(rows.filter(r=>r[4]==='追加').length,186);
assert.equal(rows.filter(r=>+r[7]>20000).length,140);
prevCount=Infinity;prevRank=0;
for(const [i,w] of homophones.entries()){
  const [word,kana,id,topic,,row,count,rank]=rows[i];
  assert.deepEqual([w.word,w.reading,w.jmdictId,w.topic],[word,kana,id,topic]);
  assert(!sourceIds.has(id),word);
  sourceIds.add(id);
  const source=candidates.get(id);
  assert(source,word);
  // JMdict 1649780 permits both. The example uses the conversational おしんこ.
  const originalKana = word==='新香' ? 'しんこう' : kana;
  assert.deepEqual([source[0],source[1],source[2],source[4],source[6]],[row,word,originalKana,count,rank]);
  assert(+count<prevCount||(+count===prevCount&&+rank>=prevRank));
  prevCount=+count;prevRank=+rank;
  const example=window.JP_VOCABULARY_EXAMPLES.daily[w.id];
  assert(example.sentence.includes(word)&&example.translation&&example.reading===kana);
  const [pack,slot]=window.JP_WORD_AUDIO.levels.daily[w.id];
  assert.equal(pack,250+Math.floor(i/16));assert.equal(slot,(i%16)*2);
  assert.equal(String(window.JP_EXAMPLE_AUDIO.daily[w.id][0]),String([pack,slot+1]));
  packs.add(pack);
}
console.log('320 reviewed homophones passed source, order, topic, example and audio checks.');
console.log('1,000 unique new words, readings, dictionary IDs, source ranks, examples and audio slots passed.');
if(process.env.PLAYWRIGHT_PATH)(async()=>{
  const browser=await require(process.env.PLAYWRIGHT_PATH).chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:360,height:780}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(PUBLIC_DIR,'daily.html')).href);
    await page.selectOption('#vocabulary-category','高頻口語');
    assert.match(await page.textContent('#word-count'),/1000.*17/);
    await page.click('.page-last');
    assert.equal(await page.locator('.word-card').count(),40);
    await page.fill('#search','らーめん');
    assert.deepEqual(await page.locator('.word-card h2').allTextContents(),['ラーメン']);
    await page.click('.favorite');
    await page.click('.word-examples summary');
    assert.match(await page.textContent('.example-translation'),/拉麵/);
    const added = all.filter(w=>w.collection==='主題增補');
    assert.equal(added.length,1000);
    for(const w of added) packs.add(window.JP_WORD_AUDIO.levels.daily[w.id][0]);
    const decoded=await page.evaluate(async indexes=>{
      const context=new OfflineAudioContext(1,1,24000);
      let n=0;
      for(const i of indexes){
        await new Promise((resolve,reject)=>{
          const script=document.createElement('script');
          script.onload=resolve;script.onerror=reject;script.src=JP_DAILY_PACKS[i];document.head.append(script);
        });
        await Promise.all(JP_DAILY_CLIPS[i].map(async data=>{
          const audio=await context.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
          if(audio.duration<0.15||!audio.getChannelData(0).some(v=>Math.abs(v)>0.01))throw Error('Bad audio in pack '+i);
          n++;
        }));
      }
      return n;
    },[...packs]);
    assert.equal(decoded,4640);
    await page.goto(pathToFileURL(path.join(PUBLIC_DIR,'favorites.html')).href);
    assert.deepEqual(await page.locator('.word-card h2').allTextContents(),['ラーメン']);
    assert.deepEqual(errors,[]);
    console.log('Chrome decoded 4,640 MP3s and verified filtered paging, search, examples and favorites.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
