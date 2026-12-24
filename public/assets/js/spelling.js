// Apply editorial distinctions after loading the pinned source banks. Keep base IDs for saved cards.
(function(root){
  'use strict';
  const data=root.JP_SPELLING;
  if(!data)return;
  const {cards,urls,variants,oldForms}=data;
  root.JP_NORMALIZE_SPELLING=text=>Array.from(text.normalize('NFKC').replace(/[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/gu,''),ch=>oldForms[ch]||ch).join('');
  for(const [level,bank] of Object.entries(root.JP_VOCABULARY)){
    if(!/^n[1-5]$/.test(level))continue;
    const original=new Map(Object.values(bank).flat().map(w=>[w.id,w]));
    const edits=cards.filter(c=>c.level===level);
    const replaced=new Set(edits.map(c=>c.base));
    for(const [category,rows] of Object.entries(bank)){
      bank[category]=rows.filter(w=>!replaced.has(w.id));
      for(const w of bank[category])if(variants[w.id])w.oldSpellings=variants[w.id];
    }
    for(const c of edits){
      const base=original.get(c.base);
      const aliases=c.id===c.base?base.aliases.filter(a=>!c.peers.includes(a.word)):[];
      if(c.id===c.base&&base.word!==c.word)aliases.push({word:base.word,reading:c.reading});
      const word={...base,id:c.id,word:c.word,meaning:c.meaning,category:c.category,
        pos:c.category==='nouns'?'名詞':base.pos,aliases,oldSpellings:c.id===c.base?variants[c.base]:undefined,
        spellingPeers:c.peers};
      bank[c.category].push(word);
      const examples=root.JP_VOCABULARY_EXAMPLES?.[level];
      if(examples){
        const [first,...rest]=c.examples;
        const explanation=c.explanation+(c.peers.length?'　同音辨析：'+c.peers.join('、')+'。':'');
        examples[c.id]=c.category==='verbs'?{explanation,variants:c.examples}:{...first,explanation,usageExamples:rest};
      }
      if(root.JP_EXAMPLE_AUDIO?.[level])root.JP_EXAMPLE_AUDIO[level][c.id]=c.examples.map(x=>urls[x.audio]);
      if(root.JP_WORD_AUDIO?.levels?.[level])root.JP_WORD_AUDIO.levels[level][c.id]=urls[c.audio];
    }
    // Keep the source order for existing banks, with variants next to their original word.
    const order=new Map([...original.keys()].map((id,i)=>[id,i]));
    for(const c of edits)order.set(c.id,order.get(c.base));
    for(const rows of Object.values(bank))rows.sort((a,b)=>order.get(a.id)-order.get(b.id));
  }
})(window);
