'use strict';
// Loaded only on sleep.html. Use the same cards, favorites and Japanese clips as search.
window.startSleepPage = function({$,labels,levelName,wordCardMarkup,dailyClip,state,save,migration}) {

  const zh=window.JP_MANDARIN, levels=['n5','n4','n3','n2','n1','daily'];
  const all=levels.flatMap(level=>Object.entries(window.JP_VOCABULARY[level]).flatMap(([category,list])=>
    list.map(word=>({word,level,category,showCategory:true}))));
  const byId=new Map(all.map(e=>[e.word.id,e]));
  const topics=[...new Set(all.map(e=>e.word.topic).filter(Boolean))];
  const fields=[
    ['zhSpeed','中文語速',1,.6,1.6,.05,'×'],['jaSpeed','日文語速',.9,.6,1.6,.05,'×'],
    ['zhWord','中文單字',1,1,6,1,' 次'],['jaWord','日文單字',2,1,6,1,' 次'],
    ['zhExample','中文例句',1,1,6,1,' 次'],['jaExample','日文例句',1,1,6,1,' 次'],
    ['zhGap','中文播完後',1,0,10,.5,' 秒'],['jaGap','日文播完後',1.5,0,10,.5,' 秒'],
    ['gap','每題之間',3,0,30,.5,' 秒']
  ];
  const defaults=Object.fromEntries(fields.map(([key,,value])=>[key,value]));
  const switches={
    sequence:['題目順序',{original:'依序',random:'隨機'}],
    order:['語言順序',{zh:'中 → 日',ja:'日 → 中'}],
    examples:['包含例句',{off:'只聽單字',first:'加第一句',all:'加全部例句'}],
    timer:['定時停止',{0:'播完整組',15:'15 分',30:'30 分',60:'60 分',90:'90 分'}]
  };
  Object.assign(defaults,{sequence:'original',order:'zh',examples:'off',timer:'0'});
  const storageKey='jp-sleep-settings-v1';
  const options={...defaults};
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');
    for(const [k,, ,min,max,step] of fields){
      const v=saved[k];
      if(Number.isFinite(v)&&v>=min&&v<=max&&Math.abs(v/step-Math.round(v/step))<1e-6) options[k]=v;
    }
    for(const k in switches) if(Object.keys(switches[k][1]).includes(saved[k])) options[k]=saved[k];
  } catch {}
  const filter={level:'n5',part:'all',fav:'all'};
  const selectedTopics=new Set();
  function selected(k,id){
    if(k==='part'&&filter.level==='daily')return id==='all'?!selectedTopics.size:selectedTopics.has(id);
    return (filter[k]??options[k])===id;
  }
  const group=(k,title,items)=>`<div class="sl-row" role="group" aria-label="${title}"><strong>${title}</strong><div class="sl-pills">${Object.entries(items).map(([id,label])=>
    `<button data-group="${k}" data-choice="${id}" aria-pressed="${selected(k,id)}">${label}</button>`).join('')}</div></div>`;
  const pairs=keys=>Object.fromEntries(keys.map(k=>[k,levelName(k)]));
  $('main').innerHTML=`
    <section class="sl-banner">
      <div><h1>睡眠聽力</h1><p>閉上眼睛，跟著自己的節奏聽日文。</p></div>
      <svg viewBox="0 0 198 96" width="198" fill="none" aria-hidden="true">
        <path fill="#ffe6a8" d="M145 7a34 34 0 1 0 36 49A37 37 0 0 1 145 7Z"/>
        <path stroke="#ffe6a8" stroke-linecap="round" d="M118 19h8m-4-4v8m53 0h12m-6-6v12M89 42h10m-5-5v10"/>
        ${Array.from({length:45},(_,i)=>{const h=2+Math.abs(Math.sin(i*.43)*Math.sin(i*.14))*22;return `<path stroke="#99e5dc" stroke-linecap="round" stroke-width="2" d="M${3+i*4.3} ${70-h}v${2*h}"/>`}).join('')}
      </svg>
    </section>
    <section id="sl-options">
      <div class="sl-panel">
        ${group('level','題庫',{all:'全部',...pairs(levels)})}
        <div id="sl-part"></div>
        ${group('fav','收藏',{all:'全部',yes:'★ 已收藏',no:'☆ 未收藏'})}
      </div>
      <div class="sl-panel" id="sl-settings"></div>
    </section>
    <div id="sl-player">
      <div class="sl-controls">
        <button id="sl-start">▶ 開始播放</button>
        <button id="sl-next" disabled>下一題</button>
        <button id="sl-stop" disabled>停止</button>
      </div>
      <div><strong id="sl-status" role="status"></strong><progress id="sl-progress" value="0" max="1"></progress></div>
    </div>
    <p class="muted sl-hint">播放時請保持頁面開啟。部分手機鎖定螢幕或切換 App 後會暫停播放。</p>
    <section aria-label="播放紀錄" id="sl-history"></section>
    <p class="muted">中文語音 · Matcha / Vocos　日文語音 · VOICEVOX:四国めたん</p>`;
  function renderSettings(){
    $('sl-settings').innerHTML=Object.entries(switches).map(([k,[title,items]])=>group(k,title,items)).join('')+
      `<details id="sl-detail"><summary>語速、重複次數與停頓</summary>
      <div class="sl-sliders">${fields.map(([k,title,,min,max,step,unit])=>
        `<label>${title}<output id="${k}-value">${options[k]}${unit}</output>
          <input id="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${options[k]}"></label>`).join('')}</div>
      <button id="sl-reset">恢復預設值</button></details>`;
  }
  function renderParts(){
    const daily=filter.level==='daily';
    const names=daily?Object.fromEntries(topics.map(t=>[t,t])):Object.fromEntries(Object.keys(labels).filter(k=>!['adjectives','daily'].includes(k)).map(k=>[k,labels[k]]));
    $('sl-part').innerHTML=filter.level==='all'?'':group('part',daily?'主題可多選':'詞性',{all:'全部',...names});
  }
  function persist(){
    try{localStorage.setItem(storageKey,JSON.stringify(options));}catch{}
  }
  let entries=[],queue=[],position=0,step=0,steps=[],phase='idle';
  function refresh(){
    const favorites=new Set(state.favorites);
    entries=all.filter(({word,level,category})=>
      (filter.level==='all'||level===filter.level)&&
      (filter.level==='daily' ? !selectedTopics.size||selectedTopics.has(word.topic) : filter.part==='all'||category===filter.part)&&
      (filter.fav==='all'||favorites.has(word.id)===(filter.fav==='yes')));
    $('sl-start').disabled=!entries.length;
    $('sl-status').textContent=entries.length?`共 ${entries.length.toLocaleString()} 題`:'沒有符合的單字，請調整篩選。';
    $('sl-progress').value=0;
  }
  renderParts();renderSettings();refresh();
  $('sl-options').onclick=e=>{
    const button=e.target.closest('button');
    if(!button||phase!=='idle')return;
    if(button.id==='sl-reset'){
      Object.assign(options,defaults);renderSettings();$('sl-detail').open=true;persist();return;
    }
    const {group:k,choice:value}=button.dataset;
    if(k==='part'&&filter.level==='daily'){
      if(value==='all') selectedTopics.clear();
      else if(!selectedTopics.delete(value)) selectedTopics.add(value);
      button.parentNode.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',selected(k,b.dataset.choice)));
      refresh();return;
    }
    button.parentNode.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===button));
    if(Object.hasOwn(filter,k)){
      filter[k]=value;
      if(k==='level'){filter.part='all';renderParts();}
      refresh();
    }else{options[k]=value;persist();}
  };
  $('sl-settings').oninput=e=>{
    const input=e.target,field=fields.find(([k])=>k===input.id);
    if(!field)return;
    options[input.id]=input.valueAsNumber;
    $(input.id+'-value').textContent=input.value+field[6];
    persist();
  };

  // Retain only the last few downloads, even during a whole-night session.
  const packs=new Map();
  async function mandarin(slot){
    const pack=Math.floor(slot/32), i=slot%32;
    if(!packs.has(pack)){
      if(packs.size>=4)packs.delete(packs.keys().next().value);
      const load=fetch(zh.packs[pack]).then(async response=>{
        if(!response.ok)throw Error('audio');
        const data=await response.arrayBuffer();
        if(data.byteLength!==zh.offsets[pack].at(-1)) throw Error('incomplete pack');
        return data;
      }).catch(error=>{packs.delete(pack);throw error;});
      packs.set(pack,load);
    }
    const bytes=await packs.get(pack), offsets=zh.offsets[pack];
    return new Blob([bytes.slice(offsets[i],offsets[i+1])],{type:'audio/mpeg'});
  }
  async function source(item){
    if(item.lang==='zh')return mandarin(item.src);
    return Array.isArray(item.src)?dailyClip(item.src):item.src;
  }
  function sequence({level,word:{id}}){
    const tracks={zh:zh.index[id],ja:[window.JP_WORD_AUDIO.levels[level][id],...window.JP_EXAMPLE_AUDIO[level][id]]};
    const count=options.examples==='off'?1:options.examples==='first'?2:tracks.zh.length;
    const result=[];
    for(let i=0;i<count;i++){
      for(const lang of options.order==='zh'?['zh','ja']:['ja','zh']){
        const times=options[lang+(i?'Example':'Word')];
        for(let n=1;n<=times;n++){
          result.push({src:tracks[lang][i],lang,description:(lang==='zh'?'中文':'日文')+
            (i?'例句 '+i:'單字')+(times>1?` · ${n}/${times}`:'')});
        }
      }
    }
    return result;
  }
  const player=new Audio(),history=$('sl-history');
  let version=0,delay,deadline,objectUrl,lock;
  function cancel(){
    version++;
    clearTimeout(delay);
    player.onended=player.onerror=null;
    player.pause();
    if(objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl=null;
  }
  function buttons(){
    const idle=phase==='idle';
    $('sl-player').classList.toggle('sl-active',!idle);
    $('sl-start').textContent=idle?'▶ 開始播放':phase==='paused'?'▶ 繼續':'Ⅱ 暫停';
    $('sl-next').disabled=$('sl-stop').disabled=idle;
    $('sl-options').hidden=!idle;
  }
  async function keepAwake(){
    if(!navigator.wakeLock||document.hidden||phase!=='playing'||lock)return;
    try{
      const token=await navigator.wakeLock.request('screen');
      if(phase!=='playing'||lock){token.release();return;}
      lock=token;
      token.onrelease=()=>{if(lock===token)lock=null;};
    }catch{}
  }
  function release(){lock?.release().catch(()=>{});lock=null;}
  function finish(text){
    cancel();player.removeAttribute('src');player.load();clearTimeout(deadline);release();phase='idle';buttons();refresh();
    if(entries.length)$('sl-status').textContent=text+' · '+entries.length+' 題可播';
  }
  function pause(reason){
    cancel();release();phase='paused';buttons();
    $('sl-status').textContent=reason+' · 第 '+(position+1)+' 題';
  }
  function reveal(entry){
    const wrapper=document.createElement('section');
    wrapper.innerHTML=`<h2>第 ${position+1} 題</h2>${wordCardMarkup(entry.word,entry)}`;
    history.prepend(wrapper);
    if(history.children.length>21)history.lastElementChild.remove();
    $('sl-progress').value=position+1;
  }
  function next(){
    if(++position>=queue.length){finish('本組播放完畢');return;}
    step=0;steps=sequence(queue[position]);reveal(queue[position]);
    if(phase==='paused') pause('已暫停');else playStep();
  }
  async function playStep(manual){
    cancel();
    const token=version,item=manual||steps[step];
    if(!player.hasAttribute("src")||manual) unlock();
    function failed(){
      if(version!==token)return;
      if(!manual)pause('音檔無法播放，請按繼續重試');
      else $('sl-status').textContent='音檔暫時無法播放，請再試一次。';
    }
    try{
      const src=await source(item);
      if(token!==version)return;
      player.onerror=failed;
      player.src=typeof src==='string'?src:(objectUrl=URL.createObjectURL(src));
      player.playbackRate=options[item.lang+'Speed'];
      if(!manual){
        $('sl-status').textContent=`第 ${position+1} / ${queue.length} 題 · ${item.description}`;
        player.onended=()=>{
          if(token!==version)return;
          const last=step+1===steps.length;
          if(last&&position+1===queue.length){finish('本組播放完畢');return;}
          const seconds=options[last?'gap':item.lang+'Gap'];
          delay=setTimeout(()=>{
            if(token!==version)return;
            if(last)next();else{step++;playStep();}
          },seconds*1000);
        };
      }
      await player.play();
    }catch{failed();}
  }
  // Prime the same media element from the click, before asynchronous pack loading.
  function unlock(){
    player.src='data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAACAgICA';
    player.play().catch(()=>{});
  }
  $('sl-start').onclick=()=>{
    if(phase==='playing'){pause('已暫停');return;}
    const start=phase==='idle';
    if(start&&!entries.length)return;
    cancel();
    phase='playing';buttons();keepAwake();
    if(start){
      queue=entries.slice();
      // Shuffle cards once per session. Pause and resume keep the same queue.
      if(options.sequence==='random'){
        for(let i=queue.length-1;i>0;i--){
          const j=Math.floor(Math.random()*(i+1));
          [queue[i],queue[j]]=[queue[j],queue[i]];
        }
      }
      position=-1;history.replaceChildren();
      $('sl-progress').max=queue.length;
      if(+options.timer)deadline=setTimeout(()=>finish('定時播放結束'),Number(options.timer)*60000);
      next();
      $('sl-player').scrollIntoView({block:'nearest'});
    }else playStep();
  };
  $('sl-next').onclick=next;
  $('sl-stop').onclick=()=>finish('已停止');
  history.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const id=button.closest('[data-word-id]').dataset.wordId;
    if(button.dataset.favorite){
      const added=!state.favorites.includes(id);
      state.favorites=added?[...state.favorites,id]:state.favorites.filter(k=>k!==id);
      save();updateStars();return;
    }
    if(phase==='playing')pause('手動重聽');
    const {level}=byId.get(id);
    const src=button.dataset.speak?window.JP_WORD_AUDIO.levels[level][id]:
      window.JP_EXAMPLE_AUDIO[level][id][+button.dataset.exampleIndex];
    playStep({lang:'ja',src});
  };
  function updateStars(){
    history.querySelectorAll('[data-favorite]').forEach(button=>{
      const active=state.favorites.includes(button.dataset.favorite);
      button.setAttribute('aria-pressed',active);
      button.firstChild.textContent=active?'★ 已收藏':'☆ 收藏';
    });
    if(phase==='idle')refresh();
  }
  window.addEventListener('storage',event=>{
    if(event.key!==null&&event.key!=='jp-learning-v1')return;
    try{
      const saved=JSON.parse(localStorage.getItem('jp-learning-v1')||'null');
      if(saved&&(!Array.isArray(saved.favorites)||!saved.answers||!saved.sessions))return;
      Object.assign(state,saved||{favorites:[],answers:{},sessions:{}});
      state.favorites=[...new Set(state.favorites.map(k=>migration[k]||k))];updateStars();
    }catch{}
  });
  document.addEventListener('visibilitychange',keepAwake);
  window.addEventListener('pagehide',()=>finish('已停止'));
};
