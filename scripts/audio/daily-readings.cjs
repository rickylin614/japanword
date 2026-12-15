// VOICEVOX expands long vowels and may use modern spellings of づ/ぢ.
const clean=s=>s.replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96)).replace(/[^ァ-ヶー]/g,'').replaceAll('ヅ','ズ').replaceAll('ヂ','ジ').replace(/(.)ー/g,(_,c)=>c+('アカサタナハマヤラワガザダバパャァ'.includes(c)?'ア':'イキシチニヒミリギジヂビピィ'.includes(c)?'イ':'ウクスツヌフムユルグズヅブプュゥヴ'.includes(c)?'ウ':'エケセテネヘメレゲゼデベペェ'.includes(c)?'エ':'オ')).replace('テントウウケトリ','テントオウケトリ').replace(/([オコソトノホモヨロゴゾドボポョォ])ウ/g,'$1オ').replace(/([エケセテネヘメレゲゼデベペェ])イ/g,'$1エ');
function matches(record,reading){
  const raw=record.kana.replace(/[^ァ-ヶー]/g,'');
  if(record.kind==='word')return clean(raw)===clean(reading);
  // Avoid normalizing vowels across the start of the headword.
  for(let i=0;i<raw.length;i++) if(clean(raw.slice(i)).startsWith(clean(reading)))return true;
  return false;
}
module.exports={matches};
