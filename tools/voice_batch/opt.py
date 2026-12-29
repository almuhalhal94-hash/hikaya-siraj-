"""opt.py O1 ... : يقص خيارات الأسئلة من التسجيل المجمّع ويحوّلها لصوت الراوي -> assets/voice/<id>/o1|o2.mp3 ؛ يطبع json للمدد"""
import sys,json,re,subprocess,os,tempfile
sys.path.insert(0,'/tmp/al'); sys.path.insert(0,'/home/claude/hikaya-siraj-/tools')
import numpy as np, align as A, voice_build as V, parselmouth as pm
from fix import rd,wr,quiet
from parselmouth.praat import call
R='/home/claude/hikaya-siraj-/'; A.QUIET=True
for k in sys.argv[1:]:
    A.do(k); ws,res=A.WS[k]; src=f'/tmp/raw/{k}.wav'; U=json.load(open(f'/tmp/raw/{k}.json'))
    c=call(pm.Sound(src),'Change gender',75,600,1.15,275,1.1,1.0); t=f'/tmp/raw/{k}.c.wav'; t2=f'/tmp/raw/{k}.d.wav'; c.save(t,'WAV')
    subprocess.run(['ffmpeg','-v','error','-y','-i',t,'-af','highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=7','-ac','1','-ar','24000','-c:a','pcm_s16le',t2],check=True)
    x=rd(src); y=rd(t2); assert abs(len(x)-len(y))<2400,(len(x),len(y))
    V.SR=24000; j=0; cuts=[0]; n=[]
    for u in U:
        m=sum(1 for w in u[2].split() if A.g2p(w)); j+=m; n.append(j)
    assert j==len(ws),(k,j,len(ws))
    for q in n[:-1]: cuts.append(V.quiet_cut(x,res[q-1][1]*20+60,res[q][0]*20-20))
    cuts.append(len(y)); out={}
    for (s,o,txt),a,b in zip(U,cuts,cuts[1:]):
        g,_=V.trim(y[a:b],160)
        on=g[np.abs(g)>300]; r=np.sqrt(np.mean(on**2)); g=g*np.clip(3600/r,.6,1.8); pk=np.abs(g).max(); g*=min(1,27500/pk)
        f=np.linspace(0,1,360); g[:360]*=f; g[-360:]*=f[::-1]
        w=f'/tmp/raw/{k}.e.wav'; wr(w,g); d=f'assets/voice/{s}/{o}.mp3'
        subprocess.run(['ffmpeg','-v','error','-y','-i',w,'-ac','1','-ar','44100','-c:a','libmp3lame','-b:a','56k',R+d],check=True)
        out.setdefault(s,{})[o]={'src':d,'ms':V.duration(R+d)}
    json.dump(out,open(f'/tmp/raw/{k}.out','w')); L=[v['ms'] for s in out.values() for v in s.values()]; print(k,len(L),min(L),max(L))
