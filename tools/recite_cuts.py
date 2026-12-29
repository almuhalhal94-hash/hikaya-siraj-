#!/usr/bin/env python3
"""يضبط موضع قص التلاوة لجزء من آية بالسماع لا بالتوقيت وحده، ويكتبه في tools/voice/recite_cuts.json (يقرؤه voice_recite.py).

توقيت الكلمات من المصدر يقطع أحيانًا أول حرف أو آخر كلمة، أو يُدخل ما أعاده الشيخ بعد وقفة. هذه الأداة تسمع الآية كلها
بنموذج التسميع، فتعرف أين قيلت الكلمات المعروضة مرة واحدة متصلة، ثم تجرّب القص كل ٢٠ مللي ثانية وتسمع الناتج،
وتختار ما تُسمع فيه كل الكلمات بلا حرف من جارتها، وأهدأه.

  python3 tools/recite_cuts.py سورة:آية:أول:آخر ...      (الأرقام كما يطبعها recite_check.py)
"""
import json, re, sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
import voice_recite as R, recite_check as C

OUT = R.ROOT / 'tools/voice/recite_cuts.json'


def span(h, ref):
    """أقرب مقطع متصل من المسموع إلى المطلوب: لكل صوت مطلوب رقم المسموع المقابل (أو -1)"""
    n, m = len(h), len(ref); cost = lambda c: .5 if c in C.VOW else 1
    D = np.zeros((m + 1, n + 1)); B = np.zeros((m + 1, n + 1), int)
    for j in range(1, m + 1):
        D[j, 0] = D[j - 1, 0] + cost(ref[j - 1]); B[j, 0] = 2
        for i in range(1, n + 1):
            a, b = h[i - 1], ref[j - 1]
            v = (D[j - 1, i - 1] + (0 if a == b else .6 if a in C.VOW and b in C.VOW else 1.3), D[j, i - 1] + cost(a), D[j - 1, i] + cost(b))
            B[j, i] = int(np.argmin(v)); D[j, i] = min(v)
    i = n - int(np.argmin(D[m][::-1])); j, mp = m, [-1] * m
    while j:
        k = B[j, i]
        if k == 0: mp[j - 1] = i - 1; i -= 1; j -= 1
        elif k == 1: i -= 1
        else: j -= 1
    return mp


def find(key):
    s, a, w0, w1 = ref = tuple(map(int, key.split(':')))
    R.QURAN = R.QURAN or R.mushaf()
    R.recitation(s, a, w0, w1)  # يجلب الملف
    x = R.decode(R.CACHE / f'mp3/{s:03d}{a:03d}.mp3'); r = 20 * np.log10(R.rms_frames(x)); top = r.max()
    heard = C.hear(x); h = [c for c, _ in heard]; t = [b for _, b in heard]
    words = C.phones([ref]); plain = [(w, p[0] if len(p) == 1 or k else p[-1]) for k, (w, p) in enumerate(words)]
    flat = [(c, k) for k, (_, p) in enumerate(plain) for c in p]; mp = span(h, [c for c, _ in flat])
    got = [i for i in mp if i >= 0]; i0, i1 = got[0], got[-1]
    first, last = R.edges(x); q = lambda ms: int(ms * R.SR / 1000)
    cutout = lambda b, e: (lambda e: x[q(b):q(e)] * np.concatenate([np.ones(max(0, q(e) - q(b) - q(100))), np.linspace(1, 0, min(q(100), q(e) - q(b)))])[:q(e) - q(b)])(min(e, len(x) * 1000 // R.SR))
    def score(b, e, ws, side):
        l, z, miss, rate, _ = C.compare(C.hear(cutout(b, e)), ws)
        bad = (l if side == 0 else z); lost = [m for m in miss if m.startswith('أول' if side == 0 else 'آخر') or not m.startswith(('أول', 'آخر'))]
        return 10 * len(bad) + 10 * len(lost) + 10 * rate
    toks = [k for k, (_, p) in enumerate(plain)]
    near = lambda k: next((t[mp[j]] for j, (_, kk) in enumerate(flat) if kk == k and mp[j] >= 0), None)
    # النهاية المؤقتة والبداية المؤقتة للسماع: ثلاث كلمات أو أربع تكفي
    b0 = first if i0 == 0 else None; e0 = last + 60 if i1 >= len(h) - 1 and w1 >= len(next(w for ss, aa, w in R.QURAN if (ss, aa) == (s, a))) - 2 else None
    nw = len(words); lo = t[i0 - 1] - 60 if i0 else first; hi = t[i0]
    if b0 is None:
        k = min(3, nw - 1); mid = near(k) if nw > 3 else None; ws = words[:3] if mid else words; e = (mid - 20) if mid else min(last, (t[i1 + 1] if i1 + 1 < len(t) else last))
        c = [(score(b, e, ws, 0) + max(0, r[min(len(r) - 1, b // 10)] - top + 40) / 20, b) for b in range(max(0, lo), hi + 21, 20)]
        b0 = min(c)[1]; sb = min(c)[0]
    else: sb = 0
    if e0 is None:
        k = nw - 3; mid = near(k) if nw > 3 else None; ws = words[-3:] if mid else words; b = max(b0, mid - 60) if mid else b0
        nxt = t[i1 + 1] if i1 + 1 < len(t) else last
        end = min(nxt + 40, t[i1] + 900)
        c = [(score(b, e, ws, 1) + max(0, r[min(len(r) - 1, e // 10)] - top + 40) / 20, e) for e in range(t[i1] + 40, max(end, t[i1] + 61), 20)]
        se = min(c)[0]; e0 = min(e for v, e in c if v < se + .05)
    else: se = 0
    # بداية كل كلمة معروضة من المسموع، وعلامة الوقف تأخذ وقت ما قبلها
    allw = next(w for ss, aa, w in R.QURAN if (ss, aa) == (s, a)); st, k = [], -1
    for z in range(w0, w1 + 1):
        if re.search('[\u0621-\u064a\u0671]', allw[z]): k += 1
        v = near(k); st.append(max(0, (v - b0) if v is not None else (st[-1] if st else 0)))
    st[0] = 0
    return key, {'cut': [int(b0), int(e0)], 'words': [int(v) for v in st]}, round(float(sb), 2), round(float(se), 2), C.compare(C.hear(cutout(b0, e0)), words)


if __name__ == '__main__':
    T = json.loads(OUT.read_text()) if OUT.exists() else {}
    with Pool(4) as p:
        for key, v, sb, se, (l, z, miss, rate, _) in p.imap(find, sys.argv[1:]):
            T[key] = v; print(key, v['cut'], 'قص', sb, se, '| زائد', f'«{l}» «{z}»', 'ناقص', miss, round(rate, 2))
    OUT.write_text(json.dumps(T, ensure_ascii=False, indent=0) + '\n')
