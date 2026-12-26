const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { PUBLIC_DIR, ROOT_DIR } = require('../scripts/lib/paths.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const ids = ['light','dark','sakura','indigo','paper','coffee','sea','plum','citrus','ink'];
const files = fs.readdirSync(PUBLIC_DIR).filter(f=>f.endsWith('.html'));
const shots = path.join(ROOT_DIR,'artifacts/screenshots');
const server = http.createServer((req,res)=>{
  const file = path.resolve(PUBLIC_DIR,'.'+new URL(req.url,'http://localhost').pathname);
  if (!file.startsWith(PUBLIC_DIR+path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript'}[path.extname(file)];
  res.setHeader('Content-Type',mime ? mime+'; charset=utf-8' : 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
function contrast(a,b) {
  const lum = hex => (hex.length===4 ? [...hex.slice(1)].map(c=>c+c).join("") : hex.slice(1)).match(/../g).reduce((total,x,i)=>{
    const s = parseInt(x,16)/255;
    return total+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
  },.05);
  return Math.max(lum(a),lum(b))/Math.min(lum(a),lum(b));
}
(async()=>{
  fs.mkdirSync(shots,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const ctx = await browser.newContext({viewport:{width:1280,height:900}});
    const errors = [];
    ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    const base = 'http://127.0.0.1:'+server.address().port+'/';
    const go = file=>page.goto(base+file);
    const current = ()=>page.locator('html').getAttribute('data-theme');
    const shot = name=>page.screenshot({path:path.join(shots,'theme-'+name+'.png')});
    const fit = async label=>{
      const overflow = await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.header-inner,.nav-links,.theme-dialog[open],.theme-dialog[open] .theme-list,.frozen-pagination')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth]));
      assert.deepEqual(overflow,[],label+JSON.stringify(overflow));
    };
    await go('layout.html');
    assert.equal(await current(),'light');
    assert.ok(await page.locator('.hero-mark').isVisible());
    await page.click('#theme-picker');
    assert.deepEqual(await page.locator('input[name=palette]').evaluateAll(xs=>xs.map(x=>x.value)),ids);
    const colors = new Set();
    for(const id of ids) {
      await page.click('.theme-list label[data-theme='+id+']');
      assert.equal(await current(),id);
      if(id!=='light') assert.equal(await page.evaluate(()=>localStorage.theme),id);
      const tokens = await page.evaluate(()=>Object.fromEntries(['ink','muted','paper','panel','accent','soft'].map(k=>[k,getComputedStyle(document.documentElement).getPropertyValue('--'+k).trim()])));
      colors.add(tokens.accent);
      for (const text of ['ink','muted','accent']) for(const bg of ['paper','panel','soft']) {
        const ratio=contrast(tokens[text],tokens[bg]);
        assert.ok(ratio>=4.5,[id,text,bg,ratio].join(' '));
      }
    }
    assert.equal(colors.size,10);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'theme-picker');
    await page.click('#theme-picker');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await current(),'citrus');
    await page.click('[value=sea]');
    await shot('picker');
    await page.click('.theme-bottom button');
    await shot('home');
    assert.ok(await page.locator('.hero>.scenery').isVisible());
    await page.setViewportSize({width:360,height:760});
    await page.click('.level-shortcuts a[href="#level-n1"]');
    const box=await page.locator('#level-n1').boundingBox();
    const header=await page.locator('.site-header').boundingBox();
    assert.ok(box.y>=header.height && box.y<header.height+40,'N1 visible below sticky navigation');
    await page.setViewportSize({width:1280,height:900});
    const second = await ctx.newPage();
    await second.goto(base+'n5.html');
    assert.equal(await second.locator('html').getAttribute('data-theme'),'sea');
    await page.bringToFront();
    await go('n5-verbs.html');
    await page.locator('.favorite').first().click();
    await page.locator('.word-examples summary').first().click();
    const state=await page.evaluate(()=>localStorage.getItem('jp-learning-v1'));
    const size=()=>page.locator('.word-card h2').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
    const before=await size();
    await page.click('#theme-picker');
    await page.check('.theme-bottom input');
    assert.ok(await size()>before);
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:width===320?568:844});
      for (const id of ids) {
        await page.click('.theme-list [value='+id+']');
        await fit(id+' '+width);
        if(width===390 && id==='sakura')await shot('mobile');
      }
    }
    await page.click('.theme-bottom button');
    await second.waitForSelector('html[data-theme=ink][data-large-reading]');
    await second.close();
    assert.equal(await page.evaluate(()=>localStorage.getItem('jp-learning-v1')),state);
    assert.equal(await page.locator('.word-examples[open]').count(),1);
    await page.reload();
    assert.equal(await current(),'ink');
    assert.ok(await size()>before);
    await page.click('#theme-picker');
    await page.click('[value=indigo]');
    await page.keyboard.press('Escape');
    await page.locator('.word-examples summary').first().click();
    await shot('cards');
    for (const file of files) {
      const html = fs.readFileSync(path.join(PUBLIC_DIR,file),'utf8');
      assert.equal(html.split('assets/js/themes.js').length,2,file);
      assert.ok(html.indexOf('themes.js')<html.indexOf('rel="stylesheet"'),file);
      assert.equal(html.split('assets/css/themes.css').length,2,file);
      await go(file);
      assert.equal(await current(),'indigo',file);
      assert.equal(await page.locator('#theme-picker').count(),1,file);
      for (const width of [320,1280]) {
        await page.setViewportSize({width,height:840});
        await fit(file+' '+width);
      }
    }
    await page.evaluate(()=>localStorage.theme='invalid');
    await go('layout.html');
    assert.equal(await current(),'light');
    await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('storage disabled')}}));
    await page.reload();
    await page.click('#theme-picker');
    await page.click('[value=paper]');
    assert.equal(await current(),'paper');
    assert.match(await page.locator('.theme-dialog [role=status]').innerText(),/無法儲存/);
    assert.deepEqual(errors,[]);
    console.log(files.length+' pages, 10 palettes, contrast, 4 widths, large print, keyboard, cross-tab storage, fallback and learning state passed.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
