const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {resolveFile}=require('../scripts/lib/paths.cjs');
const {plan}=require('../scripts/build/build-spelling.cjs');
const {hash}=require('../scripts/audio/vocabulary-speech-plan.cjs');
const {matches}=require('../scripts/audio/daily-readings.cjs');
const audit=require('../data/speech/spelling-audio.json');
const review=require('../data/vocabulary/spelling-review.json');
const {cards,jobs,groups}=plan(),window={};
const load=file=>vm.runInNewContext(fs.readFileSync(resolveFile(file),'utf8'),{window});
load('vocabulary-data.js');load('word-audio.js');
for(const l of Object.keys(review))for(const suffix of ['-data.js','-examples.js','-example-audio.js'])load(l+suffix);
const all=()=>Object.values(window.JP_VOCABULARY).flatMap(b=>Object.values(b).flat());
const previous=new Set(all().map(w=>w.id));
load('spelling-data.js');load('assets/js/spelling.js');
const current=new Map(all().map(w=>[w.id,w]));
assert.equal(current.size,all().length);
for(const id of previous)assert.ok(current.has(id),id);
assert.equal(current.size,8016);
assert.equal(Object.keys(audit).length,jobs.length);
assert.deepEqual(JSON.parse(JSON.stringify(window.JP_SPELLING.cards)),cards);
for(const [level,r] of Object.entries(review)){
  for(const [category,count] of Object.entries(r.counts))assert.equal(window.JP_VOCABULARY[level][category].length,count);
  const raw=require('../data/vocabulary/sources/'+level+'-verified.json');
  const dict=new Map(require('../data/vocabulary/sources/'+level+'-dictionary-evidence.json').words.map(w=>[w.id,w]));
  for(const c of cards.filter(c=>c.level===level)){
    const entry=dict.get(raw.find(w=>w.id===c.base).jmdictId);
    assert.ok(c.word===c.reading||entry.kanji.some(k=>k.text===c.word),c.word);
    assert.ok(entry.kana.some(k=>k.text===c.reading&&(c.word===c.reading||k.appliesToKanji.includes('*')||k.appliesToKanji.includes(c.word))),c.word);
  }
  assert.equal(r.merges.length,raw.filter(w=>w.aliases.length||/[;、,]/.test(w.sourceForm?.word)).length);
  for(const w of raw)for(const a of w.aliases){
    const actual=current.get(w.id);
    assert.ok(actual.aliases.some(x=>x.word===a.word&&x.reading===a.reading)||cards.some(c=>c.base===w.id&&c.word===a.word&&c.reading===a.reading),a.word);
  }
}
for(const job of jobs){
  const r=audit[job.id];assert.equal(r.word,job.word);assert.equal(r.kind,job.kind);
  assert.equal(hash(fs.readFileSync(resolveFile(r.file))),r.sha256);
  assert.ok(r.rms>50&&r.clippingRatio<.005&&r.seconds>.15);
}
const seen=new Set();
for(const c of cards){
  const w=current.get(c.id),ex=window.JP_VOCABULARY_EXAMPLES[c.level][c.id];
  assert.equal(w.word,c.word);assert.equal(w.reading,c.reading);assert.equal(w.meaning,c.meaning);
  assert.equal(w.category,c.category);
  assert.ok(c.peers.length&&!c.peers.some(p=>w.aliases.some(a=>a.word===p)));
  assert.ok(ex.explanation.includes(c.explanation));
  if(w.category==='verbs')assert.deepEqual(Array.from(ex.variants,e=>e.kind),['dictionary','te','negative','common']);
  for(const [i,x] of [c,...c.examples].entries()){
    const r=audit[x.audio];
    assert.ok(matches(r,x.reading),c.word+' '+r.kana);
    const url=i?window.JP_EXAMPLE_AUDIO[c.level][c.id][i-1]:window.JP_WORD_AUDIO.levels[c.level][c.id];
    assert.equal(url,r.file+'?v='+r.sha256.slice(0,12));
    if(i){
      assert.ok(x.sentence.includes(x.surface)&&/[一-龥]/.test(x.translation));
      assert.ok(!seen.has(x.sentence),x.sentence);seen.add(x.sentence);
    }
  }
}
for(const [a,b] of [['辨當','弁当'],['辯護士','弁護士'],['髙校','高校'],['挾む','挟む'],['國會','国会'],['圖書館','図書館'],['學校','学校'],['鐵道','鉄道'],['寫眞','写真'],['聽く','聴く'],['廣い','広い']])assert.equal(window.JP_NORMALIZE_SPELLING(a),b);
console.log('PASS',groups.size,'groups,',current.size-previous.size,'additional cards,',seen.size,'unique examples,',jobs.length,'VOICEVOX recordings, old IDs and aliases preserved.');
