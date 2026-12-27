"""تدريب إضافي لنموذج التسميع (على المعالج، بلا كرت شاشة): يسمع ما نُطق لا ما تتوقعه الآية.

  TAJWEED_BASE=<مجلد tajweed-v2: modeling.py وmodel.safetensors> TAJWEED_DATA=<مجلد البيانات> \\
  python3 tools/tajweed_train.py out.safetensors 520 5e-5 3 [بداية.safetensors]

البيانات: w/<id>.wav (١٦ ك.هـ أحادي)، وT0.jsonl وT1.jsonl بسطور {id, s: ما نُطق بأبجدية الأصوات, p: ثقة كل صوت}، وex.json أرقام
مقاطع القياس التي لا يُتدرب عليها. ما نُطق كتبه نموذج كبير مفتوح (uabbas79/quran-phoneme-w2v-bert، MIT) على تلاوات متعلمين
(RetaSy، CC BY 4.0) وقرّاء (fawazahmed0/quran-audio، CC0). أكثر من نصف التدريب مقاطع قصيرة أو مخلوطة الترتيب، فلا يعتمد النموذج على حفظ الآية.
النموذج المنشور = متوسط أوزان مرحلتين (٢٠٠ خطوة، ثم ٥٢٠ من بعدها).
"""
import torch,json,sys,os,random,time,numpy as np,soundfile as sf,torch.nn.functional as F,copy
BASE=os.environ['TAJWEED_BASE'];DATA=os.environ['TAJWEED_DATA']
sys.path.insert(0,BASE); from modeling import HifzStudent,PHONEMES
from transformers import WhisperConfig,WhisperFeatureExtractor
from transformers.models.whisper.modeling_whisper import WhisperEncoder
from safetensors.torch import load_file,save_file
out,steps,lr,th=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]),int(sys.argv[4]);init=sys.argv[5] if len(sys.argv)>5 else BASE+'/model.safetensors'
torch.set_num_threads(th);random.seed(3);np.random.seed(3);torch.manual_seed(3)
cfg=WhisperConfig(d_model=512,encoder_layers=6,encoder_attention_heads=8,encoder_ffn_dim=2048,decoder_layers=1,num_mel_bins=80);cfg._attn_implementation='sdpa'
def mk(p):
    m=HifzStudent(WhisperEncoder(cfg));r=m.load_state_dict(load_file(p),strict=False);assert not r.missing_keys,r;return m.eval()
old=mk(BASE+'/model.safetensors');net=mk(init)
for p in old.parameters():p.requires_grad_(False)
for p in net.enc.embed_positions.parameters():p.requires_grad_(False)
fx=WhisperFeatureExtractor(feature_size=80);ID={c:i+1 for i,c in enumerate(PHONEMES)}
V=set('اۥۦَُِ');OB=set('تدطقكبءجسشفخحصثذزظضعغهلمنرويڇ')
def mel(a): return fx(a[:len(a)//320*320],sampling_rate=16000,padding=False,truncation=False,return_tensors='np').input_features[0]
def lp(m,a):
    with torch.inference_mode(): return m.heads['phonemes'](m.encode(torch.from_numpy(mel(a))[None],riwaya=torch.zeros(1,dtype=torch.long)))[0].log_softmax(-1).numpy()
def align(L,y):
    # أعلى مسار CTC: موضع ذروة كل صوت
    T,n=len(L),len(y);S=2*n+1;z=[0]*S;z[1::2]=y;D=np.full((T,S),-1e9,'f4');B=np.zeros((T,S),'i1');D[0,0]=L[0,0];D[0,1]=L[0,z[1]];z=np.array(z)
    same=np.zeros(S,bool);same[2:]=z[2:]==z[:-2];odd=np.arange(S)%2==1
    for t in range(1,T):
        a=D[t-1];b=np.concatenate([[-1e9],a[:-1]]);c=np.concatenate([[-1e9,-1e9],a[:-2]]);c=np.where(odd&~same,c,-1e9);M=np.stack([a,b,c]);k=M.argmax(0);B[t]=k;D[t]=M[k,np.arange(S)]+L[t,z]
    s=S-1 if D[-1,-1]>D[-1,-2] else S-2
    if D[-1,s]<-1e8:return None
    pk=[None]*n
    for t in range(T-1,-1,-1):
        if s%2:pk[s//2]=pk[s//2] or [t,t];pk[s//2][0]=t
        s-=int(B[t,s])
    return None if any(p is None for p in pk) else pk
def cuts(a,y,s,L):
    """مواضع قطع طبيعية: هبوط الصوت بين حركة وحرف ساكن بعدها غير مشدد"""
    P=align(L,y)
    if P is None:return None
    e=np.sqrt(np.convolve(a**2,np.ones(160)/160,'same')+1e-9);C=[(0,0)]
    for i in range(1,len(s)):
        if s[i-1] in V and s[i] in OB and not(i+1<len(s) and s[i+1]==s[i]):
            x,z=P[i-1][1]*320+160,P[i][1]*320+320;z=min(z,len(a)-1)
            if z-x<480:continue
            k=x+int(e[x:z].argmin());
            if e[k]<.4*e[max(0,x-800):x+800].max() and k-C[-1][1]>1500:C.append((i,k))
    C.append((len(s),len(a)));return C
files={};
EX=set(json.load(open(DATA+'/ex.json')))
def pool():
    R=[]
    for f in ['T0','T1']:
        for l in open(f'{DATA}/{f}.jsonl'):
            try:j=json.loads(l)
            except Exception:continue
            if j['id'] in EX or len(j['s'])<4 or np.mean(j['p'])<.62 or not os.path.exists(f"{DATA}/w/{j['id']}.wav"):continue
            q=np.array(j['p']);R.append((j['id'],j['s'],1.0 if (q>.45).mean()>.97 else .5))
    return R
CC={}
def item(j):
    if j[0] not in CC:
        a,_=sf.read(f'{DATA}/w/{j[0]}.wav',dtype='float32');a=a/max(.05,abs(a).max())*.5;CC[j[0]]=[a.astype('f2'),None]
    return CC[j[0]][0].astype('f4')
def aug(a):
    if random.random()<.35:
        r=random.uniform(.9,1.12);a=np.interp(np.arange(0,len(a)-1,r),np.arange(len(a)),a).astype('f4')
    a=np.concatenate([np.zeros(random.randint(1600,8000),'f4'),a,np.zeros(random.randint(800,4800),'f4')])
    if random.random()<.6:
        n=np.random.randn(len(a)).astype('f4');
        if random.random()<.6:n=np.convolve(n,np.ones(6)/6,'same').astype('f4')
        a=a+n*(np.sqrt((a**2).mean())/(n.std()+1e-6))*10**(-random.uniform(8,32)/20)
    return a*random.uniform(.2,1.8)
def make(R):
    j=random.choice(R);a=item(j);s=j[1];w=j[2];r=random.random()
    if r<.42:return aug(a),s,w,0
    y=[ID[c] for c in s]
    if CC[j[0]][1] is None:CC[j[0]][1]=cuts(a,y,s,lp(old,a)) or 0
    C=CC[j[0]][1]
    if not C or len(C)<4:return aug(a),s,w,0
    G=[(a[C[i][1]:C[i+1][1]],s[C[i][0]:C[i+1][0]]) for i in range(len(C)-1)]
    if r<.55: # مقطع قصير بلا سياق
        n=random.randint(1,3);i=random.randint(0,len(G)-n);G=G[i:i+n]
    else:
        random.shuffle(G);G=G[:random.randint(3,9)]
    f=np.linspace(0,1,96,dtype='f4');z=G[0][0].copy()
    for g,_ in G[1:]:
        if len(g)<200 or len(z)<200:z=np.concatenate([z,g]);continue
        g=g.copy();g[:96]*=f;z[-96:]*=f[::-1];z=np.concatenate([z[:-96],z[-96:]+g[:96],g[96:]])
    return aug(z),''.join(x for _,x in G),w,1
P=[p for p in net.parameters() if p.requires_grad];opt=torch.optim.AdamW(P,lr=lr,weight_decay=.01)
ema=copy.deepcopy(net);R=pool();print('clips',len(R),flush=True);t0=time.time();A=[];CT=[]
for st in range(steps):
    if st%100==0:R=pool()
    for g in opt.param_groups:g['lr']=lr*min(1,(st+1)/60)*(.5+.5*np.cos(np.pi*st/steps))*.95+lr*.02
    B=[make(R) for _ in range(12)];M=[mel(b[0]) for b in B];T=max(m.shape[1] for m in M);T+=T%2
    X=torch.full((len(B),80,T),-1.);n=torch.tensor([m.shape[1] for m in M])
    for i,m in enumerate(M):X[i,:,:m.shape[1]]=torch.from_numpy(m)
    z=torch.zeros(len(B),dtype=torch.long);h=net.encode(X,n,z);l=net.heads['phonemes'](h).log_softmax(-1);ln=(n+1)//2
    Y=[torch.tensor([ID[c] for c in b[1]]) for b in B]
    c=F.ctc_loss(l.transpose(0,1),torch.cat(Y),ln,torch.tensor([len(y) for y in Y]),blank=0,reduction='none',zero_infinity=True)/torch.tensor([len(y) for y in Y])
    with torch.no_grad():ho=old.encode(X,n,z);to=old.heads['tafkheem_or_taqeeq'](ho).softmax(-1)
    k=torch.arange(l.shape[1])[None]<ln[:,None];kd=-(to*net.heads['tafkheem_or_taqeeq'](h).log_softmax(-1)).sum(-1)[k].mean()
    loss=(c*torch.tensor([b[2] for b in B])).mean()+.3*kd
    opt.zero_grad();loss.backward();torch.nn.utils.clip_grad_norm_(P,1.);opt.step()
    d=min(.995,(st+1)/(st+10))
    with torch.no_grad():
        for a,b in zip(ema.parameters(),net.parameters()):a.lerp_(b,1-d)
    for b,x in zip(B,c.tolist()):(CT if b[3] else A).append(x)
    if st%50==49:print(st+1,'كامل %.3f مقطّع %.3f kd %.3f'%(np.mean(A),np.mean(CT),kd.item()),'%.0fs'%(time.time()-t0),len(R),flush=True);A=[];CT=[]
    if st%400==399 or st==steps-1:save_file({k:v.contiguous().clone() for k,v in ema.state_dict().items()},out)
