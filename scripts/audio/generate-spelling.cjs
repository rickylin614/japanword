const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {resolveFile}=require('../lib/paths.cjs');
const {settings}=require('./vocabulary-speech-plan.cjs');
const {plan,build}=require('../build/build-spelling.cjs');
const {jobs}=plan();
const {generate,request,encoder,records}=require('./voicevox-batch.cjs')({
  base:process.env.VOICEVOX_URL||'http://127.0.0.1:50021',
  cache:path.join(require('node:os').tmpdir(),'japanword-spelling-cache'),output:'audio/spelling'
});
async function run(){
  assert.equal(await(await request('/version')).json(),settings.engineVersion);
  let cursor=0;
  await Promise.all(Array.from({length:3},async()=>{
    while(cursor<jobs.length){const job=jobs[cursor++];await generate(job);if(records.size%50===0)console.log(records.size+'/'+jobs.length);}
  }));
  const audit=Object.fromEntries(jobs.map(job=>[job.id,records.get(job.id)]));
  fs.writeFileSync(resolveFile('data/speech/spelling-audio.json'),JSON.stringify(audit,null,2)+'\n');
  build();
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>encoder.stdin.end());
