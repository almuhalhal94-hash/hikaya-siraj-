#!/usr/bin/env python3
"""يبني بيانات «سمّعني» (التسميع بالمايك) في content/mushaf/r<b>.json لكل حزمة من حزم المصحف:
لكل آية: كلمات الرسم الإملائي (quran-simple من api.alquran.cloud، وهو الرسم الذي دُرِّب عليه نموذج ترتيل)
مرمّزةً بمرمّز النموذج (tokenizer.json من tarteel-ai/whisper-base-ar-quran)، ومعها رقم كلمة المصحف العثماني
(t<b>.json) التي تقابلها كل كلمة، ليُلوَّن الصحيح والخطأ على كلمات المصحف نفسها.
الصيغة: {"<سورة>": [[[رموز الكلمة ١], [رموز الكلمة ٢]…], خريطة]…]} والخريطة null إذا تطابق العدد والترتيب.
الاستعمال من جذر المستودع بعد mushaf_build.py: python3 tools/recite_build.py"""
import difflib, glob, json, os, re, ssl, unicodedata, urllib.request
from pathlib import Path
from tokenizers import Tokenizer

CACHE = Path('/tmp/mushaf-cache'); OUT = Path('content/mushaf')
MODEL = 'https://huggingface.co/eventhorizon0/tarteel-ai-onnx-whisper-base-ar-quran/resolve/86aa2ae915f3b11c60b4c031774a7b5123477ba5/onnx/tokenizer.json'
ctx = ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt') if os.path.exists('/root/.ccr/ca-bundle.crt') else ssl.create_default_context()
op = urllib.request.build_opener(urllib.request.ProxyHandler(), urllib.request.HTTPSHandler(context=ctx))

def get(url, name):
    p = CACHE / name
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(op.open(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=120).read())
    return p

nfc = lambda s: unicodedata.normalize('NFC', s)
MARKS = re.compile('[ۖ-ۜ۞۩]')  # علامات الوقف والحزب والسجدة
BISM = nfc('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ')

def skel(w):
    """هيكل الحروف للمقارنة: بلا حركات ولا ألفات ولا همزات، والتاء المربوطة هاء."""
    w = re.sub('[ً-ٰٟۖ-ۭـءۥۦ]', '', unicodedata.normalize('NFKD', w))
    w = re.sub('[ٱأإآءى]', lambda m: 'ي' if m.group() == 'ى' else '', w)
    return re.sub(r'[اۥۦ\s]', '', w).replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')

def mapping(simple, uth):
    """لكل كلمة إملائية رقم الكلمة العثمانية المقابلة (محاذاة على مستوى الحروف)."""
    us = [skel(w) for w in uth]; ss = [skel(w) for w in simple]
    U = ''.join(us); S = ''.join(ss)
    owner = [i for i, w in enumerate(us) for _ in w]
    pos = {}
    for a, b, n in difflib.SequenceMatcher(None, S, U, autojunk=False).get_matching_blocks():
        for k in range(n): pos[a + k] = b + k
    out, c, last = [], 0, 0
    for w in ss:
        hits = [owner[pos[c + k]] for k in range(len(w)) if c + k in pos]
        last = max(last, min(hits) if hits else last); out.append(last); c += len(w)
    return out

def main():
    tk = Tokenizer.from_file(str(get(MODEL, 'asr-tokenizer.json')))
    simple = json.loads(get('https://api.alquran.cloud/v1/quran/quran-simple', 'quran-simple.json').read_text())['data']['surahs']
    index = json.loads((OUT / 'index.json').read_text())
    uth = {}
    for f in glob.glob(str(OUT / 't*.json')): uth.update(json.loads(Path(f).read_text()))
    bundles, odd = {}, 0
    for s in simple:
        n = s['number']; rows = []
        for i, a in enumerate(s['ayahs']):
            # النص كما جاء بلا توحيد يونيكود: النموذج تعلّم الشدة قبل الحركة كما في المصدر
            ws = MARKS.sub('', a['text'].replace('\ufeff', '')).split()
            if n not in (1, 9) and i == 0 and nfc(' '.join(ws[:4])) == BISM: ws = ws[4:]
            u = uth[str(n)]['w'][i]
            m = mapping(ws, u)
            ident = len(ws) == len(u) and m == list(range(len(u)))
            if not ident: odd += 1
            assert m == sorted(m) and m[-1] < len(u), (n, i + 1)
            rows.append([[tk.encode(' ' + w, add_special_tokens=False).ids for w in ws], None if ident else m])
        bundles.setdefault(index['surahs'][n - 1]['b'], {})[str(n)] = rows
    for old in OUT.glob('r*.json'): old.unlink()
    for b, d in bundles.items():
        (OUT / f'r{b}.json').write_text(json.dumps(d, separators=(',', ':')) + '\n', encoding='utf-8')
    print('آيات بخريطة خاصة:', odd, '— حزم:', len(bundles))

if __name__ == '__main__':
    main()
