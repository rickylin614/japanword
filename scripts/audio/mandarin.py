"""Generate Mandarin MP3s locally. Run mandarin.cjs first. ZH points to model parent."""
import os,json,re,hashlib,time,sys
from pathlib import Path
from multiprocessing import Pool
import io,urllib.request,urllib.parse
import soundfile as sf
import numpy as np,lameenc
from opencc import OpenCC
root=Path(os.environ['ZH'])
cache=root/'baker'
model=root/'matcha-icefall-zh-baker'
def init():
    global t
    import sherpa_onnx as s
    v=s.OfflineTtsMatchaModelConfig(acoustic_model=str(model/'model-steps-3.onnx'),
        vocoder=str(root/'vocos.onnx'),lexicon=str(root/'mandarin-lexicon.txt'),
        tokens=str(model/'tokens.txt'),dict_dir=str(model/'dict'),noise_scale=.75)
    m=s.OfflineTtsModelConfig(matcha=v,num_threads=1,provider=os.environ.get('ZH_DEVICE','cpu'))
    t=s.OfflineTts(s.OfflineTtsConfig(model=m,rule_fsts=','.join(str(model/(x+'.fst')) for x in ['date','number'])))
def needs_refresh(text):
    return '--refresh-shui' in sys.argv and '谁' in text

def segment(text):
    if re.fullmatch('[ァ-ヿ、]+',text):
        base=os.environ.get('VOICEVOX_URL','http://127.0.0.1:50022').rstrip('/')
        def post(route,data):
            req=urllib.request.Request(base+route,data=data,headers={'Content-Type':'application/json'})
            with urllib.request.urlopen(req,timeout=60) as response:
                return response.read()
        query=json.loads(post('/audio_query?speaker=2&text='+urllib.parse.quote(text),b''))
        query.update(speedScale=.74 if len(text)==1 else .96,outputSamplingRate=22050,prePhonemeLength=.04,postPhonemeLength=.05)
        wave=post('/synthesis?speaker=2',json.dumps(query).encode())
        x,rate=sf.read(io.BytesIO(wave),dtype='float32')
    else:
        r=t.generate(text,speed=.94)
        x,rate=np.asarray(r.samples,dtype=np.float32),r.sample_rate
    if rate!=22050 or x.ndim!=1 or not np.isfinite(x).all() or np.max(abs(x))<.01:
        raise ValueError(text)
    # Keep quiet consonants while controlling silence and volume at language changes.
    active=np.flatnonzero(abs(x)>.006*np.max(abs(x)))
    x=x[max(0,active[0]-700):active[-1]+900]
    if len(x)<2000: raise ValueError(text)
    fade=np.linspace(0,1,100)
    x[:100]*=fade
    x[-100:]*=fade[::-1]
    return x*min(.09/np.sqrt(np.mean(x*x)),.88/np.max(abs(x)))

def mix(parts):
    chunks=[np.zeros(1100)]
    for part in parts:
        chunks.extend((segment(part),np.zeros(2205)))
    return np.concatenate(chunks)

def run(pair):
    text,key=pair
    target=cache/(key+'.mp3')
    if target.exists() and not needs_refresh(text): return 0
    try:
        if text.startswith('mix2:'):
            x=mix(text[5:].split('|'))
            rate=22050
        else:
            r=t.generate(text,speed=.94)
            x,rate=np.asarray(r.samples,dtype=np.float32),r.sample_rate
        peak=np.max(abs(x))
        if not .15<len(x)/rate<35 or not .01<peak<100: raise ValueError('bad audio')
        enc=lameenc.Encoder()
        enc.set_channels(1)
        enc.set_in_sample_rate(rate)
        enc.set_out_sample_rate(22050)
        enc.set_bit_rate(32)
        enc.set_quality(4)
        data=enc.encode((x*(29000/peak)).astype('<i2').tobytes())+enc.flush()
        tmp=target.with_suffix('.%s.tmp'%os.getpid())
        tmp.write_bytes(data)
        tmp.replace(target)
    except Exception as error:
        print(text,error,flush=True)
        return 1
    return 0
def clean(s):
    if re.search('[ぁ-ヿ]',s):
        raise ValueError('Missing bilingual pronunciation: '+s)
    s=re.sub('[「」『』～…·]','',s)
    s=re.sub('[、；／/（）]+','，',s).strip('， ')
    # Keep the dry/do distinction before script conversion merges 乾 and 幹.
    s=s.replace('乾','甘').replace('衩','岔')
    s=re.sub('(?<=[全袖衣褲分膝踝稍偏很太漫延拉拖狹細冗倍晝])長','常',s)
    s=re.sub('長(?=[裙柄版筷鰭崎袖褲襯襪條棍裙度椅期久時方途])','常',s)
    s=cc.convert(s)
    # Spoken equivalents for characters outside the model dictionary and foreign names.
    s=s.translate(str.maketrans('䇲䌷䲠𩽾𩾌𫓴𫚕','荚绸春安康矛师'))
    s=re.sub(r'(?<![显卓名原执编])著(?![名作书称])','着',s)
    s=s.replace('穿着打扮','穿卓打扮').replace('，tattoo','').replace('y = x - 1','歪等于艾克斯减一')
    words='OK 欧凯 TOEIC 多益 Tom 汤姆 CD 西滴 SNS 艾斯恩艾斯 Rich 里奇 YouTube 优兔 Bob 鲍勃 X 艾克斯 Nancy 南希 AI 诶艾 Mayuko 麻由子 Jack 杰克 Lucy 露西 John 约翰 can 肯 Ken 肯 C 西 Australia 澳斯吹利亚 A 诶 B 毕 Facebook 脸书 Tani 谷 DOS 多斯 Taro 太郎 Joe 乔 kotatsu 暖桌 T 踢 ACME 艾克米 UFO 优艾弗欧 W 达布留 CDMA 西滴艾姆诶 PKO 批凯欧 ChatGPT 恰特基批踢 Google 谷歌 SIM 西姆 Polo 波罗 Q 丘'.split()
    names=dict(zip(words[::2],words[1::2]))
    s=re.sub('[a-zA-Z]+',lambda m:names[m[0]],s)
    s=s.replace(' ','').replace('％','%')
    s=re.sub(r'(\d+)%',r'百分之\1',s).replace('5-4','五比四')
    s=re.sub('[〈〉《》〔〕“”]','',s).replace('——','，').replace('-','，')
    s=s.replace('?','？').replace('!','！').replace('，，','，')
    return s if s.endswith(('。','？','！')) else s+'。'
def spoken(text):
    if text not in mixed: return clean(text)
    parts=[]
    for part in mixed[text].split('|'):
        part=part.strip('，。 ')
        if not part: raise ValueError(text)
        parts.append(part if re.fullmatch('[ァ-ヿ、]+',part) else clean(part))
    if not any(re.search('[ァ-ヶ]',p) for p in parts): raise ValueError(text)
    return 'mix2:'+'|'.join(parts)

if __name__=='__main__':
    # The distributed lexicon uses shei2 in 誰都/誰的 but tokens.txt contains only shui2.
    lex=(model/'lexicon.txt').read_text('utf8').replace('shei2','shui2')
    (root/'mandarin-lexicon.txt').write_text(lex,'utf8')
    cc=OpenCC('t2s')
    cache.mkdir(exist_ok=True)
    rows=json.loads(Path('artifacts/mandarin.json').read_text('utf8'))
    mixed=dict(line.split('\t') for line in Path('data/speech/mandarin-mixed.tsv').read_text('utf8').splitlines())
    plan={s:spoken(s) for row in rows.values() for s in row}
    keys={s:hashlib.sha256(s.encode()).hexdigest() for s in plan.values()}
    Path('artifacts/zh-plan.json').write_text(json.dumps({s:[txt,keys[txt]] for s,txt in plan.items()},ensure_ascii=False),'utf8')
    todo=[(s,k) for s,k in keys.items() if needs_refresh(s) or not (cache/(k+'.mp3')).exists()]
    if '--reverse' in sys.argv: todo.reverse()
    print('Pending',len(todo),flush=True)
    start=time.time()
    errors=0
    if todo:
        with Pool(int(os.environ.get('ZH_WORKERS',8)),init) as pool:
            for i,n in enumerate(pool.imap_unordered(run,todo),1):
                errors+=n
                if i%200==0:print(i,round(time.time()-start,2),errors,flush=True)
    sys.exit(bool(errors))
