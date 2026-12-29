import sys,json,re
sys.path.insert(0,'/tmp/al'); import align as A
from concurrent.futures import ProcessPoolExecutor
DR=-10
def un(sid):
    A.QUIET=True; d=json.load(open(f'/tmp/raw/{sid}.aud')); drop={i for i,w,s,f in d['fl'] if s<DR}; bad={i for i,w,p in d['cf'] if p>=7}|drop
    if not bad: return []
    A.do(sid); ws,res=A.WS[sid]; n=len(ws); br=[0]
    for i in range(1,n):
        if re.search('[.!؟?:،»-]$',ws[i-1][0]) and res[i][0]-res[i-1][1]>=9 and i not in drop and i-1 not in drop: br.append(i)
    br.append(n); g={}
    for i in sorted(bad): g.setdefault(max(b for b in br if b<=i),[]).append(i)
    o=[]
    for a,v in sorted(g.items()):
        b=min(x for x in br if x>a); o.append(dict(sid=sid,a=a,b=b,bad=v,drop=[ws[i][0] for i in v if i in drop],text=' '.join(w for w,_ in ws[a:b])))
    return o
if __name__=='__main__':
    ids=json.load(open('/tmp/order.json'))
    with ProcessPoolExecutor(4) as ex: U=[u for x in ex.map(un,ids) for u in x]
    ch=[[]];n=0
    for u in U:
        t=len(u['text'])+2
        if n+t>2300: ch.append([]);n=0
        ch[-1].append(u);n+=t
    for i,c in enumerate(ch,1):
        T='\n\n'.join(u['text'].lstrip('«').rstrip('-') for u in c); open(f'/tmp/raw/G{i}.txt','w').write(T); json.dump(c,open(f'/tmp/raw/G{i}.json','w'),ensure_ascii=False)
        print(f'== G{i}',len(c),len(T)); print(T)
    for u in U:
        if u['drop']: print('DROP',u['sid'],u['drop'],'|',u['text'][:90])
