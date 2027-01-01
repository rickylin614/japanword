"""Generate Mandarin MP3s locally. Run mandarin.cjs first. ZH points to model parent."""
import os,json,re,hashlib,time,sys
from pathlib import Path
from multiprocessing import Pool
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

def run(pair):
    text,key=pair
    target=cache/(key+'.mp3')
    if target.exists() and not needs_refresh(text): return 0
    try:
        r=t.generate(text,speed=.94)
        x=np.asarray(r.samples,dtype=np.float32)
        peak=np.max(abs(x))
        if not .15<len(x)/r.sample_rate<35 or not .01<peak<100: raise ValueError('bad audio')
        enc=lameenc.Encoder()
        enc.set_channels(1)
        enc.set_in_sample_rate(r.sample_rate)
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
    s=re.sub(r'（[^（）]*[ぁ-ヿ][^（）]*）','',s)
    s=re.sub('[ぁ-ヿ「」『』～…·]','',s)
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
if __name__=='__main__':
    # The distributed lexicon uses shei2 in 誰都/誰的 but tokens.txt contains only shui2.
    lex=(model/'lexicon.txt').read_text('utf8').replace('shei2','shui2')
    (root/'mandarin-lexicon.txt').write_text(lex,'utf8')
    cc=OpenCC('t2s')
    cache.mkdir(exist_ok=True)
    rows=json.loads(Path('artifacts/mandarin.json').read_text('utf8'))
    plan={s:clean(s) for row in rows.values() for s in row}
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
