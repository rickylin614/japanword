const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const {resolveFile} = require('../lib/paths.cjs');
const {settings,hash} = require('./vocabulary-speech-plan.cjs');
const cache=process.env.VOICEVOX_DAILY_CACHE||path.join(require('node:os').tmpdir(),'japanword-daily-voice');
const base=process.env.VOICEVOX_URL || 'http://127.0.0.1:50022';
const window={JP_VOCABULARY:{},JP_VOCABULARY_EXAMPLES:{}};
const load=file=>vm.runInNewContext(fs.readFileSync(resolveFile(file),'utf8'),{window});
load('daily-data.js');
const bank=window.JP_VOCABULARY.daily.daily;
const spokenOnly=process.argv.includes('--spoken');
const isSpoken=w=>w.collection==='高頻口語';
// Repack the entire suffix, including the half-full pack at entry 3000.
const words=spokenOnly?bank.slice(bank.findIndex(isSpoken)):bank;
const explicitReading=w=>Boolean(w.collection);
function existingPacks(){
  window.JP_WORD_AUDIO={levels:{}};
  load('daily-audio.js');
  const packs=[],index={},examples={};
  const start=bank.length-words.length;
  assert.equal(start%16,0);
  for(let i=0;i<start;i++){
    const {id}=bank[i];
    const key=Math.floor(i/16),slot=(i%16)*2;
    index[id]=[key,slot];
    examples[id]=[[key,slot+1]];
    assert.equal(String(window.JP_WORD_AUDIO.levels.daily[id]),String(index[id]));
    assert.equal(String(window.JP_EXAMPLE_AUDIO.daily[id]),String(examples[id]));
    if(!slot)packs.push(window.JP_DAILY_PACKS[key]);
  }
  return {packs,index,examples};
}
const jobs=[];
function add(entry,kind,word,reading){
  const id=hash(JSON.stringify({settings,kind,word,reading})).slice(0,24);
  jobs.push({id,kind,word,reading,key:entry.id});
}
// Hiragana は/へ can be parsed as particles. Use explicit katakana for ambiguous readings.
const katakana=s=>s.replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96));
const explicit=new Set('インドア派 ロングヘア ハムスター ハーブティー 店頭受け取り ヘアスタイル ハードモード コミュ障 ハードディスク ヘアオイル 電動歯ブラシ エンディング 箱推し バーベキュー ハイライト ブラウザー ヘアカラー ヘアピン ショートヘア ハーブ ハザードランプ ハンディクリーナー ヘアスプレー セキュリティー パフェ ハーネス お団子ヘア 特定班 花柄 アウトドア派 スウェット ヘアアイロン 早番 ヘアゴム ハーフパンツ'.split(' '));
const inContext=new Set('薄味 うな重 インドア派 店頭受け取り コミュ障 電動歯ブラシ 箱推し お団子ヘア ググる コミュ力 アウトドア派 早番 ライブ配信'.split(' '));
const useHiragana=new Set('捕手 理容 西京味噌 兵児帯 作業着 最強 魔女 寿司屋 接客 絶妙 流出 気力'.split(' '));
// Supply readings only in the affected sentence. A katakana headword can
// cause VOICEVOX to parse the next kanji as part of the same compound.
const contextReadings=new Map([
  ['幸',['港町','みなとまち']],
  ['麹',['米コウジ','こめコウジ']],
  ['敵う',['人はいない','ひとはいない']],
  ['酉',['年生まれ','どし生まれ']],
  ['挽く',['音で','おとで']],
  ['囲う',['柵で','さくで']],
  ['週間',['二シュウカン','にしゅうかん']],
  ['周忌',['一シュウキ','いっしゅうき']],
  ['周',['三シュウ','さんしゅう']],
  ['合',['二ゴウ','にごう']],
  ['坪',['土地は三十ツボ','土地は、さんじゅっつぼ']],
  ['貫',['二カン','にかん']],
  ['終業',['あと十分だ','あとじゅっぷんだ']],
  ['秘訣',['何ですか','なんですか']],
  ['巨峰',['一房','ひとふさ']],
  ['古米',['炊いた','たいた']],
  ['砥石',['研いだ','といだ']],
  ['干支',['何ですか','なんですか']],
  ['授与所',['お守り','おまもり']],
  ['色留袖',['柄を','がらを']],
  ['ノンワイヤーブラ',['締め付け','しめつけ']],
  ['翌日',['帰ったヨクジツ','帰った翌日']],
  ['まんじゅう',['温泉街であんこ','温泉街で、あんこ']],
  ['迫力',['生で見る','ナマで見る']],
  ['おかしな',['音が','オトが']],
  ['沙汰',['何の','なんの']],
  ['ほれる',['人が','ひとが']],
  ['野望',['店を','みせを']],
  ['見栄え',['盛り付け','もりつけ']],
  ['シェフ',['何ですか','なんですか']],
  ['絶妙',['掛け合いは','掛け合いワ']],
  ['戸惑う',['人も','ひとも']],
  ['こき使う',['のは','ノワ']],
]);
const spokenReading=w=>useHiragana.has(w.word)?w.reading:katakana(w.reading);
for(const w of words) add(w,'word',w.word,explicitReading(w)?spokenReading(w):explicit.has(w.word)?katakana(w.reading):w.reading);
if(!process.argv.includes('--words')){
  load('daily-examples.js');
  for(const w of words){
    const ex=window.JP_VOCABULARY_EXAMPLES.daily[w.id];
    let text=ex.sentence.replace('いつも薄味','いつも、薄味').replace('のでうな重','ので、うな重').replace(ex.surface,explicitReading(w)?spokenReading(w):inContext.has(w.word)?katakana(w.reading):/[一-龥A-Za-z]/.test(ex.surface)?w.reading:ex.surface)
      .replace(/(?<![三二])十分(?=ほど|前|です|で着く)/g,'じゅっぷん').replace('三十分','さんじゅっぷん').replace('二十分','にじゅっぷん')
      .replace('大吉','だいきち').replace('一万人','いちまんにん');
    const context=explicitReading(w)&&contextReadings.get(w.word);
    if(context) text=text.replace(...context);
    add(w,'sentence',text,text);
  }
}
const {generate,request,encoder,records}=require('./voicevox-batch.cjs')({base,cache,output:cache.replaceAll('\\','/')});
async function run(){
  assert.equal(await(await request('/version')).json(),settings.engineVersion);
  const speakers=await(await request('/speakers')).json();
  assert(speakers.some(s=>s.name===settings.speakerName && s.styles.some(t=>t.id===settings.speaker)));
  let cursor=0,done=0;
  await Promise.all(Array.from({length:4},async()=>{
    while(cursor<jobs.length){
      const job=jobs[cursor++];
      try {await generate(job);} catch(err){console.error(job);throw err;}
      if(++done%100===0)console.log(done+'/'+jobs.length);
    }
  }));
  assert.equal(records.size,jobs.length);
  const {matches}=require('./daily-readings.cjs');
  const issues=jobs.flatMap((job,i)=>{
    const w=words[i%words.length],rec=records.get(job.id);
    return matches(rec,w.reading)?[]:[[w.word,rec.kana]];
  });
  if(issues.length)throw Error(JSON.stringify(issues));
  if(jobs.length>words.length) require('./pack-daily.cjs')(jobs,records,spokenOnly?existingPacks():undefined);
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>encoder.stdin.end());
