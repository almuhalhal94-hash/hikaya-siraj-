import os,sys,re,json,subprocess
import numpy as np
sys.path.insert(0,'/tmp/al'); sys.path.insert(0,'/home/claude/hikaya-siraj-/tools')
from ear import logp,PH
H='ًٌٍَُِّْٰ'
V={'َ':'َ','ُ':'ُ','ِ':'ِ','ً':'َن','ٌ':'ُن','ٍ':'ِن'}
MAP={'أ':'ء','إ':'ء','ؤ':'ء','ئ':'ء'}
def g2p(w,start=False):
    w=re.sub('[^ء-ْٰٱ]','',w).replace('ـ','')
    L=[]
    for c in w:
        if c in H: 
            if L: L[-1][1]+=c
        else: L.append([c,''])
    o='';n=len(L)
    for i,(c,h) in enumerate(L):
        nx=L[i+1] if i+1<n else None
        if c=='آ': o+='ءَا'; continue
        if c in 'اٱ':
            if i==0 or (i<=2 and nx and nx[0]=='ل' and i>0 and all(L[j][0] in 'وفبك' for j in range(i))) : 
                if start and i==0: o+='ءَ'
                elif h.strip('ّ') : o+='ء'+''.join(V.get(x,'') for x in h)
                continue
            if h: o+=''.join(V.get(x,'') for x in h); continue
            if i==n-1 and L[i-1][0]=='و': continue
            if 'ً' in L[i-1][1]: continue
            o+='ا'; continue
        if c=='ى': 
            if i and 'ً' in L[i-1][1]: continue
            o+='ا'; continue
        if c=='ل' and not h.strip('ْ') and nx and 'ّ' in nx[1] and i>0: continue
        if c=='ة': o+='ت' if any(x in V for x in h) else 'ه'; o+=''.join(V.get(x,'') for x in h); continue
        if c=='و' and not h and o.endswith('ُ'): o+='ۥ'; continue
        if c=='ي' and not h and o.endswith('ِ'): o+='ۦ'; continue
        o+=MAP.get(c,c); o+=''.join(V.get(x,'') for x in h if x!='ّ')
        if c=='ل' and 'ّ' in h and nx and nx[0]=='ه' and re.search('لل[َّ]+ه',w): o+='ا'
    return o
MERGE={'ن':'ں','م':'۾','ا':'ٲ','ِ':'۪'}
def align(l,words):
    """words: phoneme strings; returns per word (startframe,endframe,score)"""
    ID={c:i+1 for i,c in enumerate(PH)}; l=l.copy()
    for a,b in MERGE.items(): l[:,ID[a]]=np.maximum(l[:,ID[a]],l[:,ID[b]])
    toks=[];own=[]
    for wi,w in enumerate(words):
        for c in w: toks.append(ID[c]); own.append(wi)
    N=len(toks);T=len(l); tk=np.array(toks); E=l[:,tk]; B=l[:,0]
    INF=-1e9
    # states: tok i (A), blank after i (Z); Z0 leading blank idx -1
    A=np.full(N,INF);Z=np.full(N+1,INF); Z[0]=0
    ba=np.zeros((T,N),np.int8); bz=np.zeros((T,N+1),np.int8)
    same=np.r_[False,tk[1:]==tk[:-1]]
    for t in range(T):
        pa=np.r_[INF,A[:-1]]; pa=np.where(same,INF,pa)
        c=np.stack([A,pa,Z[:-1],Z[1:]]); k=c.argmax(0); nA=c[k,np.arange(N)]+E[t]; ba[t]=k
        c2=np.stack([Z,np.r_[INF,A]]); k2=c2.argmax(0); Z=c2[k2,np.arange(N+1)]+B[t]; bz[t]=k2; A=nA
    st=('A',N-1) if A[-1]>Z[-1] else ('Z',N); path=[None]*T
    for t in range(T-1,-1,-1):
        path[t]=st; s,i=st
        if s=='A': st=[('A',i),('A',i-1),('Z',i),('Z',i+1)][ba[t,i]]
        else: st=('Z',i) if bz[t,i]==0 else ('A',i-1)
    fr=[[] for _ in range(N)]
    for t,(s,i) in enumerate(path):
        if s=='A': fr[i].append(t)
    out=[]; global VF; VF={}; global FR; FR={}
    vs={c:[ID[c]] for c in 'َُِ'}
    for i in range(N):
        c=PH[tk[i]-1]
        if c not in 'َُِ' or not fr[i]: continue
        a=max(fr[i-1])+1 if i and fr[i-1] else fr[i][0]; b=(min(fr[i+1]) if i+1<N and fr[i+1] else T)
        a=min(a,fr[i][0]); b=max(b,fr[i][-1]+1); b=min(b,fr[i][-1]+8); a=max(a,fr[i][0]-8)
        FR[(own[i],i-own.index(own[i]))]=(fr[i][0],c)
        sc={x:l[a:b,ID[x]].max() for x in 'َُِ'}
        x=max(sc,key=sc.get)
        if x!=c and sc[x]>-0.7 and sc[x]-sc[c]>2.5: VF.setdefault(own[i],[]).append((i-own.index(own[i]),c,x,sc[x]-sc[c]))
    for wi in range(len(words)):
        ix=[f for i in range(N) if own[i]==wi for f in fr[i]]
        out.append((min(ix),max(ix)))
    return out
QUIET=False
CA={};CF={};WS={}
def ctc(l,toks):
    n=len(toks); S=np.full(2*n+1,-1e9); L=[0]*(2*n+1); L[1::2]=toks; L=np.array(L); S[0]=l[0,0]; S[1]=l[0,L[1]]
    skip=np.zeros(2*n+1,bool); skip[3::2]=L[3::2]!=L[1:-2:2]
    for t in range(1,len(l)):
        a=np.logaddexp(S,np.r_[-1e9,S[:-1]]); a=np.where(skip,np.logaddexp(a,np.r_[-1e9,-1e9,S[:-2]]),a); S=a+l[t,L]
    return np.logaddexp(S[-1],S[-2])
def recheck(sid,ws,res,i,pos,x):
    """score(word with other vowel)-score(as written), heard in isolation, at three playback variants"""
    from ear import mel,run,load
    ID={c:k+1 for k,c in enumerate(PH)}
    if sid not in CA: CA.clear(); CA[sid]=load(f'/tmp/raw/{sid}.wav')
    w=CA[sid]; out=[]
    for ctx in (1,2):
        a=max(0,i-ctx);b=min(len(ws)-1,i+ctx)
        s0=(res[a][0]*320-1600); s1=(res[b][1]+5)*320
        seg=w[max(0,s0):s1]
        for sp in (1.0,1.12):
            y=np.interp(np.arange(0,len(seg)-1,1/sp),np.arange(len(seg)),seg) if sp!=1 else seg
            l=run(mel(np.pad(y,(1600,3200)))).copy()
            for p,q in MERGE.items(): l[:,ID[p]]=np.logaddexp(l[:,ID[p]],l[:,ID[q]])
            P=[ws[j][1] for j in range(a,b+1)]; k=i-a
            t1=[ID[c] for c in ''.join(P)]; o=sum(map(len,P[:k]))+pos; t2=t1[:]; t2[o]=ID[x]
            out.append(ctc(l,t2)-ctc(l,t1))
    return out
def simp(s):
    s=re.sub('[ًا]','',s) if 0 else s
    for a,b in (('ں','ن'),('۾','م'),('ٲ','ا'),('۪','ِ'),('ڇ',''),('ۜ',''),('ـ',''),('ؙ','')): s=s.replace(a,b)
    s=s.replace('ۦ','').replace('ۥ',''); s=re.sub('[َُِا]','',s); 
    return re.sub(r'(.)\1+',r'\1',s)
def ed(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        p=d[:];d[0]=i
        for j,y in enumerate(b,1): d[j]=min(p[j]+1,d[j-1]+1,p[j-1]+(x!=y))
    return d[-1]
from voice_align import norm
def do(sid,verbose=True):
    f=f'/tmp/raw/{sid}.txt'
    if not os.path.exists(f): open(f,'w').write(subprocess.run([sys.executable,'/home/claude/hikaya-siraj-/tools/voice_build.py','text',sid],capture_output=True,text=True,check=True,cwd='/home/claude/hikaya-siraj-').stdout)
    txt=open(f).read()
    ws=[];prev=True
    for w in txt.split():
        ph=g2p(w,prev)
        if ph: ws.append((w,ph)); prev=bool(re.search('[.!؟?:…،»]$',w))
    l=logp(f'/tmp/raw/{sid}.wav'); k=l.argmax(1)
    res=align(l,[p for _,p in ws]); full=[];flags=[]
    for i,((w,p),(a,b)) in enumerate(zip(ws,res)):
        full.append([norm(w),max(0,a*20-40),b*20+60])
        na=res[i-1][1]+1 if i else 0; nb=res[i+1][0] if i+1<len(res) else len(k)
        h='';pv=0
        for t in range(max(na,a-6),min(nb,b+7)):
            if k[t] and k[t]!=pv: h+=PH[k[t]-1]
            pv=k[t]
        d=ed(simp(p),simp(h)); 
        if d>=3 and d/max(1,len(simp(p)))>=.6: flags.append(f'{w}[{h}]@{a*.02:.1f}')
    gaps=[(full[i][0],full[i+1][1]-full[i][2]) for i in range(len(full)-1) if full[i+1][1]-full[i][2]>1700]
    json.dump(full,open(f'/tmp/al/{sid}.full.json','w'),ensure_ascii=False)
    conf=[];CI=[]; quiet=QUIET
    from form import feats
    keys=list(FR); fe=dict(zip(keys,feats(sid,[(FR[k][0]*.02-.005,FR[k][0]*.02+.045) for k in keys])))
    G={}
    for c in 'َُِ':
        X=np.array([fe[k] for k in keys if FR[k][1]==c and fe[k] is not None]); m=np.median(X,0); X=X[np.abs(X-m).max(1)<.6]
        G[c]=(X.mean(0),np.linalg.inv(np.cov(X.T)),np.linalg.slogdet(np.cov(X.T))[1])
    def llr(k,x):
        if fe[k] is None: return None
        g=lambda c:-.5*((fe[k]-G[c][0])@G[c][1]@(fe[k]-G[c][0])+G[c][2])
        return round(float(g(x)-g(FR[k][1])),1)
    for i,v in VF.items():
        for pos,c,x,_ in v:
            r=recheck(sid,ws,res,i,pos,x)
            pw=ws[i][1]; nb=pw[max(0,pos-2):pos+3]
            col=(c+x=='َُ' and re.search('[وضطصظقخغ]',nb)) or (c+x=='َِ' and 'ي' in nb) or (c+x in('ِ'+'َ',) and re.search('[عحهءغخ]',nb) and pos<len(pw)-2)
            if col and min(r)<9: continue
            if min(r)>1.5 and (llr((i,pos),x) or 0)>0: CI.append((i,min(r))); conf.append((ws[i][0],c+'→'+x,'final' if pos>=len(ws[i][1])-2 else 'mid',round(min(r)),'F',llr((i,pos),x),round(full[i][1]/1000,1)))
    if 0: print({c:np.exp(G[c][0]).round() for c in G})
    CF[sid]=[(i,p) for i,p in CI]; WS[sid]=(ws,res)
    if not QUIET: print(sid,f'{len(l)*.02:.0f}s','FLAGS',flags,'GAPS',gaps,'VOW',[c for c in conf if c[3]>=4])
    return full,l
if __name__=='__main__':
    for s in sys.argv[1:]: do(s)
