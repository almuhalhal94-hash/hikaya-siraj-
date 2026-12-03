#!/usr/bin/env python3
"""يبني «المصحف كاملًا» لقسم قرآني في content/mushaf/:
- index.json: السور الـ١١٤ (الاسم، عدد الآيات، مكية/مدنية، الجزء والصفحة لأول آية، ورقم الحزمة) والقرّاء.
- t<b>.json: نص الآيات كلمةً كلمة (w) وصفحة المصحف لكل آية (p) لحزمة من السور المتتالية، من api.alquran.cloud (quran-uthmani) آليًّا ولا يُكتب باليد.
- f<b>.json: تفسير السعدي «تيسير الكريم الرحمن» بنصه من api.quran.com (المورد 91)، تُنزع منه وسوم HTML فقط.
  ما يجمعه السعدي في موضع واحد لآيات متتالية يُحفظ عند أولها، والآية التي لا موضع لها تتبع ما قبلها.
السور تُجمع في حزم (لا تُقسم سورة) ليبقى التحميل خفيفًا وعدد الملفات قليلًا.
التلاوة لا تُحمَّل هنا: تُبث من verses.quran.com وتوقيت كلماتها من api.quran.com عند الاستماع.
الاستعمال من جذر المستودع: python3 tools/mushaf_build.py"""
import html, json, os, re, ssl, sys, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, os.path.dirname(__file__))
from quran_build import words, BISM  # التقسيم نفسه للكلمات وعلامات الوقف

CACHE = Path('/tmp/mushaf-cache'); OUT = Path('content/mushaf')
ctx = ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt') if os.path.exists('/root/.ccr/ca-bundle.crt') else ssl.create_default_context()
op = urllib.request.build_opener(urllib.request.ProxyHandler(), urllib.request.HTTPSHandler(context=ctx))
nfc = lambda s: unicodedata.normalize('NFC', s)

# القرّاء من api.quran.com/api/v4/resources/recitations، ومسار التلاوة من حقل url في by_chapter.
RECITERS = [
    (7, 'مشاري راشد العفاسي', 'Mishari Rashid al-Afasy', '', 'https://verses.quran.com/Alafasy/mp3/'),
    (6, 'محمود خليل الحصري', 'Mahmoud Khalil Al-Husary', '', 'https://mirrors.quranicaudio.com/everyayah/Husary_64kbps/'),
    (12, 'محمود خليل الحصري', 'Mahmoud Khalil Al-Husary', 'المعلّم', 'https://mirrors.quranicaudio.com/everyayah/Husary_Muallim_128kbps/'),
    (9, 'محمد صديق المنشاوي', 'Mohamed Siddiq al-Minshawi', 'مرتّل', 'https://verses.quran.com/Minshawi/Murattal/mp3/'),
    (8, 'محمد صديق المنشاوي', 'Mohamed Siddiq al-Minshawi', 'مجوّد', 'https://verses.quran.com/Minshawi/Mujawwad/mp3/'),
    (2, 'عبد الباسط عبد الصمد', 'AbdulBaset AbdulSamad', 'مرتّل', 'https://verses.quran.com/AbdulBaset/Murattal/mp3/'),
    (1, 'عبد الباسط عبد الصمد', 'AbdulBaset AbdulSamad', 'مجوّد', 'https://verses.quran.com/AbdulBaset/Mujawwad/mp3/'),
    (3, 'عبد الرحمن السديس', 'Abdur-Rahman as-Sudais', '', 'https://verses.quran.com/Sudais/mp3/'),
    (10, 'سعود الشريم', "Sa'ud ash-Shuraym", '', 'https://verses.quran.com/Shuraym/mp3/'),
    (4, 'أبو بكر الشاطري', 'Abu Bakr al-Shatri', '', 'https://verses.quran.com/Shatri/mp3/'),
    (5, 'هاني الرفاعي', 'Hani ar-Rifai', '', 'https://verses.quran.com/Rifai/mp3/'),
    (11, 'محمد محمود الطبلاوي', 'Mohamed al-Tablawi', '', 'https://mirrors.quranicaudio.com/everyayah/Mohammad_al_Tablaway_128kbps/'),
]

def get(url, name):
    p = CACHE / name
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(op.open(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=90).read())
    return json.loads(p.read_text())

def clean(t):
    t = re.sub(r'<br\s*/?>', '\n', t)
    t = html.unescape(re.sub(r'<[^>]+>', '', t)).replace('\\"', '"')  # علامة هروب زائدة في المصدر
    t = re.sub(r'[ \t]+', ' ', t)
    return re.sub(r'\n\s*\n+', '\n', t).strip()

def tafsir(n, count):
    rows = get(f'https://api.quran.com/api/v4/tafsirs/91/by_chapter/{n}?per_page=300', f'tafsir/{n}.json')['tafsirs']
    got = {int(r['verse_key'].split(':')[1]): clean(r['text']) for r in rows if r['text'].strip()}
    assert 1 in got, n
    return [[a, got[a]] for a in sorted(got) if a <= count]

def main():
    q = get('https://api.alquran.cloud/v1/quran/quran-uthmani', 'quran-uthmani.json')['data']['surahs']
    assert len(q) == 114
    with ThreadPoolExecutor(8) as ex: taf = list(ex.map(lambda s: tafsir(s['number'], len(s['ayahs'])), q))
    text = []
    for s in q:
        n, rows = s['number'], []
        for a in s['ayahs']:
            t = nfc(a['text']); b = nfc(BISM)
            if n not in (1, 9) and a['numberInSurah'] == 1 and t.startswith(b): t = t[len(b):].strip()
            rows.append(words(t.lstrip('\ufeff')))
        text.append({'w': rows, 'p': [a['page'] for a in s['ayahs']]})
    # حزم متتالية بحجم متقارب
    size = [len(json.dumps(r, ensure_ascii=False)) for r in text]; target = sum(size) / 28
    bundle, b, acc = [], 0, 0
    for i, z in enumerate(size):
        if acc and acc + z > target * 1.25: b += 1; acc = 0
        bundle.append(b); acc += z
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('[tf]*.json'): old.unlink()
    dump = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    for k in range(b + 1):
        ids = [i for i in range(114) if bundle[i] == k]
        dump(OUT / f't{k}.json', {str(i + 1): text[i] for i in ids})
        dump(OUT / f'f{k}.json', {str(i + 1): taf[i] for i in ids})
    index = {
        '_note': 'مولَّد آليًّا بـ tools/mushaf_build.py؛ لا يُعدَّل باليد. النص من api.alquran.cloud (quran-uthmani)، وتفسير السعدي «تيسير الكريم الرحمن في تفسير كلام المنان» من api.quran.com (المورد 91) بنصه، والتلاوات تُبث من verses.quran.com وmirrors.quranicaudio.com. b رقم الحزمة: t<b>.json للنص وf<b>.json للتفسير.',
        'reciters': [{'id': i, 'name': ar, 'en': en, 'style': st, 'url': u} for i, ar, en, st, u in RECITERS],
        'surahs': [{'n': s['number'], 'name': s['name'], 'en': s['englishName'], 'type': 'm' if s['revelationType'] == 'Meccan' else 'd',
                    'c': len(s['ayahs']), 'juz': s['ayahs'][0]['juz'], 'page': s['ayahs'][0]['page'], 'b': bundle[i],
                    'sajda': [a['numberInSurah'] for a in s['ayahs'] if a['sajda']]} for i, s in enumerate(q)],
        'juz': [next([s['number'], a['numberInSurah']] for s in q for a in s['ayahs'] if a['juz'] == j) for j in range(1, 31)],
    }
    dump(OUT / 'index.json', index)
    print('حزم:', b + 1, '— الآيات:', sum(len(x['w']) for x in text), '— مواضع التفسير:', sum(map(len, taf)))

if __name__ == '__main__':
    main()
