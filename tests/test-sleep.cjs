const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const crypto=require('node:crypto'),http=require('node:http');
const {PUBLIC_DIR}=require('../scripts/lib/paths.cjs');
const window={};
const html=fs.readFileSync(path.join(PUBLIC_DIR,'sleep.html'),'utf8');
for(const [,file] of html.matchAll(/src="(assets\/(?:data\/[^"]+|js\/spelling)\.js)"/g)){
  if(!file.includes('grammar-data')) vm.runInNewContext(fs.readFileSync(path.join(PUBLIC_DIR,file),'utf8'),{window});
}
const {packs,offsets,index}=window.JP_MANDARIN,used=new Set();
const mixed=new Map(fs.readFileSync(path.join(PUBLIC_DIR,'../data/speech/mandarin-mixed.tsv'),'utf8')
  .trim().split(/\r?\n/).map(line=>line.split('\t')));
const visited=new Set(),japanese=text=>text.split('|').filter(p=>/[ァ-ヶ]/.test(p));
let total=0;
for(const [level,bank] of Object.entries(window.JP_VOCABULARY)){
  for(const {id,meaning} of Object.values(bank).flat()){
    const e=window.JP_VOCABULARY_EXAMPLES[level][id];
    const n=e.variants?.length||1+(e.usageExamples?.length||0);
    const ja=[window.JP_WORD_AUDIO.levels[level][id],...window.JP_EXAMPLE_AUDIO[level][id]];
    assert.equal(n+1,ja.length,id);
    assert.equal(index[id].length,n+1,id);
    for(const src of ja)assert.ok(Array.isArray(src)||fs.existsSync(path.join(PUBLIC_DIR,src.split('?')[0])),id);
    const texts=[meaning,...(e.variants||[e,...(e.usageExamples||[])]).map(v=>v.translation)];
    for(const [i,slot] of index[id].entries()){
      const text=texts[i],route=window.JP_MANDARIN.bilingualSlots[slot];
      if(/[ぁ-ヿ]/.test(text)){
        assert.ok(route&&mixed.has(text),text);
        const parts=route.slice(5);
        assert.ok(japanese(parts).length&&/[一-龥]/.test(parts),text);
        assert.deepEqual(japanese(parts),japanese(mixed.get(text)),text);
        visited.add(text);
      }else assert.equal(route,undefined,text);
      assert.ok(Number.isInteger(slot)&&offsets[Math.floor(slot/32)][slot%32+1]>0,id);
      used.add(slot);total++;
    }
  }
}
assert.equal(visited.size,mixed.size);
assert.equal(Object.keys(window.JP_MANDARIN.bilingualSlots).length,mixed.size);
assert.deepEqual(japanese(mixed.get('「は」和「が」是日文助詞。')),['ワ','ガ']);
assert.equal(total,30959);
assert.equal(Object.keys(index).length,12336);
let count=0;
packs.forEach((url,i)=>{
  const [file,hash]=url.split('?v='),bytes=fs.readFileSync(path.join(PUBLIC_DIR,file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16),hash);
  assert.equal(offsets[i].at(-1),bytes.length);
  for(const [j,start] of offsets[i].slice(0,-1).entries()){
    assert.equal(bytes[start],255);
    assert.ok(offsets[i][j+1]-start>500);
    assert.ok(used.has(count++));
  }
});
console.log('Checked',total,'paired tracks and',count,'unique Mandarin clips');
if(!process.env.PLAYWRIGHT_PATH)process.exit(0);
(async()=>{
  const server=http.createServer((req,res)=>{
    const file=path.resolve(PUBLIC_DIR,'.'+new URL(req.url,'http://localhost').pathname);
    if(!file.startsWith(PUBLIC_DIR+path.sep))return res.writeHead(403).end();
    fs.readFile(file,(error,data)=>{
      if(error)return res.writeHead(404).end();
      res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mp3':'audio/mpeg'})[path.extname(file)]||'application/octet-stream');
      res.end(data);
    });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await require(process.env.PLAYWRIGHT_PATH).chromium.launch({headless:true,channel:'chrome'});
    const page=await browser.newPage(),errors=[];
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.played=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        this.muted=true;
        if(!this.src.includes('audio/wav'))window.played.push([this.src.slice(0,12),this.playbackRate]);
        return play.call(this);
      };
    });
    await page.goto('http://127.0.0.1:'+server.address().port+'/sleep.html');
    const click=selector=>page.locator(selector).click();
    const choose=(k,v)=>click('[data-group="'+k+'"][data-choice="'+v+'"]');
    const value=(k,v)=>page.locator('#'+k).evaluate((input,v)=>{
      input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));
    },v);
    assert.equal(await page.locator('select').count(),0);
    for(const width of [320,390,768,1300]){
      await page.setViewportSize({width,height:850});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),String(width));
    }
    await choose('level','all');
    assert.match(await page.textContent('#sl-status'),/12,?336/);
    await choose('fav','yes');assert.ok(await page.isDisabled('#sl-start'));
    await choose('fav','no');
    for(const l of ['n1','n2','n3','n4','n5']){
      await choose('level',l);
      for(const [part,rows] of Object.entries(window.JP_VOCABULARY[l])){
        await choose('part',part);
        assert.equal(Number((await page.textContent('#sl-status')).replace(/\D/g,'')),rows.length);
      }
    }
    await choose('part','verbs');await choose('examples','all');
    for(const k of ['zhGap','jaGap','gap'])await value(k,0);
    await value('zhSpeed',1.45);await value('jaSpeed',1.55);
    await value('zhExample',2);
    await click('#sl-start');
    await page.waitForFunction(()=>window.played.length>=6,null,{timeout:30000});
    assert.deepEqual(await page.evaluate(()=>played.slice(0,6).map(x=>x[1])),[1.45,1.55,1.55,1.45,1.45,1.55]);
    await click('#sl-start');assert.match(await page.textContent('#sl-status'),/暫停/);
    await click('#sl-start');
    for(let i=0;i<12;i++)await click('#sl-next');
    assert.equal(await page.locator('#sl-history .word-card').count(),13);
    await click('#sl-stop');
    await page.locator('#sl-history [data-favorite]').first().click();
    await choose('fav','yes');assert.match(await page.textContent('#sl-status'),/共 1 題/);
    await choose('fav','all');await choose('level','daily');
    assert.equal(await page.locator('[data-group=part]').count(),48);
    await choose('part','肉蛋與豆製品');await choose('order','ja');
    await choose('examples','off');await value('jaWord',1);
    await page.evaluate(()=>played.length=0);
    await click('#sl-start');
    await page.waitForFunction(()=>document.querySelectorAll('#sl-history article').length===2);
    assert.deepEqual(await page.evaluate(()=>played.slice(0,2).map(x=>x[0].slice(0,5))),['data:','blob:']);
    await click('#sl-stop');
    const daily=window.JP_VOCABULARY.daily.daily;
    const a='肉蛋與豆製品',b='市場與採買';
    const count=async()=>Number((await page.textContent('#sl-status')).replace(/\D/g,''));
    await choose('part',b);
    assert.equal(await count(),daily.filter(w=>[a,b].includes(w.topic)).length);
    await choose('level','n5');await choose('level','daily');
    assert.equal(await page.locator('[data-group=part][aria-pressed=true]').count(),2);
    await choose('part',a);
    assert.equal(await count(),daily.filter(w=>w.topic===b).length);
    await choose('part',b);assert.equal(await count(),daily.length);
    await choose('part',a);await choose('part','all');assert.equal(await count(),daily.length);
    const ids=[...daily.filter(w=>w.topic===a).slice(0,2),daily.find(w=>w.topic===b)].map(w=>w.id);
    const expected=[...daily].filter(w=>ids.includes(w.id)).map(w=>w.id);
    await page.evaluate(ids=>{
      const key='jp-learning-v1',saved=JSON.parse(localStorage.getItem(key));
      saved.favorites=ids;localStorage.setItem(key,JSON.stringify(saved));
      window.dispatchEvent(new StorageEvent('storage',{key}));
      Math.random=()=>0;
    },[...ids,daily.find(w=>![a,b].includes(w.topic)).id]);
    await choose('part',a);await choose('part',b);await choose('fav','yes');
    assert.equal(await count(),3);
    for(const mode of ['original','random']){
      await choose('sequence',mode);await click('#sl-start');
      await click('#sl-start');await click('#sl-start');
      await click('#sl-next');await click('#sl-next');
      const order=await page.locator('#sl-history article').evaluateAll(cards=>cards.map(c=>c.dataset.wordId).reverse());
      assert.deepEqual(order,mode==='original'?expected:[expected[1],expected[2],expected[0]]);
      await click('#sl-next');assert.ok(await page.isDisabled('#sl-next'));
    }
    await page.reload();
    assert.equal(await page.getAttribute('[data-choice=random]','aria-pressed'),'true');
    assert.equal(await page.inputValue('#jaSpeed'),'1.55');
    await click('#sl-detail summary');await click('#sl-reset');
    assert.equal(await page.inputValue('#jaSpeed'),'0.9');
    assert.equal(await page.getAttribute('[data-choice=original]','aria-pressed'),'true');
    assert.deepEqual(errors,[]);
    console.log('Sleep mode multi-topic filters, shuffle, settings, sequential bilingual playback, history and favorites passed');
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
