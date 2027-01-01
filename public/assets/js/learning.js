(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const pageJumpButtons = '<button type="button" data-page-scroll="top">回到頂部</button><button type="button" data-page-scroll="bottom">到底部</button>';
  // One-based page numbers for all lists. Keep existing control IDs for keyboard focus.
  function renderPagination(prefix, current, pages, changePage) {
    const bar = $(prefix + '-pagination');
    const suffix = prefix === 'word' ? '-page' : '';
    const prev = prefix + '-prev' + suffix;
    const next = prefix + '-next' + suffix;
    bar.innerHTML = `<button id="${prev}" ${current===1?'disabled':''}>上一頁</button>
      <form class="page-jump">
        <input aria-label="頁碼，共 ${pages} 頁" type="number" inputmode="numeric" enterkeyhint="go"
          min="1" max="${pages}" value="${current}" required ${pages===1?'disabled':''}>
        <span>/</span>
        <button type="button" class="page-last" title="跳到最後一頁" aria-label="跳到最後一頁，第 ${pages} 頁" ${current===pages?'disabled':''}>${pages}</button>
        <button type="submit" ${pages===1?'disabled':''}>跳頁</button>
      </form>
      <button id="${next}" ${current===pages?'disabled':''}>下一頁</button>${pageJumpButtons}`;
    const form = bar.querySelector('form');
    const input = form.querySelector('input');
    function go(page, focusId) {
      if (page !== current) changePage(page);
      else input.value = current;
      $(prefix + '-count').scrollIntoView({block:'start'});
      const target = focusId && $(focusId);
      (target && !target.disabled ? target : bar.querySelector('[type=submit]')).focus({preventScroll:true});
    }
    input.onfocus = () => input.select();
    input.onkeydown = event => {
      if (event.key === 'Escape') { input.value = current; input.blur(); }
    };
    form.onsubmit = event => {
      event.preventDefault();
      go(input.valueAsNumber);
    };
    form.querySelector('.page-last').onclick = () => go(pages);
    $(prev).onclick = () => go(current - 1, prev);
    $(next).onclick = () => go(current + 1, next);
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('.frozen-pagination [data-page-scroll]');
    if (!button) return;
    window.scrollTo({top:button.dataset.pageScroll === 'top' ? 0 : document.documentElement.scrollHeight,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  });
  const levelName = key => key==='daily' ? '生活單字' : key.toUpperCase();
  const labels = { daily:'生活單字', nouns: '名詞', verbs: '動詞', adjectives: '形容詞', i_adjectives: 'い形容詞', na_adjectives: 'な形容詞', others: '其餘詞性' };
  const categoriesFor = level => Object.keys(window.JP_VOCABULARY[level] || {});
  const page = document.body.dataset.page || 'home';
  const level = ['n1','n2','n3','n4','n5','daily'].includes(document.body.dataset.level) ? document.body.dataset.level : 'n3';
  const category = document.body.dataset.category;
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let persistent = true;
  let state = { favorites: [], answers: {}, sessions: {} };
  try {
    const saved = JSON.parse(localStorage.getItem('jp-learning-v1') || 'null');
    if (saved && Array.isArray(saved.favorites) && saved.answers && typeof saved.answers === 'object' && saved.sessions && typeof saved.sessions === 'object') state = saved;
  } catch { persistent = false; }
  function save() {
    try { localStorage.setItem('jp-learning-v1', JSON.stringify(state)); }
    catch { persistent = false; }
    if (!persistent && $('storage-note')) $('storage-note').textContent = '瀏覽器未開放儲存空間，本次進度只能保留到離開頁面。';
  }
  const migration = window.JP_VOCABULARY_MIGRATION || {};
  state.favorites = [...new Set(state.favorites.map(id => migration[id] || id))];
  let currentRecording = null;
  let playbackRequest=0;
  const loadingPacks=new Map();
  function dailyClip([pack,track]) {
    const clips=window.JP_DAILY_CLIPS;
    const get=()=> 'data:audio/mpeg;base64,'+clips[pack][track];
    if(clips[pack]) return Promise.resolve(get());
    if(!loadingPacks.has(pack)){
      const script=document.createElement('script');
      script.src=window.JP_DAILY_PACKS[pack];
      loadingPacks.set(pack,new Promise((resolve,reject)=>{
        script.onload=()=>clips[pack]?resolve():reject(Error('Missing audio pack'));
        script.onerror=reject;
        document.head.append(script);
      }).finally(()=>{
        script.remove();
        loadingPacks.delete(pack);
        // Keep recently played packs without retaining the whole audio library.
        for (const key of Object.keys(clips).filter(k=>Number(k)!==pack).slice(0,-3)) delete clips[key];
      }));
    }
    return loadingPacks.get(pack).then(get);
  }
  function playRecording(src) {
    const request=++playbackRequest;
    if(Array.isArray(src)){
      currentRecording?.pause();
      window.speechSynthesis?.cancel();
      $('audio-note').textContent='載入音檔中…';
      dailyClip(src).then(url=>{
        if(request===playbackRequest) playRecording(url);
      }).catch(()=>{
        if(request===playbackRequest) $('audio-note').textContent='音檔載入失敗，請再試一次。';
      });
      return;
    }
    window.speechSynthesis?.cancel();
    currentRecording?.pause();
    const recording = new Audio(src);
    currentRecording = recording;
    $('audio-note').textContent = '';
    recording.play().catch(() => {
      if (currentRecording === recording) $('audio-note').textContent = '音檔暫時無法播放，請重新整理後再試。';
    });
  }
  function speak(text) {
    playbackRequest++;
    currentRecording?.pause();
    currentRecording = null;
    if (!('speechSynthesis' in window)) { $('audio-note').textContent = '此瀏覽器不支援語音朗讀。'; return; }
    $('audio-note').textContent = '';
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = window.speechSynthesis.getVoices().find(voice => /^ja(?:-|_)/i.test(voice.lang));
    if (voice) utterance.voice = voice;
    utterance.lang = 'ja-JP'; utterance.rate = .85;
    utterance.onerror = event => { if (!['canceled','interrupted'].includes(event.error)) $('audio-note').textContent = '無法播放日文語音，請確認裝置有可用的日文語音。'; };
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(utterance);
  }
  function speakWord(word) {
    const recording=window.JP_WORD_AUDIO?.levels[word.sourceLevel?.toLowerCase()||word.level||level]?.[word.id]||window.JP_WORD_AUDIO?.retired[word.id];
    if(recording)playRecording(recording);else speak(word.reading);
  }
  const allGrammar = Object.values(window.JP_GRAMMAR).flat();
  document.body.innerHTML = `<a class="skip" href="#main">跳到主要內容</a><header class="site-header"><div class="header-inner"><a class="brand" href="layout.html">日語練習室<small>JAPANESE STUDY / N1 – N5</small></a><nav class="nav-links" aria-label="主要導覽"><a href="layout.html" ${page==='home'?'aria-current="page"':''}>學習總覽</a><a href="n3-nouns.html" ${page==='vocabulary'?'aria-current="page"':''}>詞彙練習</a><a href="grammar.html" ${page==='grammar'?'aria-current="page"':''}>文法題庫</a><a href="grammar-overview.html" ${page==='grammar-overview'?'aria-current="page"':''}>文法彙整</a><button id="theme" aria-label="切換深淺主題">切換主題</button></nav></div></header><p id="audio-note" class="audio-note" role="status"></p><main id="main" class="page"></main><footer class="footer">每天一點，讓日文成為日常。<br>學習教材；分級為學習參考，非官方 JLPT 試題。<a href="sources.html">N1～N5 詞彙來源與核對紀錄</a><p id="storage-note" role="status"></p></footer>`;
  if(window.JP_WORD_AUDIO||window.JP_EXAMPLE_AUDIO||window.JP_GRAMMAR_AUDIO)document.querySelector('.footer').insertAdjacentHTML('beforeend','<p class="example-audio-credit">單字與例句合成語音：VOICEVOX:四国めたん · 自然會話語速。<a href="https://www.zunko.jp/con_ongen_kiyaku.html" target="_blank" rel="noopener">聲庫使用條款</a></p>');
  save();
  function stats(bank) {
    const done = bank.filter(q => state.answers[q.id]);
    return { done: done.length, correct: done.filter(q => state.answers[q.id].correct).length, wrong: done.filter(q => !state.answers[q.id].correct).length };
  }
  function home() {
    const total = stats(allGrammar);
    $('main').innerHTML = `<section class="hero"><div><p class="eyebrow">YOUR DAILY JAPANESE PRACTICE</p><h1>一步一步，把日文練熟。</h1><p class="subtitle">從詞彙到句型，依照自己的步調練習。選擇等級開始，或回到錯題，把不熟悉的地方再練一次。</p><div class="daily-invite"><a class="button" href="sleep.html">☾ 睡眠聽力</a><a class="button primary" href="daily.html">生活單字 · 4,320 詞</a><span>新增 1,320 詞，涵蓋市場料理、日本文化、穿搭與同音異義詞</span></div><div class="stats"><div class="stat"><strong>${allGrammar.length}</strong><span>文法情境題</span></div><div class="stat"><strong>${Object.values(window.JP_VOCABULARY).flatMap(categories=>Object.values(categories)).reduce((total,bank)=>total+bank.length,0)}</strong><span>詞彙條目</span></div><div class="stat"><strong>${total.done}</strong><span>已練文法題</span></div><div class="stat"><strong>${total.wrong}</strong><span>待複習錯題</span></div></div></div><div class="hero-mark" lang="ja" aria-hidden="true">学</div></section><div class="section-head"><h2>選擇學習等級</h2><span class="muted">基礎 → 進階</span></div><div class="grid">${['n5','n4','n3','n2','n1'].map(l=>`<section class="card"><span class="tag">${l==='n5'?'建立基礎':l==='n4'?'累積實力':l==='n3'?'活用表達':l==='n2'?'精進表達':'掌握語感'}</span><h2>${l.toUpperCase()}</h2><p class="muted">${l==='n5'?'掌握基礎詞彙、助詞與日常句型':l==='n4'?'累積常用詞彙、動詞變化與複句':l==='n3'?'活用詞彙辨析、推論與進階句型':l==='n2'?'精進詞彙運用、論述與書面表達':'辨析細微語意、語氣與慣用表達'}</p><div class="links">${`<a class="button" href="listening.html?level=${l}">聽力測驗 · 1,000 題</a><a class="button primary" href="grammar.html?level=${l}">文法練習 · ${window.JP_GRAMMAR[l].length} 題</a><a class="button" href="grammar-overview.html?level=${l}">文法彙整 · 句型與例句</a>${['n3','n4','n5'].includes(l)?`<a class="button" href="${l}.html">動詞變化與情境測驗</a>`:`<a class="button" href="${l}-verbs.html">動詞讀音與詞義測驗</a>`}`}${categoriesFor(l).map(c=>{const t=labels[c];return `<a class="button" href="${l}-${c}.html">${t} · ${window.JP_VOCABULARY[l][c].length} 詞</a>`;}).join('')}</div></section>`).join('')}</div><section class="panel" style="margin-top:24px"><h2>共用學習資源</h2><p>查看 N1～N5 詞彙的來源、JMdict 核對紀錄及各級實際收錄數量。</p><a class="button" href="sources.html">查看來源與實際詞量</a><h2>練習方式</h2><p>詞彙頁可搜尋、收藏、練讀音或中文。文法以 10 題、20 題或全題練習；答題後顯示解析，錯題可另外重練。</p><p class="muted">完成狀態、收藏與未完成的文法練習保存在此瀏覽器；切換頁面後仍可繼續。文法統計以每題最近一次作答為準。</p></section>`;
  }
  function conversation() {
    const kind = document.body.dataset.category === 'gitaigo' ? 'gitaigo' : 'aizuchi';
    const isAizuchi = kind === 'aizuchi';
    const title = isAizuchi ? '相づち · 常用回應 100 句' : '擬態語 · 常用詞彙與例句 100 組';
    const bank = window.JP_CONVERSATION[kind];
    const tags = [...new Set(bank.map(w => w.tag))];
    $('main').innerHTML = `<p class="eyebrow">DAILY CONVERSATION / ${kind.toUpperCase()}</p><h1>${title}</h1><p class="subtitle">${isAizuchi ? '從簡短接話到同理回應，練習自然地聽與回應。每句附讀音、繁體中文、禮貌程度與對話。' : '用日文描述心情、觸感與動作。每個詞附繁體中文、使用提示與一個完整例句。'}</p><nav class="inline-nav" aria-label="日常會話分類"><a href="aizuchi.html" ${isAizuchi ? 'aria-current="page"' : ''}>相づち · 100 句</a><a href="gitaigo.html" ${!isAizuchi ? 'aria-current="page"' : ''}>擬態語 · 100 組</a></nav><details class="source-note"><summary>排序方式、收錄範圍與參考資料</summary><p>依日常常見程度與學習實用性，由常用到情境限定估排。編號是本專案的學習順序，並非經語料庫統計的精確頻率榜；場合、年齡及人際關係都會影響實際使用頻率。</p><p>${isAizuchi ? '收錄短相づち及延伸接話、共鳴、追問與保留意見的回應，包含禮貌／隨意變體，並非 100 個獨立詞根。傾聽時的「はい」「うん」不一定表示同意。隨意語用於熟人；對長輩與工作場合優先選禮貌表達。' : '採廣義擬態表達，含擬情語、擬容語及部分常用樣態副詞。兼有擬音義的詞依本頁例句取狀態、感受或動作義；不以動物叫聲、純物音湊數。'}</p><p>中文說明、排序及例句為專案編寫；參考資料用於概念與延伸學習，未逐項外部審定。</p><ul><li><a href="https://www.hituzi.co.jp/hituzibooks/img/1147cyukyukarano_sample.pdf">ひつじ書房：日本語の会話の特徴（相づち與終助詞）</a></li><li><a href="https://www2.ninjal.ac.jp/Onomatope/column/nihongo_1.html">國立國語研究所：擬音語・擬態語的分類</a></li><li><a href="https://www2.ninjal.ac.jp/Onomatope/50_on.html">國立國語研究所：擬音語・擬態語索引</a></li><li><a href="https://www.hikidasu.jpf.go.jp/jp/corner/onomatopoeia/01/">國際交流基金：気持ちが伝わるオノマトペ</a></li></ul></details><div class="toolbar"><label class="grow">搜尋表達或例句<input id="expression-search" type="search" placeholder="日文、讀音、中文、例句或編號"></label><label>${isAizuchi ? '禮貌程度' : '表達類型'}<select id="expression-tag"><option value="all">全部</option>${tags.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select></label><label>每頁顯示<select id="expression-size"><option value="20">20 筆</option><option value="50">50 筆</option><option value="100">全部 100 筆</option></select></label></div><p id="expression-count" role="status"></p><div id="expression-list" class="guide-grid"></div><nav id="expression-pagination" class="actions frozen-pagination" aria-label="表達清單分頁"></nav>`;
    if (isAizuchi && window.JP_AIZUCHI_AUDIO) $('expression-count').insertAdjacentHTML('beforebegin',`<p class="muted expression-audio-credit">合成語音：${esc(window.JP_AIZUCHI_AUDIO.credit)}。使用模型原生語調。<a href="https://www.zunko.jp/con_ongen_kiyaku.html" target="_blank" rel="noopener">四国めたん條款</a> · <a href="https://www.virvoxproject.com/voicevoxの利用規約" target="_blank" rel="noopener">青山龍星條款</a> · <a href="https://hub.aivis-project.com/aivm-models/a59cb814-0083-4369-8542-f51a29e72af7" target="_blank" rel="noopener">まお模型與授權</a></p>`);
    let pageIndex = 0;
    const normalize = text => String(text).normalize('NFKC').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0)-0x60)).toLowerCase();
    function draw() {
      const term = normalize($('expression-search').value.trim());
      const tag = $('expression-tag').value;
      const filtered = bank.filter(w => (tag === 'all' || w.tag === tag) && [w.rank,w.word,w.reading,w.meaning,w.note,w.example,w.translation].some(v => normalize(v).includes(term)));
      const size = Number($('expression-size').value);
      const pages = Math.max(1, Math.ceil(filtered.length / size));
      pageIndex = Math.min(pageIndex, pages-1);
      $('expression-count').textContent = `符合 ${filtered.length} / ${bank.length} 筆 · 依常用順序 · 第 ${pageIndex+1} / ${pages} 頁（保留原編號）`;
      $('expression-list').innerHTML = filtered.length ? filtered.slice(pageIndex*size, (pageIndex+1)*size).map(w => `<article class="panel guide-card expression-card"><span class="tag">#${String(w.rank).padStart(3,'0')} · ${esc(w.tag)}</span><h2 lang="ja">${esc(w.word)}</h2>${w.reading !== w.word ? `<p class="muted" lang="ja">${esc(w.reading)}</p>` : ''}<p><strong>${esc(w.meaning)}</strong></p><p class="muted">${esc(w.note)}</p>${isAizuchi && window.JP_AIZUCHI_AUDIO?.entries[w.id]?`<p class="muted expression-prosody">情境：${esc(window.JP_AIZUCHI_AUDIO.entries[w.id].intent)}</p>`:''}<div class="guide-example"><p lang="ja">${esc(w.example)}</p><p>${esc(w.translation)}</p></div><div class="actions"><button data-expression="${w.id}" data-part="word" aria-label="朗讀表達 ${esc(w.word)}">朗讀表達</button><button data-expression="${w.id}" data-part="example" aria-label="朗讀例句 ${esc(w.word)}">${isAizuchi ? '朗讀對話' : '朗讀例句'}</button></div></article>`).join('') : '<p class="empty">沒有符合的內容，請更換關鍵字或選擇全部類型。</p>';
      renderPagination('expression', pageIndex + 1, pages, page => {
        pageIndex = page - 1;
        draw();
      });
    }
    for (const id of ['expression-search','expression-tag','expression-size']) $(id).addEventListener(id==='expression-search'?'input':'change', () => {pageIndex=0; draw();});
    $('expression-list').onclick = e => {
      const b = e.target.closest('[data-expression]');
      if (!b) return;
      const w = bank.find(w => w.id === b.dataset.expression);
      if (!w) return;
      const recording = isAizuchi ? window.JP_AIZUCHI_AUDIO?.entries[w.id]?.[b.dataset.part] : window.JP_WORD_AUDIO?.gitaigo[w.id]?.[b.dataset.part];
      if (recording) playRecording(recording);
      else speak(b.dataset.part === 'word' ? w.reading : w.example.replace(/[AB]：/g,''));
    };
    draw();
  }
  function readingExamples(example) { return example?.variants || (example ? [example,...(example.usageExamples||[])] : []); }
  function exampleMarkup(word, exampleLevel = level) {
    const example = window.JP_VOCABULARY_EXAMPLES?.[exampleLevel]?.[word.id];
    if (!example) return '';
    const variants=readingExamples(example);
    const title=word.topic?'生活例句與翻譯':example.variants?`例句與動詞變化 · ${variants.length} 種用法`:word.category==='nouns'?'詳細解釋與例句':'用法解說與案例';
    const explanation=example.explanation?`<section class="word-explanation"><h3>${word.category==='nouns'?'詳細解釋':'用法說明'}</h3><p>${esc(example.explanation)}</p></section>`:'';
    return `<details class="word-examples"><summary>${title}<span class="example-toggle-hint example-toggle-open">點擊展開</span><span class="example-toggle-hint example-toggle-close">點擊收合</span></summary><div class="word-examples-content">${explanation}${variants.map((item,index)=>singleExampleMarkup(word,item,index)).join('')}</div></details>`;
  }
  function singleExampleMarkup(word,example,index) {
    const position = example.sentence.indexOf(example.surface);
    const highlighted = position < 0 ? esc(example.sentence) : esc(example.sentence.slice(0,position)) + '<mark>' + esc(example.surface) + '</mark>' + esc(example.sentence.slice(position+example.surface.length));
    const source = example.source;
    const author = name => !name || name==='\\N' ? '未署名貢獻者' : esc(name);
    const credit = source ? `<details class="example-source"><summary>例句來源 · Tatoeba</summary><p><a href="https://tatoeba.org/en/sentences/show/${source.jaId}" target="_blank" rel="noopener">日文 #${source.jaId}</a> · ${author(source.jaAuthor)}<br><a href="https://tatoeba.org/en/sentences/show/${source.zhId}" target="_blank" rel="noopener">中文 #${source.zhId}</a> · ${author(source.zhAuthor)}</p><p>中文已轉為繁體。${source.pivotId ? `本組經<a href="https://tatoeba.org/en/sentences/show/${source.pivotId}" target="_blank" rel="noopener">共通譯文</a>配對。` : '日中原句有直接翻譯連結。'} <a href="https://creativecommons.org/licenses/by/2.0/fr/" target="_blank" rel="noopener">CC BY 2.0 FR</a></p></details>` : '';
    return `<section class="word-example" data-example-kind="${example.kind||'common'}" aria-label="${esc(word.word)}的${example.label||'例句'}"><h3>${example.label||'例句'}</h3>${example.form?`<p class="example-form" lang="ja">${esc(example.form)} <span class="muted">（${esc(example.reading)}）</span></p>`:''}<p lang="ja" class="example-sentence">${highlighted}</p><p class="muted example-translation">${esc(example.translation)}</p>${example.note?`<p class="muted example-note">${esc(example.note)}</p>`:''}<button data-example-speak="${word.id}" data-example-index="${index}" aria-label="朗讀 ${esc(word.word)}的${example.label||'例句'}">朗讀例句</button>${credit}</section>`;
  }
  function wordCardMarkup(word, metadata) {
    const wordLevel=metadata?.level||word.sourceLevel?.toLowerCase()||level;
    const tag=word.topic ? '生活單字 · '+word.topic : metadata?`${wordLevel.toUpperCase()} · ${metadata.showCategory?labels[metadata.category]:word.pos}${metadata.retired?' · 舊版收藏':''}`:word.pos;
    return `<article class="word-card" data-word-id="${esc(word.id)}"><span class="tag">${esc(tag)}</span><h2 lang="ja">${esc(word.word)}</h2><p class="muted" lang="ja">${esc(word.reading)}</p><p>${esc(word.meaning)}</p><div class="word-actions"><button class="favorite" data-favorite="${esc(word.id)}" aria-pressed="${state.favorites.includes(word.id)}">${state.favorites.includes(word.id)?'★ 已收藏':'☆ 收藏'}<span class="sr-label" hidden>${esc(word.word)}</span></button><button data-speak="${esc(word.id)}" aria-label="朗讀 ${esc(word.word)}">朗讀</button></div>${metadata?.retired?'':exampleMarkup(word,wordLevel)}</article>`;
  }
  function vocabularySearch() {
    const levels=['n5','n4','n3','n2','n1','daily'];
    const categories=['nouns','verbs','i_adjectives','na_adjectives','others','daily'];
    const normalize=normalizeSearch;
    const entries=levels.flatMap(l=>categories.flatMap(c=>(window.JP_VOCABULARY[l]?.[c]||[]).map(word=>{
      const fields=[word.word,word.reading,word.meaning,word.topic||word.pos,word.collection||"",labels[c],l,...(word.oldSpellings||[]),...(word.aliases||[]).flatMap(a=>[a.word,a.reading])].map(normalize);
      return {word,level:l,category:c,showCategory:true,fields,text:fields.join(' ')};
    })));
    const byId=new Map(entries.map(entry=>[entry.word.id,entry]));
    let pageIndex=0;
    const pageSize=50;
    $('main').innerHTML=`<p class="eyebrow">VOCABULARY SEARCH / N5 – N1 + DAILY</p><h1>全詞彙搜尋</h1><p class="subtitle">搜尋 N5～N1 與生活單字，支援日文、假名、繁中釋義、異寫及主題。</p><form id="global-search-form" class="toolbar global-search-form" role="search"><label class="grow" for="global-search">搜尋關鍵字<input id="global-search" type="search" maxlength="200" placeholder="例如：食べる、たべる、吃" autocomplete="off" enterkeyhint="search" aria-describedby="global-search-help"></label><button type="submit" class="primary">搜尋</button></form><p id="global-search-help" class="muted">支援平假名／片假名及全形／半形；多個關鍵字以空白分隔，結果須同時符合。</p><p id="global-search-count" role="status" tabindex="-1"></p><div id="global-search-list" class="word-grid"></div><nav id="global-search-pagination" class="actions frozen-pagination" aria-label="搜尋結果分頁" hidden></nav>`;
    const input=$('global-search');
    input.value=(new URL(location.href).searchParams.get('q')||'').slice(0,200);
    function draw() {
      const query=normalize(input.value),terms=query.split(/\s+/).filter(Boolean);
      const score=entry=>entry.fields.some(field=>field===query)?0:entry.fields.some(field=>field.startsWith(query))?1:2;
      const found=terms.length?entries.filter(entry=>terms.every(term=>entry.text.includes(term))).sort((a,b)=>score(a)-score(b)):[];
      const pages=Math.max(1,Math.ceil(found.length/pageSize));pageIndex=Math.min(pageIndex,pages-1);
      $('global-search-count').textContent=terms.length?`找到 ${found.length} 筆詞彙 · 第 ${pageIndex+1} / ${pages} 頁`:`可搜尋 ${entries.length} 筆詞彙 · 請輸入關鍵字`;
      $('global-search-list').innerHTML=found.length?found.slice(pageIndex*pageSize,(pageIndex+1)*pageSize).map(entry=>wordCardMarkup(entry.word,entry)).join(''):`<p class="empty">${terms.length?'沒有符合的詞彙，請換個關鍵字試試。':'輸入日文、假名或中文，開始搜尋全部等級的詞彙。'}</p>`;
      $('global-search-pagination').hidden=!found.length;
      renderPagination('global-search', pageIndex + 1, pages, page => {
        pageIndex = page - 1;
        draw();
      });
    }
    function search() {
      pageIndex=0;
      const url=new URL(location.href);
      if(input.value.trim())url.searchParams.set('q',input.value.trim());else url.searchParams.delete('q');
      history.replaceState(null,'',url);
      draw();
    }
    input.oninput=search;
    $('global-search-form').onsubmit=event=>{event.preventDefault();search();};
    $('global-search-list').onclick=event=>{
      const button=event.target.closest('button');if(!button)return;
      const entry=byId.get(button.dataset.favorite||button.dataset.speak||button.dataset.exampleSpeak);if(!entry)return;
      if(button.dataset.favorite){
        const id=entry.word.id;
        state.favorites=state.favorites.includes(id)?state.favorites.filter(saved=>saved!==id):[...state.favorites,id];save();
        button.setAttribute('aria-pressed',String(state.favorites.includes(id)));
        button.innerHTML=`${state.favorites.includes(id)?'★ 已收藏':'☆ 收藏'}<span class="sr-label" hidden>${esc(entry.word.word)}</span>`;
      } else if(button.dataset.speak)speakWord(entry.word);
      else if(button.dataset.exampleSpeak){
        const index=Number(button.dataset.exampleIndex),example=readingExamples(window.JP_VOCABULARY_EXAMPLES?.[entry.level]?.[entry.word.id])[index],recording=window.JP_EXAMPLE_AUDIO?.[entry.level]?.[entry.word.id]?.[index];
        if(recording)playRecording(recording);else if(example)speak(example.sentence);
      }
    };
    window.addEventListener('storage',event=>{
      if(event.key!==null&&event.key!=='jp-learning-v1')return;
      try {
        const saved=JSON.parse(localStorage.getItem('jp-learning-v1')||'null');
        if(!saved)state={favorites:[],answers:{},sessions:{}};
        else if(Array.isArray(saved.favorites)&&saved.answers&&saved.sessions)state={...saved,favorites:[...new Set(saved.favorites.map(id=>migration[id]||id))]};
        else return;
        document.querySelectorAll('#global-search-list [data-favorite]').forEach(button=>{
          const word=byId.get(button.dataset.favorite).word,selected=state.favorites.includes(word.id);
          button.setAttribute('aria-pressed',String(selected));button.innerHTML=`${selected?'★ 已收藏':'☆ 收藏'}<span class="sr-label" hidden>${esc(word.word)}</span>`;
        });
      } catch {}
    });
    draw();
  }
  function favorites() {
    const levels=['n5','n4','n3','n2','n1','daily'];
    const categories=['nouns','verbs','i_adjectives','na_adjectives','others','daily'];
    const retiredCategory=word=>word.pos.includes('い形容詞')?'i_adjectives':word.pos.includes('な形容詞')?'na_adjectives':word.pos.startsWith('名詞')?'nouns':'others';
    const entries=levels.flatMap(l=>[
      ...categories.flatMap(c=>(window.JP_VOCABULARY[l]?.[c]||[]).map(word=>({word,level:l,category:c,retired:false}))),
      ...(window.JP_RETIRED_VOCABULARY||[]).filter(w=>w.level===l).map(word=>({word,level:l,category:retiredCategory(word),retired:true}))
    ]);
    const byId=new Map(entries.map(e=>[e.word.id,e]));
    let selectedLevel='all',selectedCategory='all',pageIndex=0;
    const pageSize=50;
    $('main').innerHTML=`<p class="eyebrow">YOUR SAVED VOCABULARY</p><h1>已收藏單字</h1><p class="subtitle">集中查看 N5～N1 與生活單字的收藏。收藏與各詞彙頁同步，每頁顯示 50 詞。</p><section class="panel favorite-filters" aria-label="收藏篩選"><div class="favorite-filter-row" role="group" aria-label="等級篩選"><span class="favorite-filter-label">等級</span><div class="favorite-filter-options">${['all',...levels].map(l=>`<button type="button" data-favorite-level="${l}" aria-pressed="${l==='all'}">${l==='all'?'全部':levelName(l)}</button>`).join('')}</div></div><div class="favorite-filter-row" role="group" aria-label="詞性篩選"><span class="favorite-filter-label">詞性</span><div class="favorite-filter-options">${['all',...categories.filter(c=>c!=='daily')].map(c=>`<button type="button" data-favorite-category="${c}" aria-pressed="${c==='all'}">${c==='all'?'全部':labels[c]}</button>`).join('')}</div></div></section><p id="favorites-count" role="status" tabindex="-1"></p><div id="favorites-list" class="word-grid"></div><nav id="favorites-pagination" class="actions frozen-pagination" aria-label="收藏清單分頁"></nav>`;
    document.querySelector('.favorite-filters').insertAdjacentHTML('beforebegin', `<section class="panel favorite-backup" aria-labelledby="favorites-backup-title"><h2 id="favorites-backup-title">收藏備份</h2><p>匯出全部等級的收藏，檔名與內容皆含 UTC 時間。可將檔案傳到其他裝置後匯入。</p><p class="muted">匯入只會合併新增，不會取消既有收藏，也不會變更練習紀錄。</p><div class="actions"><button type="button" id="favorites-export">匯出收藏</button><button type="button" id="favorites-import">匯入收藏</button><input type="file" id="favorites-import-file" accept=".msgpack,.mpk,application/msgpack,application/x-msgpack" hidden></div><p id="favorites-transfer-status" role="status" aria-live="polite"></p></section>`);
    const transfer=window.JP_FAVORITES_TRANSFER;
    const transferStatus=$('favorites-transfer-status');
    function latestSavedState() {
      const raw=localStorage.getItem('jp-learning-v1');
      if (!raw) return state;
      const saved=JSON.parse(raw);
      if (!saved || !Array.isArray(saved.favorites) || saved.favorites.some(id=>typeof id!=='string') || !saved.answers || !saved.sessions) throw new Error('現有收藏紀錄無法讀取，請先重新整理頁面。');
      return saved;
    }
    $('favorites-export').onclick=()=>{
      try {
        let latest=state;
        try { latest=latestSavedState(); } catch { /* In-memory favorites can still be rescued if browser storage is unavailable. */ }
        const ids=[...new Set([...latest.favorites,...state.favorites].map(id=>migration[id]||id))];
        const now=new Date(), bytes=transfer.encode(ids,now);
        const url=URL.createObjectURL(new Blob([bytes],{type:'application/msgpack'}));
        const link=document.createElement('a');link.href=url;link.download=transfer.filename(now);document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
        transferStatus.textContent=`已匯出 ${ids.length} 筆收藏 · ${now.toLocaleString('zh-TW')}（本機時間）`;
      } catch { transferStatus.textContent='匯出失敗，請重新整理後再試。'; }
    };
    $('favorites-import').onclick=()=>$('favorites-import-file').click();
    $('favorites-import-file').onchange=async event=>{
      const file=event.target.files[0];if(!file)return;
      $('favorites-import').disabled=true;
      try {
        if(file.size>transfer.MAX_BYTES)throw new Error('請選擇小於或等於 2 MB 的收藏備份。');
        const backup=transfer.decode(new Uint8Array(await file.arrayBuffer()));
        // Read again after file I/O to preserve changes made by another tab while importing.
        const latest=latestSavedState();
        const merged=transfer.merge([...latest.favorites,...state.favorites],backup.favorites,new Set(byId.keys()),migration);
        const next={...latest,favorites:merged.favorites};
        try { localStorage.setItem('jp-learning-v1',JSON.stringify(next)); }
        catch { throw new Error('瀏覽器無法儲存收藏，匯入未完成；請確認儲存空間與瀏覽器設定。'); }
        state=next;persistent=true;draw();
        transferStatus.textContent=`匯入完成：新增 ${merged.added} 筆收藏${merged.skipped?`，略過 ${merged.skipped} 筆無法辨識的單字`:''}，既有收藏已保留。備份時間：${new Date(backup.exportedAt).toLocaleString('zh-TW')}（本機時間）。`;
      } catch(error) { transferStatus.textContent=error.message||'匯入失敗，既有收藏未變更。'; }
      finally { event.target.value='';$('favorites-import').disabled=false; }
    };
    function draw() {
      const saved=new Set(state.favorites);
      const all=entries.filter(e=>saved.has(e.word.id));
      const filtered=all.filter(e=>(selectedLevel==='all'||e.level===selectedLevel)&&(selectedCategory==='all'||e.category===selectedCategory));
      const pages=Math.max(1,Math.ceil(filtered.length/pageSize));pageIndex=Math.min(pageIndex,pages-1);
      $('favorites-count').textContent=`已收藏 ${all.length} 詞 · 符合 ${filtered.length} 詞 · 第 ${pageIndex+1} / ${pages} 頁`;
      document.querySelectorAll('[data-favorite-level]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.favoriteLevel===selectedLevel)));
      document.querySelectorAll('[data-favorite-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.favoriteCategory===selectedCategory)));
      $('favorites-list').innerHTML=filtered.length?filtered.slice(pageIndex*pageSize,(pageIndex+1)*pageSize).map(e=>wordCardMarkup(e.word,e)).join(''):all.length?'<div class="empty"><p>目前篩選條件沒有收藏單字。</p><button id="favorites-reset">顯示全部收藏</button></div>':'<div class="empty"><p>還沒有收藏單字。到詞彙頁點擊「☆ 收藏」，就會出現在這裡。</p><a class="button" href="n5-nouns.html">前往詞彙頁</a></div>';
      $('favorites-pagination').hidden=!filtered.length;
      renderPagination('favorites', pageIndex + 1, pages, page => {
        pageIndex = page - 1;
        draw();
      });
      if($('favorites-reset'))$('favorites-reset').onclick=()=>{selectedCategory='all';document.querySelector('[data-favorite-level="all"]').click();};
    }
    document.querySelector('.favorite-filters').onclick=event=>{
      const button=event.target.closest('button');if(!button)return;
      if(button.dataset.favoriteLevel) {
        selectedLevel=button.dataset.favoriteLevel;
        if(selectedLevel==='daily') selectedCategory='all';
        document.querySelectorAll('[data-favorite-category]').forEach(b=>b.disabled=selectedLevel==='daily');
      }
      if(button.dataset.favoriteCategory)selectedCategory=button.dataset.favoriteCategory;
      pageIndex=0;draw();
    };
    $('favorites-list').onclick=event=>{
      const button=event.target.closest('button');if(!button)return;
      const entry=byId.get(button.dataset.favorite||button.dataset.speak||button.dataset.exampleSpeak);if(!entry)return;
      if(button.dataset.favorite){state.favorites=state.favorites.filter(id=>id!==entry.word.id);save();draw();$('favorites-count').focus({preventScroll:true});}
      else if(button.dataset.speak)speakWord(entry.word);
      else if(button.dataset.exampleSpeak){const base=window.JP_VOCABULARY_EXAMPLES?.[entry.level]?.[entry.word.id],index=Number(button.dataset.exampleIndex),example=readingExamples(base)[index],recording=window.JP_EXAMPLE_AUDIO?.[entry.level]?.[entry.word.id]?.[index];if(recording)playRecording(recording);else if(example)speak(example.sentence);}
    };
    window.addEventListener('storage',event=>{
      if(event.key!==null&&event.key!=='jp-learning-v1')return;
      try{const saved=JSON.parse(localStorage.getItem('jp-learning-v1')||'null');if(!saved){state={favorites:[],answers:{},sessions:{}};}else if(Array.isArray(saved.favorites)&&saved.answers&&saved.sessions){state=saved;state.favorites=[...new Set(saved.favorites.map(id=>migration[id]||id))];}else return;draw();}catch{}
    });
    draw();
  }
  function vocabulary() {
    const daily = level==='daily';
    const bank = category === 'adjectives' ? ['i_adjectives','na_adjectives'].flatMap(c=>window.JP_VOCABULARY[level]?.[c] || []) : window.JP_VOCABULARY[level]?.[category] || [];
    const examples = window.JP_VOCABULARY_EXAMPLES?.[level] || {};
    const topics = new Map();
    if (daily) for (const w of bank) topics.set(w.topic,(topics.get(w.topic)||0)+1);
    const groups = {
      '採買與料理':'市場與採買 蔬菜與香草 水果與堅果 魚市場與海鮮 肉蛋與豆製品 米麵與乾貨 醬料與調味 烘焙與調味 廚具與餐具 廚房與料理 刀工與烹調 餐廳與外食 餐點與小吃 飲料與甜點',
      '日本文化':'日本年節與歲時 祭典與廟會 神社與寺院 傳統藝術與工藝',
      '穿搭與和服':'和服與和裝 褲裝與裙裝 上衣與外套 內著與泳裝 剪裁與布料 服飾與配件 穿搭與美容',
      '生活與出遊':'租屋與居家 家電與清潔 購物與付款 交通與旅行 休閒與出遊 運動與健身 身體與就醫 寵物與照護 環境與動植物 自然與地理',
      '交流與學習':'日常口語 人際與感情 心情與動作 數量與時間 位置與方向 學校與進修 職場與行政 辦公與溝通 社群與網路 手機與電腦 遊戲與追星 社會與新聞',
    };
    const option = (topic,count) => `<option value="${esc(topic)}">${esc(topic)} · ${count} 詞</option>`;
    const group = (name,items) => `<optgroup label="${esc(name)}">${items.join('')}</optgroup>`;
    const collections = new Map();
    if (daily) for (const w of bank) if (w.collection) collections.set(w.collection,(collections.get(w.collection)||0)+1);
    const topicOptions = '<option value="">全部主題</option>'+group('精選詞集',Array.from(collections,([name,count])=>option(name,count)))+
      Object.entries(groups).map(([name,names])=>group(name,names.split(' ').filter(t=>topics.has(t)).map(t=>{
        const count=topics.get(t);
        topics.delete(t);
        return option(t,count);
      }))).join('')+Array.from(topics,([name,count])=>option(name,count)).join('');
    $('main').innerHTML = `<p class="eyebrow">VOCABULARY / ${level.toUpperCase()}</p><h1>${daily ? "生活單字" : level.toUpperCase()+" "+labels[category]}</h1><p class="subtitle">共 ${bank.length} 詞 · 練讀音、記詞義，透過搜尋與收藏安排自己的複習。</p><details class="source-note"><summary>收錄範圍與資料來源</summary>${daily?`<p>「同音異義」收錄 320 個經詞義比對的常用詞與實用詞，不限日劇排名。選擇「主題增補」可單獨練習新增的 1,000 個情境詞。</p><p>「高頻口語」依 <a href="https://www2.ninjal.ac.jp/conversation/cejc/cejc-wc.html">國立國語研究所『日本語日常会話コーパス』短単位語彙表・語数表 ver.2022.09</a> 雜談次數排序，同次數按 <a href="https://jiten.moe/frequency-dictionaries">Jiten 日劇字幕排名</a> 排序。讀音參考 JMdict © EDRDG。Jiten 與 JMdict 衍生資料依 <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> 授權。參考小磯花絵ほか（2022）「『日本語日常会話コーパス』の設計と特徴」。</p><p>依日常情境選詞，分主題整理，與本站分級詞彙同音但意義不同的詞另列。JLPT 沒有公布完整詞表，這裡的範圍以本站教材為準。每詞附一組日中例句，單字與例句均由 VOICEVOX 四国めたん朗讀。</p>`:`<p>依公開分級詞表與 JMdict 核對，同義異寫合併，用法不同的寫法分卡說明；各級可能重疊，非官方考試清單。<a href="sources.html">查看來源與實際詞量</a></p>${category==='verbs'&&['n3','n4','n5'].includes(level)?`<p>原分級詞表的動詞另可進入<a href="${level}.html">動詞變化與情境測驗</a>。</p>`:''}`}</details><nav class="toolbar vocabulary-navigation" aria-label="詞彙分類"><label>切換等級<select id="vocabulary-level">${['n1','n2','n3','n4','n5','daily'].map(l=>`<option value="${l}" ${l===level?'selected':''}>${levelName(l)}</option>`).join('')}</select></label><label class="grow">${daily?"切換主題":"切換詞性"}<select id="vocabulary-category">${daily?topicOptions:(category==='adjectives'?['adjectives',...categoriesFor(level)]:categoriesFor(level)).map(c=>`<option value="${c}" ${c===category?'selected':''}>${labels[c]} · ${c==='adjectives'?bank.length:window.JP_VOCABULARY[level][c].length} 詞</option>`).join('')}</select></label></nav><div class="toolbar"><label class="grow">搜尋詞彙<input id="search" type="search" placeholder="日文、假名、中文或${daily?'主題':'詞性'}"></label><label>顯示範圍<select id="scope"><option value="all">全部詞彙</option><option value="favorites">只看收藏</option></select></label><label>練習題型<select id="word-mode"><option value="reading">日文 → 假名</option><option value="meaning">日文 → 中文</option></select></label><label>每輪題數<select id="word-size"><option value="20">20 題</option><option value="50">50 題</option><option value="all">全部符合詞彙</option></select></label><button id="word-start" class="primary">練習目前詞彙</button></div><p id="word-count" role="status"></p><div id="word-list" class="word-grid"></div><nav id="word-pagination" class="actions frozen-pagination" aria-label="單字清單分頁"></nav><section id="word-practice" class="panel practice" hidden></section><section id="retired-favorites" class="panel" hidden></section>`;
    $('vocabulary-level').onchange=event=>{const next=event.target.value;if(next==="daily"){location.href="daily.html";return;}const nextCategory=categoriesFor(next).includes(category)?category:'nouns';location.href=next+'-'+nextCategory+'.html';};
    if (!daily) $('vocabulary-category').onchange=event=>{location.href=level+'-'+event.target.value+'.html';};
    function drawRetired() {
      const retired = (window.JP_RETIRED_VOCABULARY || []).filter(w=>w.level===level && state.favorites.includes(w.id));
      const panel=$('retired-favorites'); panel.hidden=!retired.length;
      panel.innerHTML='<h2>保留的舊版收藏</h2><p>以下詞彙無法對應本級新版來源，因此不列入核對題庫與測驗；原收藏仍保留，可繼續查看或移除。</p>'+retired.map(w=>`<article><p lang="ja">${esc(w.word)}（${esc(w.reading)}）</p><p>${esc(w.meaning)}</p><div class="actions"><button data-old-speak="${w.id}">朗讀舊收藏</button><button data-old-remove="${w.id}">移除舊收藏</button></div></article>`).join('');
      panel.onclick=event=>{const b=event.target.closest('button');if(!b)return;const w=retired.find(w=>w.id===(b.dataset.oldSpeak||b.dataset.oldRemove));if(!w)return;if(b.dataset.oldSpeak)speakWord(w);else{state.favorites=state.favorites.filter(id=>id!==w.id);save();drawRetired();}};
    }
    drawRetired();
    let filtered = [], session = null, pageIndex = 0;
    const pageSize = 60;
    function draw() {
      const term = normalizeSearch($('search').value);
      const topic = daily && $('vocabulary-category').value;
      filtered = bank.filter(w => (!topic || w.topic===topic || w.collection===topic) && ($('scope').value !== 'favorites' || state.favorites.includes(w.id)) && [w.word,w.reading,w.meaning,w.topic||w.pos,w.collection||"",...(w.oldSpellings||[]),...(w.aliases||[]).flatMap(a=>[a.word,a.reading])].some(t=>normalizeSearch(t).includes(term)));
      const pages = Math.max(1,Math.ceil(filtered.length/pageSize));
      pageIndex=Math.min(pageIndex,pages-1);
      $('word-count').textContent = `符合 ${filtered.length} / ${bank.length} 詞 · 第 ${pageIndex+1} / ${pages} 頁`;
      renderPagination('word', pageIndex + 1, pages, page => {
        pageIndex = page - 1;
        draw();
      });
      $('word-start').disabled = !filtered.length;
      $('word-list').innerHTML = filtered.length ? filtered.slice(pageIndex*pageSize,(pageIndex+1)*pageSize).map(w=>wordCardMarkup(w)).join('') : '<p class="empty">沒有符合條件的詞彙，試試其他搜尋字或切回全部。</p>';
    }
    const exampleCount = bank.filter(w=>examples[w.id]).length;
    if (exampleCount) {
      const note = document.createElement('p');
      note.className = 'muted vocabulary-example-note';
      note.textContent = `例句已收錄 ${exampleCount} / ${bank.length} 詞，預設收合，點擊即可展開中文翻譯與朗讀。${category==='verbs'?'每個動詞附原型、て形與常用用法三組例句。':''}${daily?'':'外部例句可另外展開查看來源。'}`;
      $('main').querySelector('.source-note').insertAdjacentElement('beforebegin',note);
    }
    $('word-list').onclick = event => {
      const button = event.target.closest('button'); if (!button) return;
      const id = button.dataset.favorite || button.dataset.speak || button.dataset.exampleSpeak;
      const word = bank.find(w=>w.id===id); if (!word) return;
      if (button.dataset.exampleSpeak) { const base = examples[word.id]; const index=Number(button.dataset.exampleIndex); const example=readingExamples(base)[index]; const recording=window.JP_EXAMPLE_AUDIO?.[level]?.[word.id]?.[index]; if(recording)playRecording(recording);else if (example) speak(example.sentence); }
      else if (button.dataset.speak) speakWord(word);
      else { state.favorites = state.favorites.includes(id) ? state.favorites.filter(x=>x!==id) : [...state.favorites,id]; save(); draw(); const replacement = document.querySelector(`[data-favorite="${id}"]`); if (replacement) replacement.focus(); }
    };
    function stop() { session = null; $('word-practice').hidden = true; $('word-list').hidden = false; $('word-pagination').hidden = false; $('word-start').focus(); }
    $('search').oninput = () => { if (session) stop(); pageIndex=0; draw(); };
    $('scope').onchange = () => { if (session) stop(); pageIndex=0; draw(); };
    if (daily) {
      $('vocabulary-category').onchange = $('scope').onchange;
      $('word-mode').value = 'meaning';
    }
    $('word-mode').onchange = () => { if (session) stop(); };
    $('word-start').onclick = () => { session = { items: shuffle(filtered).slice(0,$('word-size').value==='all'?filtered.length:Number($('word-size').value)), index:0, correct:0, mode:$('word-mode').value }; $('word-list').hidden = true; $('word-pagination').hidden = true; $('word-practice').hidden = false; wordQuestion(); };
    function wordQuestion() {
      const panel = $('word-practice');
      if (session.index === session.items.length) { panel.innerHTML = `<h2>詞彙練習完成</h2><p>答對 ${session.correct} / ${session.items.length} 題。</p><button id="word-close">返回詞彙清單</button>`; $('word-close').onclick = stop; $('word-close').focus(); return; }
      const word = session.items[session.index];
      const meaning = session.mode === 'meaning';
      const atoms = text => text.replace(/（[^）]*）/g,'').split(/[；;、]/).map(s=>s.trim()).filter(Boolean);
      const correctAtoms = new Set(atoms(word.meaning));
      const correctGlosses = new Set((word.english || []).map(s=>s.toLowerCase().trim()));
      const distractors = bank.filter(w=>w.meaning!==word.meaning && !atoms(w.meaning).some(s=>correctAtoms.has(s)) && !(w.english||[]).some(s=>correctGlosses.has(s.toLowerCase().trim())));
      const options = shuffle([word.meaning,...shuffle([...new Set(distractors.map(w=>w.meaning))]).slice(0,3)]);
      panel.innerHTML = `<div class="quiz-top"><span class="tag">${session.index+1} / ${session.items.length}</span><button id="word-close">返回清單</button></div><h2 class="question" lang="ja">${word.word}</h2><button id="word-prompt-speech" type="button">🔊 聽單字發音</button><p>${meaning?'選出正確中文意思。':'請輸入假名讀音（平假名或片假名皆可）。'}</p>${meaning?`<div class="options">${options.map((x,i)=>`<button class="option" data-meaning="${i}">${x}</button>`).join('')}</div>`:'<form id="reading-form"><label for="reading-answer">假名讀音</label><input id="reading-answer" type="text" autocomplete="off"><div class="actions"><button class="primary" type="submit">提交答案</button><button id="reveal" type="button">看答案</button></div></form>'}<div id="word-feedback" role="status"></div><button id="word-next" hidden class="primary" style="margin-top:16px">下一題</button>`;
      let answered = false;
      function answer(correct, revealed) {
        if (answered) return; answered = true; if (correct) session.correct++;
        panel.querySelectorAll('.option, #reading-form button, #reading-answer').forEach(el=>el.disabled=true);
        $('word-feedback').innerHTML = `<div class="feedback"><strong>${revealed?'已顯示答案':correct?'答對了！':'再記一次'}</strong><p lang="ja">${word.word}（${word.reading}）</p><p>${word.meaning}</p><button id="word-speech">朗讀答案</button></div>`;
        $('word-speech').onclick = () => speakWord(word); $('word-next').hidden = false; $('word-next').focus();
      }
      $('word-prompt-speech').onclick = () => speakWord(word);
      $('word-close').onclick = stop;
      if (meaning) panel.querySelectorAll('[data-meaning]').forEach(button=>button.onclick=()=>answer(options[button.dataset.meaning]===word.meaning,false));
      else {
        const input = $('reading-answer');
        input.onkeydown = event => { if(event.key==='Enter'&&(event.isComposing||event.keyCode===229||event.repeat))event.preventDefault(); };
        $('reading-form').onsubmit = event => { event.preventDefault(); if (!input.value.trim()) { input.focus(); return; } answer(normalizeReading(input.value)===normalizeReading(word.reading),false); };
        $('reveal').onclick = () => answer(false,true); input.focus();
      }
      $('word-next').onclick = () => { session.index++; wordQuestion(); };
      if (meaning) panel.querySelector('.option').focus();
    }
    draw();
  }
  function shuffle(items) { const array = [...items]; for(let i=array.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [array[i],array[j]]=[array[j],array[i]]; } return array; }
  function normalizeSearch(value) {
    const text=String(value||'');
    return normalizeReading(window.JP_NORMALIZE_SPELLING?.(text)??text).toLowerCase();
  }
  function normalizeReading(value) { return value.normalize('NFKC').trim().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)); }
  function grammar() {
    const param = new URLSearchParams(location.search).get('level');
    let currentLevel = ['n1','n2','n3','n4','n5'].includes(param) ? param : 'n5';
    const guides = window.JP_GRAMMAR_GUIDE;
    let selectedPattern = new URLSearchParams(location.search).get('pattern') || '';
    if (!guides.some(g=>g.id===selectedPattern && g.level===currentLevel)) selectedPattern='';
    let session = null;
    function updateURL() { try { history.replaceState(null,'','?'+new URLSearchParams({level:currentLevel,...(selectedPattern?{pattern:selectedPattern}:{})})); } catch {} }
    function menu() {
      session = null;
      const fullBank = window.JP_GRAMMAR[currentLevel], bank = fullBank.filter(q=>!selectedPattern || q.grammarId===selectedPattern), progress = stats(bank);
      const saved = state.sessions[currentLevel];
      const canResume = saved && Array.isArray(saved.ids) && saved.ids.length && saved.ids.every(id=>fullBank.some(q=>q.id===id)) && Number.isInteger(saved.index) && saved.index>=0 && saved.index<saved.ids.length && Array.isArray(saved.results) && saved.results.length===saved.index;
      $('main').innerHTML = `<div class="practice"><p class="eyebrow">GRAMMAR PRACTICE</p><h1>文法練習題庫</h1><p class="subtitle">每級 500 題 · 依句型與語意作答，搭配解析與朗讀，逐步掌握文法。</p><section class="panel"><div class="toolbar"><label>學習等級<select id="grammar-level">${['n5','n4','n3','n2','n1'].map(l=>`<option value="${l}" ${l===currentLevel?'selected':''}>${l.toUpperCase()} · ${window.JP_GRAMMAR[l].length} 題</option>`).join('')}</select></label><label class="grow">句型範圍<select id="grammar-pattern"><option value="">全部用法</option>${guides.filter(g=>g.level===currentLevel).map(g=>`<option value="${g.id}" ${g.id===selectedPattern?'selected':''}>${esc(g.title)} · ${g.questionIds.length} 題</option>`).join('')}</select></label><label>每輪題數<select id="size"><option value="10">10 題</option><option value="20">20 題</option><option value="500">全部符合題目（${bank.length} 題）</option></select></label><label>出題範圍<select id="grammar-scope"><option value="all">全部題目</option><option value="new">尚未練習</option><option value="wrong">錯題重練（${progress.wrong} 題）</option></select></label></div><div class="stats"><div class="stat"><strong>${progress.done} / ${bank.length}</strong><span>已練題數</span></div><div class="stat"><strong>${progress.correct}</strong><span>最近一次答對</span></div><div class="stat"><strong>${progress.wrong}</strong><span>待複習</span></div></div><div class="actions"><button id="start" class="primary">開始練習</button>${canResume?`<button id="resume">繼續上次 · 已完成 ${saved.index} / ${saved.ids.length} 題</button>`:''}</div><p id="empty-pool" role="status"></p><p class="muted">開始新的一輪會取代此等級尚未完成的練習；累積答題紀錄保留。</p></section><div class="section-head"><h2>本次範圍練什麼？</h2><a href="grammar-overview.html?level=${currentLevel}">查看文法彙整</a></div><p class="muted">目前選取 ${bank.length} 題。先到文法彙整查看接續、用法與例句，再返回此處練習。</p></div>`;
      $('grammar-level').onchange = event => { currentLevel = event.target.value; selectedPattern=''; updateURL(); menu(); };
      $('grammar-pattern').onchange = event => { selectedPattern=event.target.value; updateURL(); menu(); };
      $('start').onclick = () => {
        const scope = $('grammar-scope').value;
        const pool = bank.filter(q=>scope==='all'||(scope==='new'?!state.answers[q.id]:state.answers[q.id]&&!state.answers[q.id].correct));
        if (!pool.length) { $('empty-pool').textContent = scope==='wrong'?'目前沒有錯題，可以選擇全部題目繼續練習。':'目前範圍已全部練過，可選擇全部題目再次練習。'; return; }
        session = { ids:shuffle(pool).slice(0,Number($('size').value)).map(q=>q.id), index:0, results:[], grammarId:selectedPattern };
        state.sessions[currentLevel] = session; save(); question();
      };
      if (canResume) $('resume').onclick = () => { session = saved; selectedPattern=saved.grammarId || ''; updateURL(); question(); };
    }
    function question() {
      if (session.index >= session.ids.length) { summary(); return; }
      const q = window.JP_GRAMMAR[currentLevel].find(item=>item.id===session.ids[session.index]);
      const options = shuffle(q.options);
      $('main').innerHTML = `<div class="practice"><div class="quiz-top"><span class="tag">${currentLevel.toUpperCase()} 文法 · ${session.index+1} / ${session.ids.length}</span><button id="exit">儲存並返回</button></div><progress class="progress" value="${session.index}" max="${session.ids.length}" aria-label="本輪完成進度"></progress><section class="panel"><p class="muted">${esc(q.hint)}</p><h1 class="question" id="sentence" lang="ja" tabindex="-1">${esc(q.sentence)}</h1><button id="question-speech">🔊 聽題目（空格不揭答）</button><div class="options" style="margin-top:16px">${options.map((x,i)=>`<div class="audio-choice"><button class="option" data-choice="${i}" lang="ja"><span>${i+1}</span>${esc(x)}</button><button class="listen-option" data-listen="${i}" aria-label="朗讀選項 ${i+1}：${esc(x)}">🔊</button></div>`).join('')}</div><div class="actions"><button id="reveal">看答案（列入待複習）</button></div><div id="feedback" role="status"></div><div class="actions"><button id="next" class="primary" hidden>${session.index+1===session.ids.length?'查看本輪結果':'下一題'}</button></div></section></div>`;
      let answered = false;
      $('exit').onclick = () => { save(); menu(); };
      $('question-speech').onclick = () => speak(q.sentence.replace('【　】','、空欄、'));
      document.querySelectorAll('[data-listen]').forEach(button => button.onclick = () => speak(options[button.dataset.listen]));
      function answer(choice) {
        if (answered) return; answered = true;
        const correct = choice === q.answer;
        session.results.push({id:q.id,correct}); session.index++;
        state.answers[q.id] = {correct}; save();
        document.querySelectorAll('[data-choice]').forEach(button=>{
          const text = options[button.dataset.choice]; button.disabled = true;
          if(text===q.answer) button.classList.add('correct');
          else if(text===choice) button.classList.add('incorrect');
        });
        $('reveal').disabled = true;
        $('feedback').innerHTML = `<div class="feedback ${correct?'':'bad'}"><strong>${choice===null?'已顯示答案 · 已加入待複習':correct?'答對了！':'答錯了 · 已加入待複習'}</strong><p>正確答案：<b lang="ja">${esc(q.answer)}</b></p><p lang="ja">${esc(q.sentence.replace('【　】',q.answer))}</p><p>${esc(q.explanation)}</p><button id="speech">朗讀完整句子</button></div>`;
        $('speech').onclick = () => {const recording=window.JP_GRAMMAR_ANSWER_AUDIO?.[currentLevel]?.[q.id];if(recording)playRecording(recording);else speak(q.sentence.replace('【　】',q.answer));};
        $('next').hidden=false; $('next').focus();
      }
      document.querySelectorAll('[data-choice]').forEach(button=>button.onclick=()=>answer(options[button.dataset.choice]));
      $('reveal').onclick=()=>answer(null);
      $('next').onclick=question;
      $('sentence').focus();
    }
    function summary() {
      const results = session.results, wrong = results.filter(r=>!r.correct);
      delete state.sessions[currentLevel]; save();
      const review = wrong.length ? '<h2>本輪複習清單</h2>' + wrong.map(r => {
        const q = window.JP_GRAMMAR[currentLevel].find(q => q.id === r.id);
        return `<div class="feedback"><p lang="ja">${esc(q.sentence.replace('【　】',q.answer))}</p><p>${esc(q.explanation)}</p><button data-review-speech="${q.id}">🔊 朗讀完整句子</button></div>`;
      }).join('') : '<p>全部答對！可以挑戰更多題目或另一個等級。</p>';
      $('main').innerHTML = `<div class="practice panel"><p class="eyebrow">SESSION COMPLETE / ${currentLevel.toUpperCase()}</p><h1 tabindex="-1" id="complete">這一輪，完成了。</h1><div class="summary-number">${results.length-wrong.length} / ${results.length}</div><p>本輪答對 ${Math.round((results.length-wrong.length)/results.length*100)}% · ${wrong.length} 題需要再複習</p><div class="actions"><button class="primary" id="again">返回練習設定</button>${wrong.length?'<button id="retry">重練本輪錯題</button>':''}<a class="button" href="layout.html">學習總覽</a></div>${review}</div>`;
      document.querySelectorAll('[data-review-speech]').forEach(button=>button.onclick=()=>{const q=window.JP_GRAMMAR[currentLevel].find(q=>q.id===button.dataset.reviewSpeech);const recording=window.JP_GRAMMAR_ANSWER_AUDIO?.[currentLevel]?.[q.id];if(recording)playRecording(recording);else speak(q.sentence.replace('【　】',q.answer));});
      $('again').onclick=menu;
      if(wrong.length) $('retry').onclick=()=>{session={ids:shuffle(wrong.map(r=>r.id)),index:0,results:[]};state.sessions[currentLevel]=session;save();question();};
      $('complete').focus();
    }
    menu();
  }
  function grammarOverview() {
    const guide=window.JP_GRAMMAR_GUIDE, params=new URLSearchParams(location.search);
    let selected=['n5','n4','n3','n2','n1'].includes(params.get('level'))?params.get('level'):'all';
    let currentPage=1; const pageSize=12;
    $('main').innerHTML=`<p class="eyebrow">GRAMMAR REFERENCE / N5 – N1</p><h1>文法彙整</h1><p class="subtitle">共 ${guide.length} 個用法單元 · 理解句型、接續與例句，再透過朗讀和測驗加深印象。</p><div class="toolbar"><label>等級<select id="guide-level"><option value="all">全部等級</option>${['n5','n4','n3','n2','n1'].map(l=>`<option value="${l}" ${l===selected?'selected':''}>${l.toUpperCase()}</option>`).join('')}</select></label><label class="grow">搜尋文法<input type="search" id="guide-search" placeholder="句型、接續、中文說明或日文例句"></label></div><p id="guide-count" role="status"></p><div id="guide-list" class="guide-grid"></div><nav id="guide-pagination" class="actions frozen-pagination" aria-label="文法彙整分頁"></nav><section class="panel guide-references"><h2>延伸學習</h2><p>文法題目與中文解析由本專案編寫，分級是學習安排，非官方試題；JMdict 的核對範圍為詞彙，並非文法認證。</p><p>可搭配國際交流基金的 <a href="https://www.irodori.jpf.go.jp/starter/pdf.html">いろどり 入門</a>、<a href="https://www.irodori.jpf.go.jp/elementary01/pdf.html">初級 1</a>、<a href="https://www.irodori.jpf.go.jp/elementary02/pdf.html">初級 2</a>，以及「<a href="https://www.jpf.go.jp/j/project/japanese/teach/tsushin/grammar/201012.html">そうだ／ようだ／らしい</a>」與「<a href="https://www.jpf.go.jp/j/project/japanese/teach/tsushin/grammar/201310.html">よう與ために</a>」的用法說明。另可閱讀「<a href="https://www.jpf.go.jp/j/project/japanese/teach/tsushin/grammar/201703.html">逆接：ものの、にもかかわらず</a>」與「<a href="https://www.jpf.go.jp/j/project/japanese/teach/tsushin/grammar/201206.html">もの的用法</a>」。這些是延伸參考，並非本題庫逐題的外部審定。</p></section>`;
    function draw() {
      const query=normalizeReading($('guide-search').value);
      const filtered=guide.filter(g=>(selected==='all'||g.level===selected)&&normalizeReading([g.title,g.pattern,g.connection,g.explanation,...g.examples].join(' ')).includes(query));
      const pages=Math.max(1,Math.ceil(filtered.length/pageSize)); currentPage=Math.min(currentPage,pages);
      $('guide-count').textContent=`找到 ${filtered.length} 個用法單元 · 第 ${currentPage} / ${pages} 頁`;
      $('guide-list').innerHTML=filtered.length?filtered.slice((currentPage-1)*pageSize,currentPage*pageSize).map(g=>{
        const example=(sentence,i)=>`<div class="guide-example"><p lang="ja">${esc(sentence)}</p><button data-guide-speak="${g.id}" data-example="${i}" aria-label="朗讀例句 ${i+1}">🔊 朗讀</button></div>`;
        return `<article class="panel guide-card"><span class="tag">${g.level.toUpperCase()} · ${g.questionIds.length} 題</span><h2>${esc(g.title)}</h2><p class="guide-pattern" lang="ja">${esc(g.pattern)}</p><h3>接續</h3><p>${esc(g.connection)}</p><h3>用法</h3><p>${esc(g.explanation)}</p><h3>例句</h3>${g.examples.slice(0,2).map(example).join('')}<details><summary>查看其餘 ${g.examples.length-2} 個例句</summary>${g.examples.slice(2).map((s,i)=>example(s,i+2)).join('')}</details><a class="button primary" href="grammar.html?level=${g.level}&amp;pattern=${g.id}">練習這個用法 · ${g.questionIds.length} 題</a></article>`;
      }).join(''):'<p class="panel">沒有符合的文法，請嘗試其他關鍵字或等級。</p>';
      renderPagination('guide', currentPage, pages, page => {
        currentPage = page;
        draw();
      });
    }
    $('guide-list').onclick=e=>{const b=e.target.closest('[data-guide-speak]');if(!b)return;const g=guide.find(g=>g.id===b.dataset.guideSpeak);if(g){const index=Number(b.dataset.example);const recording=window.JP_GRAMMAR_AUDIO?.[g.level]?.[g.id]?.[index];if(recording)playRecording(recording);else speak(g.examples[index]);}};
    $('guide-search').oninput=()=>{currentPage=1;draw();};
    $('guide-level').onchange=e=>{selected=e.target.value;currentPage=1;try{history.replaceState(null,'',selected==='all'?'grammar-overview.html':'?level='+selected);}catch{}draw();};
    draw();
  }
  if(page==='sleep') window.startSleepPage({$,labels,levelName,wordCardMarkup,dailyClip,state,save,migration});
  else if(page==='search') vocabularySearch(); else if(page==='favorites') favorites(); else if(page==='conversation') conversation(); else if(page==='grammar-overview') grammarOverview(); else if(page==='vocabulary') vocabulary(); else if(page==='grammar') grammar(); else home();
  if(page==='home') {
    const grid = $('main').querySelector('.grid');
    const shortcuts = document.createElement('nav');
    shortcuts.className = 'level-shortcuts';
    shortcuts.setAttribute('aria-label','快速跳至學習等級');
    for (const card of grid.querySelectorAll('.card')) {
      const link = document.createElement('a');
      link.textContent = card.querySelector('h2').textContent;
      card.id = 'level-' + link.textContent.toLowerCase();
      card.tabIndex = -1;
      link.href = '#' + card.id;
      shortcuts.append(link);
    }
    grid.before(shortcuts);
    const icons = {
      listening: 'M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v8H5a2 2 0 0 1-2-2zm18 0h-4v8h2a2 2 0 0 0 2-2z',
      grammar: 'M15 5l4 4M4 16 17 3l4 4L8 20l-5 1zM13 21h8',
      'grammar-overview': 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
      quiz: 'M9 5H4v16h16V5h-5M9 3h6v4H9zM8 14l3 3 5-6',
      word: 'M5 4h14v17l-7-4-7 4z',
    };
    for (const link of grid.querySelectorAll('.button')) {
      const [label, count] = link.textContent.split(' · ');
      const page = link.getAttribute('href').split('.')[0];
      const path = icons[page] || (count ? icons.word : icons.quiz);
      link.innerHTML = `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg><span>${label}</span>`;
      if (count) {
        const detail = document.createElement('small');
        detail.textContent = count;
        link.append(detail);
      }
    }
    const section = document.createElement('section');
    section.className = 'conversation-home';
    section.innerHTML = '<div class="section-head"><h2>日常會話分類</h2><span class="muted">由常用到情境表達</span></div><div class="guide-grid"><article class="panel"><span class="tag">傾聽與接話</span><h2>相づち · 常用回應 100 句</h2><p>うん、そうなんですね、なるほど…<br>附讀音、中文、禮貌程度與完整對話。</p><a class="button primary" href="aizuchi.html">學習相づち · 100 句</a></article><article class="panel"><span class="tag">心情、狀態與動作</span><h2>擬態語 · 常用詞彙與例句 100 組</h2><p>しっかり、わくわく、にこにこ…<br>用中文說明與例句掌握細微語感。</p><a class="button primary" href="gitaigo.html">學習擬態語 · 100 組</a></article></div><p class="muted">按日常常見程度與實用性估排；非語料庫精確頻率排名。每筆可朗讀。</p>';
    $('main').querySelector('.grid').insertAdjacentElement('afterend', section);
  }
})();
