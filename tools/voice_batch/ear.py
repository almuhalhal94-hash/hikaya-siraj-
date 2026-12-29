import numpy as np, onnxruntime as ort, wave, subprocess, math
PH=['ء','ب','ت','ث','ج','ح','خ','د','ذ','ر','ز','س','ش','ص','ض','ط','ظ','ع','غ','ف','ق','ك','ل','م','ن','ه','و','ي','ا','ۦ','ۥ','َ','ُ','ِ','۪','ـ','ٲ','ڇ','ں','۾','ۜ','ؙ']
so=ort.SessionOptions(); so.intra_op_num_threads=int(__import__("os").environ.get("TH","4"))
S=ort.InferenceSession('/home/claude/hikaya-siraj-/assets/tajweed/stream3.onnx',so)
def filt():
    h=lambda f: f/(200/3) if f<1000 else 15+math.log(f/1000)/(math.log(6.4)/27)
    z=lambda m: m*200/3 if m<15 else 1000*math.exp((math.log(6.4)/27)*(m-15))
    p=[z(h(8000)*i/81) for i in range(82)]; W=np.zeros((80,201))
    for m in range(80):
        lo,c,hi=p[m:m+3]
        for k in range(201):
            f=k*40; W[m,k]=max(0,min((f-lo)/(c-lo),(hi-f)/(hi-c)))*2/(hi-lo)
    return W
W=filt(); H=0.5-0.5*np.cos(2*np.pi*np.arange(400)/400)
def mel(x):
    n=len(x)//160; y=np.pad(x,(200,400)); fr=np.stack([y[t*160:t*160+400] for t in range(n)])*H
    return np.log10(np.maximum((np.abs(np.fft.rfft(fr,axis=1))**2)@W.T,1e-10))
def load(p):
    r=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar','16000','-f','f32le','-'],capture_output=True,check=True).stdout
    return np.frombuffer(r,np.float32)
def run(m):
    q=np.maximum(m,m.max()-8); q=((q+4)/4).T[None].astype(np.float32)
    f={'mel':q,'riwaya':np.zeros(1,np.int64),'at':np.zeros(1,np.int64),'skip':np.zeros(1,np.int64)}
    for i in range(6):
        for k in 'kv': f[f'p{k}{i}']=np.zeros((1,0,512),np.float32)
    return S.run(['logprobs'],f)[0][0]
def logp(p,win=2000,hop=1600):
    m=mel(load(p)); T=len(m); out=[]; a=0; pad=(win-hop)//2
    while True:
        b=min(T,a+win); b-= (b-a)%2
        l=run(m[a:b]); s=0 if a==0 else pad//2; e=len(l) if b>=T-1 else len(l)-pad//2
        out.append(l[s:e])
        if b>=T-1: break
        a+=hop
    return np.concatenate(out)
def greedy(l):
    k=l.argmax(1); o=''; prev=0
    for i in k:
        if i and i!=prev: o+=PH[i-1]
        prev=i
    return o
if __name__=='__main__':
    import sys,time; t=time.time(); l=logp(sys.argv[1]); print(l.shape,time.time()-t); print(greedy(l))
