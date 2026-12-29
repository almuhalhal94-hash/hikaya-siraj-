import sys; sys.path.insert(0,'/tmp/al')
import numpy as np, parselmouth as pm
def feats(sid,pts):
    """pts: list (t0,t1,label) -> (F1,F2) logs"""
    s=pm.Sound(f'/tmp/raw/{sid}.wav'); f=s.to_formant_burg(time_step=.005,max_number_of_formants=5,maximum_formant=5500)
    out=[]
    for a,b in pts:
        v=[(f.get_value_at_time(1,t),f.get_value_at_time(2,t)) for t in np.arange(a,b,.005)]
        v=[x for x in v if x[0]==x[0] and x[1]==x[1] and 150<x[0]<1200]
        out.append(np.log(np.median(v,0)) if len(v)>=3 else None)
    return out
