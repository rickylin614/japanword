const { ROOT_DIR: PROJECT_ROOT, PUBLIC_DIR, resolveFile } = require('../lib/paths.cjs');
/* Local word recordings. Preserve dictionary accent when its reading matches;
 * use the verified kana when a written homograph has a different reading. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {collectWords}=require('./word-speech-plan.cjs');
const {settings,hash}=require('./vocabulary-speech-plan.cjs');
const root=PROJECT_ROOT,plan=collectWords(),base=process.env.VOICEVOX_URL||'http://127.0.0.1:50022';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname));
const cache=process.env.VOICEVOX_WORD_CACHE||path.join(require('node:os').tmpdir(),'japanword-word-cache');fs.mkdirSync(cache,{recursive:true});
const {generate,records,request,encoder}=require('./voicevox-batch.cjs')({base,cache,output:'audio/words'});
(async()=>{assert.equal(await(await request('/version')).json(),settings.engineVersion);const speakers=await(await request('/speakers')).json();assert.ok(speakers.find(s=>s.name===settings.speakerName)?.styles.some(s=>s.id===settings.speaker&&s.name===settings.speakerStyle));
 for(const level of ['n5','n4','n3','n2','n1','gitaigo']){const clips=plan.clips.filter(c=>c.firstLevel===level);let cursor=0,done=0;console.log(level+' START '+clips.length+' distinct words/extra clips');const timer=setInterval(()=>console.log(level+' '+done+'/'+clips.length),20000);try{await Promise.all(Array.from({length:4},async()=>{while(cursor<clips.length){await generate(clips[cursor++]);done++;if(done%250===0)console.log(level+' '+done+'/'+clips.length);}}));}finally{clearInterval(timer);}console.log(level+' COMPLETE');}
 const url=id=>{const r=records.get(id);assert.ok(r);return r.file+'?v='+r.sha256.slice(0,12);};
 const data={provider:'VOICEVOX',credit:'VOICEVOX:四国めたん',levels:Object.fromEntries(Object.entries(plan.banks).map(([l,b])=>[l,Object.fromEntries(Object.entries(b).map(([id,clip])=>[id,url(clip)]))])),retired:Object.fromEntries(Object.entries(plan.retired).map(([id,c])=>[id,url(c)])),gitaigo:Object.fromEntries(Object.entries(plan.gitaigo).map(([id,c])=>[id,{word:url(c.word),example:url(c.example)}]))};
 fs.writeFileSync(resolveFile('word-audio.js'),'/* Generated local VOICEVOX word recordings. */\nwindow.JP_WORD_AUDIO = '+JSON.stringify(data,null,2)+';\n');
 fs.writeFileSync(resolveFile('speech/word-plan.json'),JSON.stringify(plan,null,2)+'\n');
 fs.writeFileSync(resolveFile('speech/word-audio-audit.json'),JSON.stringify({status:'complete',generatedAt:new Date().toISOString(),settings,sourceHashes:plan.sources,credit:data.credit,records:plan.clips.map(c=>records.get(c.id))},null,2)+'\n');
 console.log('COMPLETE: '+Object.values(plan.banks).reduce((n,b)=>n+Object.keys(b).length,0)+' graded words, '+Object.keys(plan.retired).length+' retired favorites, 100 gitaigo words/examples; '+records.size+' MP3 files.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>encoder.stdin.end());
