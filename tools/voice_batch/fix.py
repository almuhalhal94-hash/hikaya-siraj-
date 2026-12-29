"""plan <ids>: writes /tmp/raw/F<k>.txt (joined units) + F<k>.json ; apply F<k> <wav>"""
import sys,json,re,wave,os
sys.path.insert(0,'/tmp/al')
import numpy as np, align as A
from concurrent.futures import ProcessPoolExecutor
R='/tmp/raw/'
def rd(p):
    w=wave.open(p); return np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)
def wr(p,x):
    w=wave.open(p,'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(np.clip(x,-32768,32767).astype(np.int16).tobytes()); w.close()
def quiet(x,a,b):
    a,b=int(a),int(b)
    if b-a<960: return (a+b)//2
    e=np.convolve(x[a:b]**2,np.ones(480)/480,'valid'); return a+240+int(np.argmin(e))
def units(sid,lim=4):
    A.do(sid); ws,res=A.WS[sid]; n=len(ws); br=[0]
    for i in range(1,n):
        if re.search('[.!؟?:،»-]$',ws[i-1][0]) and res[i][0]-res[i-1][1]>=9: br.append(i)
    br.append(n); bad={}
    for i,p in A.CF[sid]:
        if p>=lim: bad.setdefault(max(b for b in br if b<=i),[]).append(i)
    return [dict(sid=sid,a=a,b=min(b for b in br if b>a),bad=v,text=' '.join(w for w,_ in ws[a:min(b for b in br if b>a)])) for a,v in sorted(bad.items())]
def plan(k,ids):
    A.QUIET=False; U=[u for s in ids for u in units(s)]
    t='\n\n'.join(u['text'].lstrip('«').rstrip('-') for u in U)
    open(R+k+'.txt','w').write(t); json.dump(U,open(R+k+'.json','w'),ensure_ascii=False); print('\nUNITS',len(U),'chars',len(t),f'${len(t)*.00011:.3f}'); print(t)
def apply(k):
    U=json.load(open(R+k+'.json')); 
    if not os.path.exists(R+k+'.wav'): raise SystemExit('no wav')
    A.QUIET=True; A.do(k); ws,res=A.WS[k]; x=rd(R+k+'.wav'); j=0; by={}
    err={i:p for i,p in A.CF[k]}
    for u in U:
        m=u['b']-u['a']; e=[(ws[i][0],round(err[i])) for i in range(j,j+m) if i in err]
        u['new']=(j,j+m,e); u['ok']=sum(q for _,q in e)<max(3,0) or len(e)<len(u['bad']) and max(q for _,q in e)<6; j+=m
        by.setdefault(u['sid'],[]).append(u)
    assert j==len(ws),(j,len(ws))
    for s,us in by.items():
        A.do(s); w0,r0=A.WS[s]; y=rd(R+s+'.wav'); 
        import shutil
        if not os.path.exists(R+s+'.orig.wav'): shutil.copy(R+s+'.wav',R+s+'.orig.wav')
        for u in sorted(us,key=lambda u:-u['a']):
            if not u['ok']: print('  STILL',s,u['new'][2]); continue
            a,b,_=u['new']
            def cut(z,r,p,q): # sample bounds around words p..q-1
                S=lambda f:f*480
                l=quiet(z,S(r[p-1][1]+3) if p else 0,S(r[p][0])-240) if p or S(r[p][0])>960 else 0
                h=quiet(z,S(r[q-1][1]+3),S(r[q][0])-240) if q<len(r) else len(z)
                return l,h
            l,h=cut(x,res,a,b); L,Hh=cut(y,r0,u['a'],u['b'])
            seg=x[l:h].copy()
            # keep original leading/trailing silence length
            on=lambda z:np.where(np.abs(z)>250)[0]
            o=on(seg); seg=seg[max(0,o[0]-480):o[-1]+720]; oo=on(y[L:Hh]); 
            rm=lambda z:np.sqrt(np.mean(z[np.abs(z)>250]**2)); seg*=np.clip(rm(y[L:Hh])/rm(seg),.6,1.6)
            f=np.linspace(0,1,240); seg[:240]*=f; seg[-240:]*=f[::-1]
            y=np.concatenate([y[:L+max(0,oo[0]-480)],seg,y[L+oo[-1]+720:] if L+oo[-1]+720<len(y) else y[:0]])
        wr(R+s+'.wav',y); A.QUIET=False; A.do(s); A.QUIET=True
if __name__=='__main__':
    if sys.argv[1]=='plan': plan(sys.argv[2],sys.argv[3:])
    else: apply(sys.argv[2])
