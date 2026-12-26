const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const {ROOT_DIR,PUBLIC_DIR}=require('../scripts/lib/paths.cjs');

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:320,height:640},reducedMotion:'reduce'});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const goto=name=>page.goto(pathToFileURL(path.join(PUBLIC_DIR,name)).href);
    await goto('daily.html');
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.getItem('jp-learning-v1'));
      state.favorites=JP_VOCABULARY.daily.daily.slice(0,160).map(x=>x.id);
      localStorage.setItem('jp-learning-v1',JSON.stringify(state));
    });
    for (const [name,prefix] of [['daily','word'],['n1-nouns','word'],['favorites','favorites'],['search','global-search'],['aizuchi','expression'],['gitaigo','expression'],['grammar-overview','guide']]) {
      await goto(name+'.html');
      if(name==='search')await page.locator('input[type=search]').first().fill('い');
      const bar=page.locator('#'+prefix+'-pagination');
      const number=bar.locator('input');
      const total=Number(await number.getAttribute('max'));
      assert.ok(total>=3,name+' '+total);
      const first=page.locator('#'+prefix+'-list > *').first();
      const original=await first.textContent();
      for(const width of [320,390,600,601,768,1280]){
        await page.setViewportSize({width,height:700});
        assert.ok(await bar.evaluate(el=>{
          const rect=el.getBoundingClientRect();
          const [prev,form,next]=Array.from(el.children,e=>e.getBoundingClientRect());
          return Math.abs(rect.bottom-innerHeight)<1 && el.scrollWidth<=innerWidth &&
            prev.right<=form.left && form.right<=next.left &&
            [...el.querySelectorAll('button,form')].every(e=>e.scrollWidth<=e.clientWidth+1);
        }),name+' '+width);
      }
      await number.fill('2');
      await number.press('Enter');
      assert.equal(await number.inputValue(),'2');
      assert.notEqual(await first.textContent(),original);
      await bar.locator('.page-last').click();
      assert.equal(await number.inputValue(),String(total));
      assert.ok(await bar.getByText('下一頁').isDisabled());
      assert.ok((await first.boundingBox()).y<700);
      for(const invalid of ['0','','1.5',String(total+1)]){
        await number.fill(invalid);
        assert.equal(await number.evaluate(x=>x.checkValidity()),false);
        await number.press('Enter');
        assert.ok(await bar.getByText('下一頁').isDisabled());
      }
      await number.press('Escape');
      assert.equal(await number.inputValue(),String(total));
      await number.fill('1');
      await bar.getByText('跳頁').click();
      assert.equal(await first.textContent(),original);
      await bar.getByText('下一頁').click();
      await bar.getByText('上一頁').click();
      assert.equal(await number.inputValue(),'1');
      if(name==='daily'){
        await bar.locator('.page-last').click();
        await page.fill('#search','不存在的搜尋詞xyz');
        assert.equal(await number.inputValue(),'1');
        assert.ok(await number.isDisabled());
      }
    }
    await page.setViewportSize({width:320,height:640});
    await page.goto(pathToFileURL(path.join(ROOT_DIR,'docs/spoken/index.html')).href);
    await page.fill('#number','100');
    await page.press('#number','Enter');
    assert.equal(await page.locator('#list td').first().textContent(),'2476');
    await page.click('#last');
    assert.equal(await page.locator('#list tr:last-child td').first().textContent(),'9808');
    await page.selectOption('#scope','priority');
    assert.equal(await page.inputValue('#number'),'1');
    assert.equal(await page.getAttribute('#number','max'),'14');
    assert.deepEqual(errors,[]);
    console.log('Jump controls passed on seven study pages and the report, including bounds and filter resets.');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
