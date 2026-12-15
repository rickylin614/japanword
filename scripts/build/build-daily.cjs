const fs = require('node:fs');
const path = require('node:path');
const { ROOT_DIR, PUBLIC_DIR } = require('../lib/paths.cjs');
const dir = path.join(PUBLIC_DIR,'assets/data');
const window = { JP_VOCABULARY: {} };
for (const level of ['n1','n2','n3','n4','n5']) {
  require('node:vm').runInNewContext(fs.readFileSync(path.join(dir,level+'-data.js'),'utf8'),{window});
}
const kana = s => s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const seen = new Set();
for (const level of Object.values(window.JP_VOCABULARY)) {
  for (const entry of Object.values(level).flat()) {
    for (const form of [entry,...entry.aliases]) {
      for (const key of [form.word,form.reading]) if (key) seen.add(kana(key));
    }
  }
}
const words = [], conflicts = [];
let topic;
for (const item of fs.readFileSync(path.join(ROOT_DIR,'data/vocabulary/daily.txt'),'utf8').trim().split(/\s+/)) {
  if (item.startsWith('#')) { topic = item.slice(1); continue; }
  const [entry,meaning] = item.split('=');
  const [primary,...variants] = entry.split('|');
  const [word,raw=word] = primary.split('/');
  const reading = kana(raw);
  if (!topic || !meaning || !/^[ぁ-ゖー]+$/.test(reading)) throw Error(item);
  const aliases = variants.map(word=>({word,reading:kana(word)}));
  const keys = [kana(word),reading,...aliases.map(a=>a.reading)];
  if (keys.some(k=>seen.has(k))) conflicts.push(word);
  keys.forEach(k=>seen.add(k));
  words.push({id:'daily-'+Buffer.from(word).toString('base64url'),word,reading,meaning,aliases,topic,category:'daily',sourceLevel:'daily'});
}
if (conflicts.length) throw Error('Duplicate vocabulary: '+conflicts.join(', '));
if (words.length!==2000) throw Error('Expected 2000 daily words, got '+words.length);
console.log('Daily vocabulary: '+words.length+' entries, no spelling or reading collisions.');
fs.writeFileSync(path.join(dir,'daily-data.js'),'window.JP_VOCABULARY.daily = '+JSON.stringify({daily:words})+';\n');
require('./build-daily-examples.cjs')(words);
