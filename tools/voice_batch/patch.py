import json,sys
s=sys.argv[1];p=f'/home/claude/hikaya-siraj-/tools/voice/{s}.full.json'
M={'zaynalabidin-alsajjada':('عليا','علي'),'rajul-yasin':('ياسين','يس'),'ummmusa-altabut':('فيا','في')}
if s in M:
    w=json.load(open(p));a,b=M[s]
    for x in w:
        if x[0]==a: x[0]=b
    json.dump(w,open(p,'w'),ensure_ascii=False)
