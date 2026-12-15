const fs=require('node:fs');
const assert=require('node:assert/strict');
const {resolveFile}=require('../lib/paths.cjs');
module.exports=function build(words){
  const rows=new Map(), sentences=new Set();
  for(const line of fs.readFileSync(resolveFile('vocabulary-examples/daily.tsv'),'utf8').trim().split(/\r?\n/)){
    const [word,sentence,translation,...extra]=line.split('\t');
    assert(!extra.length && !rows.has(word) && !sentences.has(sentence),line);
    assert(sentence.includes(word) && /[ぁ-んァ-ヶ]/u.test(sentence) && /[。？！]$/.test(sentence),line);
    assert(translation && /[\p{Script=Han}]/u.test(translation) && !/[ぁ-んァ-ヶ]/u.test(translation) && /[。？！]$/.test(translation),line);
    assert(!/[@<>]|undefined|感感|的的|雞雞|粉絲的粉絲/.test(line),line);
    rows.set(word,{sentence,translation,surface:word});
    sentences.add(sentence);
  }
  assert.equal(rows.size,words.length);
  const examples={};
  for(const {id,word,reading} of words){
    assert(rows.has(word),word);
    examples[id]={...rows.get(word),reading};
  }
  fs.writeFileSync(resolveFile('daily-examples.js'),'window.JP_VOCABULARY_EXAMPLES ||= {};\nwindow.JP_VOCABULARY_EXAMPLES.daily = '+JSON.stringify(examples)+';\n');
  console.log('Validated '+rows.size+' bilingual examples with distinct sentences and exact headwords.');
};
