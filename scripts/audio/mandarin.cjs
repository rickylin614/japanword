// Read the same card and example order as learning.js.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
process.chdir(path.join(__dirname,'../..'));
const window={JP_VOCABULARY:{}};
const read=name=>vm.runInNewContext(fs.readFileSync('public/assets/data/'+name+'.js','utf8'),{window});
const rows={};
for(const l of ['n5','n4','n3','n2','n1','daily']){
  read(l+'-data');read(l+'-examples');
}
read('spelling-data');read('../js/spelling');
for(const l of Object.keys(window.JP_VOCABULARY)){
  for(const w of Object.values(window.JP_VOCABULARY[l]).flat()){
    const e=window.JP_VOCABULARY_EXAMPLES[l][w.id];
    if(rows[w.id]) throw Error(w.id);
    rows[w.id]=[w.meaning,...(e.variants||[e,...(e.usageExamples||[])]).map(x=>x.translation)];
  }
}
fs.mkdirSync('artifacts',{recursive:true});
fs.writeFileSync('artifacts/mandarin.json',JSON.stringify(rows));
console.log(Object.keys(rows).length,Object.values(rows).flat().length);


// Keep each download small. The player slices complete MP3 files by byte offset.
if(process.argv.includes('--pack')){
  const crypto=require('node:crypto');
  const plan=JSON.parse(fs.readFileSync('artifacts/zh-plan.json','utf8'));
  const cache=path.join(process.env.ZH,'baker');
  const dir='public/audio/mandarin';
  const index={},packs=[],offsets=[],slots=new Map(),buffers=[];
  function flush(){
    const data=Buffer.concat(buffers);
    const file=packs.length+'.mp3';
    const version=crypto.createHash('sha256').update(data).digest('hex').slice(0,16);
    packs.push('audio/mandarin/'+file+'?v='+version);
    fs.writeFileSync(path.join(dir,file),data);
    offsets.push(buffers.reduce((a,b)=>[...a,a.at(-1)+b.length],[0]));
    buffers.length=0;
  }
  fs.mkdirSync(dir,{recursive:true});
  for(const [id,texts] of Object.entries(rows)){
    index[id]=texts.map(text=>{
      const [spoken,key]=plan[text];
      if(crypto.createHash('sha256').update(spoken).digest('hex')!==key) throw Error(text);
      if(!slots.has(key)){
        const mp3=fs.readFileSync(path.join(cache,key+'.mp3'));
        if(mp3.length<500 || mp3[0]!==255) throw Error(text);
        slots.set(key,slots.size);
        buffers.push(mp3);
        if(buffers.length===32) flush();
      }
      return slots.get(key);
    });
  }
  if(buffers.length) flush();
  fs.writeFileSync('public/assets/data/mandarin.js','window.JP_MANDARIN='+JSON.stringify({packs,offsets,index})+';\n');
  console.log(slots.size+' Mandarin recordings in '+packs.length+' packs');
}
