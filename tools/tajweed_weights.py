"""يضع أوزانًا مدرَّبة في النسخة المكمَّمة المنشورة نفسها.

  python3 tools/tajweed_weights.py new.safetensors model-int8.onnx out.onnx <model.safetensors الأصلي>
"""
import sys,onnx,numpy as np
from onnx import numpy_helper as N
from safetensors.numpy import load_file
new,ref=load_file(sys.argv[1]),load_file(sys.argv[4]);m=onnx.load(sys.argv[2]);g=m.graph;I={i.name:i for i in g.initializer};D={}
for k,v in ref.items():D.setdefault(tuple(v.shape),[]).append((k,v,0));(v.ndim==2 and D.setdefault(tuple(v.T.shape),[]).append((k,v.T,1)))
nq=nf=0
for i in list(g.initializer):
    a=N.to_array(i);nm=i.name
    if nm.endswith('_quantized'):
        b=nm[:-10];s,z=N.to_array(I[b+'_scale']),N.to_array(I[b+'_zero_point']);f=(a.astype('f4')-z.astype('f4').reshape(-1,*[1]*(a.ndim-1)) if z.size>1 and a.shape[0]==z.size else a.astype('f4')-z.astype('f4'))*(s.reshape(-1,*[1]*(a.ndim-1)) if s.size>1 and a.shape[0]==s.size else s)
        k,_,t=min(D[tuple(a.shape)],key=lambda x:np.abs(x[1]-f).mean());assert np.corrcoef(ref[k].T.ravel() if t else ref[k].ravel(),f.ravel())[0,1]>.99,(nm,k)
        w=new[k].T if t else new[k]
        if nq==0:print(nm,a.dtype,s.shape,z.reshape(-1)[:3])
        if s.size>1:
            ax=next(q for q in range(a.ndim) if a.shape[q]==s.size) if a.shape[0]!=a.shape[-1] or a.ndim>2 else 1
            sh=[1]*a.ndim;sh[ax]=-1;red=tuple(q for q in range(a.ndim) if q!=ax);S=np.abs(w).max(red)/127;Z=z
        else:
            if a.dtype==np.uint8:lo,hi=min(0,w.min()),max(0,w.max());S=np.array((hi-lo)/255,'f4').reshape(s.shape);Z=np.array(np.round(-lo/S),a.dtype).reshape(z.shape)
            else:S=np.array(np.abs(w).max()/127,'f4').reshape(s.shape);Z=z
            sh=[1]*a.ndim
        lim=np.iinfo(a.dtype);q=np.clip(np.round(w/S.reshape(sh))+Z.astype('f4').reshape(sh),lim.min,lim.max).astype(a.dtype)
        i.CopyFrom(N.from_array(q,nm));I[b+'_scale'].CopyFrom(N.from_array(S.astype('f4').reshape(s.shape),b+'_scale'));I[b+'_zero_point'].CopyFrom(N.from_array(Z.astype(z.dtype),b+'_zero_point'));nq+=1
    elif a.dtype==np.float32 and a.size>40 and not nm.endswith('_scale'):
        k=nm[2:] if nm.startswith('m.') else None
        if k not in new:
            c=[x for x in D.get(tuple(a.shape),[]) if np.allclose(x[1],a,atol=1e-5)];
            if nm=='taf_w':k='heads.tafkheem_or_taqeeq.weight';i.CopyFrom(N.from_array(np.ascontiguousarray(new[k].T),nm));nf+=1;continue
            if not c:print('؟',nm,a.shape);continue
            k=c[0][0];w=new[k].T if c[0][2] else new[k]
        else:w=new[k]
        i.CopyFrom(N.from_array(np.ascontiguousarray(w),nm));nf+=1
onnx.save(m,sys.argv[3]);print('مكمّم',nq,'عادي',nf,len(new))
