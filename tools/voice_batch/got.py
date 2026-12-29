import json,base64,glob,os,sys
sys.path.insert(0,'/tmp/al')
import align as A, ear
D='/tmp/claude-tool-results/b5fca5f9-89d7-5e30-b8ca-4310057cd684/'
SP='/tmp/al/seen.json'; seen=json.load(open(SP)) if os.path.exists(SP) else {}
def ph(t): return A.simp(''.join(A.g2p(w) for w in t.split()))[:160]
cand={os.path.basename(f)[:-4]:ph(open(f).read()) for f in glob.glob('/tmp/raw/*.txt') if not os.path.exists(f[:-4]+'.wav')}
new=[]
for f in sorted(glob.glob(D+'*blob-*.wav'),key=os.path.getmtime):
    b=os.path.basename(f)
    if b in seen or os.path.getmtime(f)<float(open('/tmp/al/since').read()): continue
    raw=None
    if f.endswith('.wav'): raw=open(f,'rb').read()
    else:
        for it in json.load(open(f)):
            try: d=json.loads(it['text'])
            except Exception: continue
            if 'audio_base64' in d: raw=base64.b64decode(d['audio_base64']); print('left',d['balance_after_usd'])
    if not raw: continue
    open('/tmp/raw/x.wav','wb').write(raw)
    g=A.simp(ear.greedy(ear.logp('/tmp/raw/x.wav')))[:160]
    s=min(cand,key=lambda c:A.ed(cand[c],g)); r=A.ed(cand[s],g)/160
    if r>.45: print('NO MATCH',b,s,r); continue
    os.rename('/tmp/raw/x.wav',f'/tmp/raw/{s}.wav'); seen[b]=s; cand.pop(s); new.append(s); print(b[-14:],s,f'{r:.2f}')
json.dump(seen,open(SP,'w')); print(*new)
