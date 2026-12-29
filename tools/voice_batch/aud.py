import sys,json,os
sys.path.insert(0,'/tmp/al')
import numpy as np, align as A, ear
from fix import units
A.QUIET=False
ID={c:k+1 for k,c in enumerate(A.PH)}
def drop(sid):
    ws,res=A.WS[sid]; w=ear.load(f'/tmp/raw/{sid}.wav'); out=[]
    import re
    for i in FL:
        a=max(0,i-2); b=min(len(ws)-1,i+2); seg=w[max(0,res[a][0]*320-1600):(res[b][1]+5)*320]
        l=ear.run(ear.mel(np.pad(seg,(1600,3200)))).copy()
        for p,q in A.MERGE.items(): l[:,ID[p]]=np.logaddexp(l[:,ID[p]],l[:,ID[q]])
        P=[ws[j][1] for j in range(a,b+1)]; T=lambda P:[ID[c] for c in ''.join(P)]
        f=A.ctc(l,T(P)); g=A.ctc(l,T(P[:i-a]+P[i-a+1:]))
        out.append((i,ws[i][0],round(float(f-g),1),round(float(f)/len(T(P)),2)))
    return out
for sid in sys.argv[1:]:
    import io,contextlib,re
    s=io.StringIO()
    with contextlib.redirect_stdout(s): A.do(sid)
    fl=re.findall(r"'(\S+?)\[[^\]]*\]@([\d.]+)'",s.getvalue().split('GAPS')[0])
    ws,res=A.WS[sid]; FL=[min((abs(res[i][0]*.02-float(t)),i) for i in range(len(ws)) if ws[i][0]==w)[1] for w,t in fl]
    d=drop(sid); json.dump(dict(cf=[(i,ws[i][0],float(p)) for i,p in A.CF[sid]],fl=d),open(f'/tmp/raw/{sid}.aud','w'),ensure_ascii=False)
