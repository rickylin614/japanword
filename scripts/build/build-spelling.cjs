const fs=require('node:fs'),assert=require('node:assert/strict');
const {resolveFile}=require('../lib/paths.cjs');
const {forms}=require('./build-verbs.cjs');
const {settings,hash}=require('../audio/vocabulary-speech-plan.cjs');
const levels=['n5','n4','n3','n2','n1'];
const read=file=>fs.readFileSync(resolveFile(file),'utf8');
const source=Object.fromEntries(levels.map(l=>[l,JSON.parse(read('sources/'+l+'-verified.json'))]));
function plan(){
  const cards=[],jobs=new Map(),groups=new Map();
  function audio(kind,word,reading){
    const id=hash(JSON.stringify({settings,kind,word,reading})).slice(0,24);
    jobs.set(id,{id,kind,word,reading});return id;
  }
  for(const line of read('data/vocabulary/spelling-cards.txt').split(/\r?\n/)){
    if(!line||line.startsWith('#'))continue;
    const [key,word,meaning,explanation,...sentences]=line.split('|');
    const l='n'+key[0],[head,kana]=key.slice(1).split('@');
    const candidates=source[l].filter(w=>w.word===head&&(!kana||w.reading===kana));
    assert.equal(candidates.length,1,key);
    const base=candidates[0],reading=base.reading;
    const first=!groups.has(key);
    if(first)groups.set(key,[]);
    groups.get(key).push(word);
    const id=first?base.id:base.id+'-u'+Array.from(word,ch=>ch.codePointAt(0).toString(16)).join('-');
    const category=['玉','丸','共同','作り','目','舟'].includes(head)?'nouns':base.category;
    const verb=category==='verbs',type=base.posCodes.find(p=>/^v[15]/.test(p));
    assert.equal(sentences.length,verb?4:2,key+' '+word);
    function conjugate(s){
      if(!verb)return [s,s];
      const [,te,nai,ta]=forms(s,type);
      return [s,te,nai,ta];
    }
    const written=conjugate(word),readings=conjugate(reading);
    const examples=sentences.map((pair,i)=>{
      const [template,translation]=pair.split('=');
      assert.ok(translation&&template.split('★').length===2,pair);
      const surface=written[i],sentence=template.replace('★',surface);
      const spoken=template.replace('★',readings[i].replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96)))
        .replace('ブ事','ぶじ').replace('ブ格好','ぶかっこう').replace('ブ愛想','ぶあいそう').replace('ブ器用','ぶきよう')
        .replace('マルイ紙','マルイかみ').replace('マンマルイ光','マンマルイひかり').replace('マンマルイ玉','マンマルイたま')
        .replace(/([ァ-ヶ])人(?!生)/g,'$1ひと').replace('アウ日','アウひ').replace('アケテ中','アケテなか').replace('シズマッテ船','シズマッテふね')
        .replace('五歳下','ごさいした').replace('三歳上','さんさいうえ').replace('仮名を','かなを').replace('勝ったのに','かったのに').replace('暇が','ひまが')
        .replace('怒りが','いかりが').replace('一週間ノバス','一週間、ノバス').replace('二日ノバシテ','ふつか、ノバシテ');
      const kind=verb?['dictionary','te','negative','common'][i]:'common';
      const label=verb?['原形','て形','否定形（ない）','常用用法'][i]:['例句','用法案例'][i];
      return {kind,label,surface,sentence,translation,reading:readings[i],...(verb?{form:surface}:{}),audio:audio('sentence',spoken,spoken)};
    });
    cards.push({level:l,base:base.id,id,word,reading,category,meaning,explanation,examples,audio:audio('word',word,reading.replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))),key});
  }
  for(const card of cards)card.peers=groups.get(card.key).filter(w=>w!==card.word);
  assert.equal(new Set(cards.map(c=>c.id)).size,cards.length);
  return {cards,jobs:[...jobs.values()],groups};
}
function build(){
  const {cards,jobs,groups}=plan();
  const audit=JSON.parse(read('data/speech/spelling-audio.json'));
  const urls={};
  for(const job of jobs){
    const r=audit[job.id];assert.ok(r&&r.word===job.word,job.word);
    assert.equal(hash(fs.readFileSync(resolveFile(r.file))),r.sha256);
    urls[job.id]=r.file+'?v='+r.sha256.slice(0,12);
  }
  const variants={},review={};
  for(const l of levels){
    const dict=new Map(JSON.parse(read('sources/'+l+'-dictionary-evidence.json')).words.map(d=>[d.id,d]));
    const rows=source[l],merges=[];
    for(const w of rows){
      const d=dict.get(w.jmdictId);
      const old=d.kanji.filter(k=>k.tags.includes('oK')&&d.kana.some(r=>r.text===w.reading&&(r.appliesToKanji.includes('*')||r.appliesToKanji.includes(k.text)))).map(k=>k.text);
      if(old.length)variants[w.id]=old;
      // A changed spelling in the same entry is not by itself evidence for a new sense.
      const related=cards.filter(c=>c.base===w.id);
      if(w.aliases.length||/[;、,]/.test(w.sourceForm?.word)){

        merges.push({id:w.id,word:w.word,source:w.sourceForm?.word,aliases:w.aliases,decision:related.length>1?'separate':w.aliases.some(a=>a.reading!==w.reading)?'reading-variant':w.aliases.every(a=>a.word===w.word)&&w.aliases.length?'duplicate':'same-use-or-source-notation',cards:related.map(c=>c.word)});
      }
    }
    const counts={};
    for(const row of rows)counts[row.category]=(counts[row.category]||0)+1;
    for(const c of cards.filter(c=>c.level===l)){
      if(c.id===c.base)counts[rows.find(w=>w.id===c.base).category]--;
      counts[c.category]++;
    }
    const readings=new Map();
    for(const row of rows){
      if(!readings.has(row.reading))readings.set(row.reading,new Set());
      readings.get(row.reading).add(row.word);
      for(const a of row.aliases)if(a.reading===row.reading)readings.get(row.reading).add(a.word);
    }
    for(const card of cards.filter(c=>c.level===l))readings.get(card.reading).add(card.word);
    const homophones=Object.fromEntries([...readings].filter(([,words])=>words.size>1).map(([r,w])=>[r,[...w]]));
    review[l]={counts,homophones,original:rows.length,added:cards.filter(c=>c.level===l&&c.id!==c.base).length,merges};
  }
  fs.writeFileSync(resolveFile('data/vocabulary/spelling-review.json'),JSON.stringify(review,null,2)+'\n');
  const oldForms=JSON.parse(read('data/vocabulary/kyujitai.json'));
  fs.writeFileSync(resolveFile('spelling-data.js'),'/* JMdict CC BY-SA 4.0. kyujitai.js MIT, see assets/js/vendor/kyujitai.LICENSE */\nwindow.JP_SPELLING = '+JSON.stringify({oldForms,variants,cards,urls})+';\n');
  console.log(groups.size+' groups, '+cards.length+' cards, '+jobs.length+' recordings');
}
module.exports={plan,build};
if(require.main===module)build();
