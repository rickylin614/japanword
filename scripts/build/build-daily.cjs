const fs = require('node:fs');
const path = require('node:path');
const { ROOT_DIR, PUBLIC_DIR } = require('../lib/paths.cjs');
const dir = path.join(PUBLIC_DIR,'assets/data');
const window = { JP_VOCABULARY: {} };
for (const level of ['n1','n2','n3','n4','n5']) {
  require('node:vm').runInNewContext(fs.readFileSync(path.join(dir,level+'-data.js'),'utf8'),{window});
}
const kana = s => s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const seen = new Set(), spellings = new Set();
// Same reading, different meanings (e.g. 豆乳 / 投入). Never exempt spellings.
const homophones = new Set('朝市 傷み 豆乳 寒天 麩 山椒 麺棒 冬至 線香 懐紙 花器 漆器 囲碁 小紋 正絹 胸囲'.split(' '));
for (const level of Object.values(window.JP_VOCABULARY)) {
  for (const entry of Object.values(level).flat()) {
    for (const form of [entry,...entry.aliases]) {
      spellings.add(kana(form.word));
      for (const key of [form.word,form.reading]) if (key) seen.add(kana(key));
    }
  }
}
const words = [], conflicts = [];
const spokenTopics = new Map(fs.readFileSync(path.join(ROOT_DIR,'data/vocabulary/daily-spoken.tsv'),'utf8')
  .trim().split(/\r?\n/).slice(1).map(row => {
    const [word,,,,,topic] = row.split('\t');
    return [word,topic];
  }));
// Only reviewed word/reading pairs may share a reading with another card.
const reviewed = new Map(fs.readFileSync(path.join(ROOT_DIR,'data/vocabulary/daily-homophones.tsv'),'utf8')
  .trim().split(/\r?\n/).slice(1).map(row => {
    const [word,reading,jmdictId,topic] = row.split('\t');
    return [word,{reading,jmdictId,topic}];
  }));
let topic, collection;
for (const item of fs.readFileSync(path.join(ROOT_DIR,'data/vocabulary/daily.txt'),'utf8').trim().split(/\s+/)) {
  if (item.startsWith('#')) {
    topic = item.slice(1);
    if (topic === '高頻口語' || topic === '主題增補' || topic === '同音異義') collection = topic;
    continue;
  }
  const [entry,meaning] = item.split('=');
  const [primary,...variants] = entry.split('|');
  const [word,raw=word] = primary.split('/');
  const reading = kana(raw);
  if (!topic || !meaning || !/^[ぁ-ゖー]+$/.test(reading)) throw Error(item);
  const aliases = variants.map(word=>({word,reading:kana(word)}));
  const keys = [kana(word),reading,...aliases.map(a=>a.reading)];
  const review = collection === '同音異義' ? reviewed.get(word) : undefined;
  if (collection === '同音異義' && review?.reading !== reading) throw Error('Unreviewed reading: '+word);
  if ([word,...variants].some(s=>spellings.has(kana(s))) ||
      (keys.some(k=>seen.has(k)) && !homophones.has(word) && !review)) conflicts.push(word);
  for (const spelling of [word,...variants]) spellings.add(kana(spelling));
  keys.forEach(k=>seen.add(k));
  words.push({id:'daily-'+Buffer.from(word).toString('base64url'),word,reading,meaning,aliases,collection,...(review ? {jmdictId:review.jmdictId} : {}),topic:review ? review.topic : collection === '高頻口語' ? spokenTopics.get(word) : topic,category:'daily',sourceLevel:'daily'});
}
if (conflicts.length) throw Error('Duplicate vocabulary: '+conflicts.join(', '));
if (words.some(w=>!w.topic || w.topic===w.collection)) throw Error('Missing daily topic');
for (const name of ['高頻口語','主題增補']) {
  if (words.filter(w=>w.collection===name).length!==1000) throw Error('Unexpected collection size: '+name);
}
if (reviewed.size!==320 || words.filter(w=>w.collection==='同音異義').length!==reviewed.size) throw Error('Unexpected homophone count');
if (words.length!==4320) throw Error('Expected 4320 daily words, got '+words.length);
console.log('Daily vocabulary: '+words.length+' entries, checked spellings and homophones.');
fs.writeFileSync(path.join(dir,'daily-data.js'),'window.JP_VOCABULARY.daily = '+JSON.stringify({daily:words})+';\n');
require('./build-daily-examples.cjs')(words);
