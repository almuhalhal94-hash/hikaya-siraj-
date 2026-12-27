#!/usr/bin/env python3
"""يرتّب «المصحف كاملًا» على مصحف المدينة النبوية (مجمع الملك فهد، ٦٠٤ صفحات، ١٥ سطرًا): يضيف إلى content/mushaf/t<b>.json
- p: صفحة كل آية، و l: سطورها [سطر أول كلمة، ثم رقم كل كلمة يبدأ بها سطر جديد] (والرقم الذي يساوي عدد الكلمات لرقم الآية وحده).
وإلى index.json: page لكل سورة، و pages: أول آية في كل صفحة [السورة، الآية].
الصفحة والسطر لكل كلمة من api.quran.com (page_number وline_number).
ويستبدل بنص الكلمات (w) النص نفسه بترميز مجمع الملك فهد (text_qpc_hafs) الذي كُتب له خط assets/fonts/uthmanic-hafs.woff2،
بعد مقابلته بنصنا كلمةً كلمة على الحروف، وينقل إليه مواضع ألوان التجويد في h<b>.json.
الاستعمال من جذر المستودع، آخر الثلاثة دائمًا: mushaf_build.py ثم tajweed_build.py ثم python3 tools/mushaf_lines.py"""
import json, re, subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT, CACHE = Path('content/mushaf'), Path('/tmp/mushaf-cache/pages')

def page(p):
    f = CACHE / f'{p}.json'
    if not f.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        subprocess.run(['curl', '-sSf', '--retry', '3', '-o', str(f), f'https://api.quran.com/api/v4/verses/by_page/{p}?words=true&word_fields=line_number,text_qpc_hafs,char_type_name&per_page=50'], check=True)
    d = json.loads(f.read_text()); assert d['pagination']['total_pages'] == 1
    return d['verses']

LETTER = re.compile('[\u0621-\u063a\u0641-\u064a\u0671\u06e5\u06e6\u06e7]')
SAME = str.maketrans('يأإآئؤۧ', 'ىاااىوۦ')

def groups(w):
    """كل حرف مع ما عليه: [[الحرف، البداية، النهاية]…]"""
    at = [m.start() for m in LETTER.finditer(w)]
    return [[w[i].translate(SAME), i, j] for i, j in zip(at, at[1:] + [len(w)])]

def move(old, new, colours):
    """ينقل مواضع الألوان من كتابة الكلمة القديمة إلى الجديدة، ويتحقق أن الحروف هي هي"""
    if old == '۞': return colours
    a, b = groups(old), groups(new)
    x, y = ([g[0] for g in k] for k in (a, b))
    # الهمزة تُكتب هنا حرفًا وهناك علامةً على حرفها أو العكس («ءَا» و«أٓ»)، وما سواها يجب أن يتطابق
    bare = lambda k: ''.join(g for g in k if g != 'ء')
    if bare(x) == 'ىصىحبى' and bare(y) == 'ىصحبى': y.insert(2, 'ى'); b.insert(2, b[1])  # «يصاحبي» في يوسف بلا ياء في مصحف المدينة
    assert bare(x) == bare(y), (old, new)
    to, n = {}, 0
    for k, g in enumerate(x):
        if g == 'ء' and (n >= len(y) or y[n] != 'ء'): to[k] = min(n, len(y) - 1); continue
        while y[n] == 'ء' and g != 'ء': n += 1
        to[k] = n; n += 1
    out = []
    for code, i, j in colours:
        hit = [to[k] for k, g in enumerate(a) if g[1] < j and g[2] > i]; assert hit, (old, i, j)
        out.append([code, b[hit[0]][1], b[hit[-1]][2]])
    return out

def main():
    with ThreadPoolExecutor(8) as ex: verses = {v['verse_key']: v['words'] for vs in ex.map(page, range(1, 605)) for v in vs}
    assert len(verses) == 6236
    dump = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    index = json.loads((OUT / 'index.json').read_text()); first = {}
    for b in sorted({s['b'] for s in index['surahs']}):
        f, fh = OUT / f't{b}.json', OUT / f'h{b}.json'; data, tones = json.loads(f.read_text()), json.loads(fh.read_text())
        for s, sura in data.items():
            sura['p'], sura['l'] = [], []
            for a, ours in enumerate(sura['w'], 1):
                ws = verses[f'{s}:{a}']; pg = {w['page_number'] for w in ws}; assert len(pg) == 1, (s, a)
                pg = pg.pop(); lines = [w['line_number'] for w in ws]
                q = [w['text_qpc_hafs'].strip() for w in ws if w['char_type_name'] == 'word']
                if ours[0] == '۞': lines.insert(0, lines[0]); q.insert(0, '۞')          # علامة الربع كلمة عندنا
                if (s, a) == ('37', 130): lines.insert(2, lines[2]); q[2:] = q[2].split()     # «إل ياسين» كلمة واحدة عندهم
                assert len(lines) == len(ours) + 1, (s, a, len(lines), len(ours))
                if (s, a) == ('17', 7): q = [ours[u].replace('وا۟', 'واْ') if 'سُۥٓ' in ours[u] else x for u, x in enumerate(q)]  # الواو الصغيرة سقطت من ترميزهم
                if ours != q:
                    for u, tone in enumerate(tones[s][a - 1]):
                        if tone: tone[3] = move(ours[u], q[u], tone[3])
                        else: move(ours[u], q[u], [])
                    sura['w'][a - 1] = q
                row = [lines[0]]
                for i in range(1, len(lines)):
                    if lines[i] != lines[i - 1]: assert lines[i] == lines[i - 1] + 1, (s, a); row.append(i)
                sura['p'].append(pg); sura['l'].append(row); first.setdefault(pg, [int(s), a])
        dump(f, data); dump(fh, tones)
        for s in index['surahs']:
            if str(s['n']) in data: s['page'] = data[str(s['n'])]['p'][0]
    assert sorted(first) == list(range(1, 605))
    index['bism'] = ' '.join(w['text_qpc_hafs'] for w in verses['1:1'] if w['char_type_name'] == 'word')
    index['pages'] = [first[p] for p in range(1, 605)]
    dump(OUT / 'index.json', index)
    print('604 صفحة، و', sum(len(json.loads((OUT / f't{b}.json').read_text())) for b in {s['b'] for s in index['surahs']}), 'سورة')

if __name__ == '__main__': main()
