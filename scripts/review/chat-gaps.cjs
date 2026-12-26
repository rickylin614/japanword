// Check proposed conversation headwords against the same merged banks as search.html.
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { PUBLIC_DIR, ROOT_DIR } = require('../lib/paths.cjs');
const window = {};
for (const file of ['vocabulary','n5','n4','n3','n2','n1','daily','spelling'].map(x => 'data/'+x+'-data.js').concat('js/spelling.js')) {
  vm.runInNewContext(fs.readFileSync(path.join(PUBLIC_DIR,'assets',file),'utf8'), {window});
}
const key = x => window.JP_NORMALIZE_SPELLING(x).toLowerCase().replace(/[ァ-ヶ]/g,c => String.fromCharCode(c.charCodeAt(0)-96));
const index = new Map();
for (const [level, bank] of Object.entries(window.JP_VOCABULARY)) {
  const rows = Object.values(bank).flat().filter(w=>process.argv.length>2 || w.topic!=='高頻口語');
  console.log(level, rows.length);
  for (const w of rows) {
    for (const form of [w,...w.aliases,...(w.oldSpellings || [])]) {
      for (const s of typeof form === 'string' ? [form] : [form.word,form.reading]) {
        if (s) index.set(key(s),level+' '+w.word);
      }
    }
  }
}
const input = process.argv.slice(2);
const rows = input.length ? input.map(x => x.split('/')) :
  fs.readFileSync(path.join(ROOT_DIR,'docs/CHAT-GAPS.md'),'utf8').split(/\r?\n/)
    .filter(line=>line.startsWith('| ')).map(line=>line.split('|').slice(1,3).map(x=>x.trim())).filter(([,kana])=>/^[ぁ-ゖー]+$/.test(kana));
const seen = new Set();
let hits = 0;
for (const [word,kana] of rows) {
  const match = [word,kana].filter(Boolean).map(key).map(x=>index.get(x)).find(Boolean);
  if (match || seen.has(word)) {
    console.log(word,match || 'duplicate');
    hits++;
  }
  seen.add(word);
}
console.log(rows.length,'candidates,',hits,'overlaps');
if (!input.length && (hits || !rows.length)) process.exitCode = 1;
