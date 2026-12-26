// Group a small number of independent MP3s for static hosting, including file://.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {resolveFile}=require('../lib/paths.cjs');
const {hash}=require('./vocabulary-speech-plan.cjs');
module.exports=function pack(jobs,records,{index={},examples={},packs=[]}={}){
  const folder='audio/daily/';
  fs.mkdirSync(resolveFile(folder),{recursive:true});
  const firstPack=packs.length;
  const count=jobs.length/2;
  for(let start=0;start<count;start+=16){
    const clips=[];
    for(let i=start;i<Math.min(start+16,count);i++){
      const word=jobs[i],example=jobs[i+count];
      assert.equal(word.key,example.key);
      index[word.key]=[packs.length,clips.length];
      examples[word.key]=[[packs.length,clips.length+1]];
      for(const job of [word,example]){
        const rec=records.get(job.id),bytes=fs.readFileSync(resolveFile(rec.file));
        assert.equal(hash(bytes),rec.sha256);
        assert(rec.rms>50 && rec.clippingRatio<0.005 && rec.seconds>0.15);
        clips.push(bytes.toString('base64'));
      }
    }
    const key=packs.length;
    const content='window.JP_DAILY_CLIPS['+key+']='+JSON.stringify(clips,null,1)+';\n';
    const file=folder+key+'.js';
    fs.writeFileSync(resolveFile(file),content);
    packs.push(file+'?v='+hash(content).slice(0,12));
  }
  fs.writeFileSync(resolveFile('daily-audio.js'),[
    '/* VOICEVOX:四国めたん · Each pair identifies a local pack and an MP3 in it. */',
    'window.JP_DAILY_CLIPS = {};',
    'window.JP_DAILY_PACKS = '+JSON.stringify(packs)+';',
    'window.JP_WORD_AUDIO.levels.daily = '+JSON.stringify(index)+';',
    'window.JP_EXAMPLE_AUDIO ||= {};',
    'window.JP_EXAMPLE_AUDIO.daily = '+JSON.stringify(examples)+';',''
  ].join('\n'));
  console.log(jobs.length+' MP3s in '+(packs.length-firstPack)+' packs');
};
