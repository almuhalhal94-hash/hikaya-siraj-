#!/usr/bin/env python3
"""يبني content/mushaf/h<b>.json: كيف تُنطق كل كلمة في المصحف برواية حفص، وأحكام التجويد فيها حرفًا حرفًا.

  pip install quran-transcript   (رخصة MIT، «الرسم الصوتي للقرآن»)
  python3 tools/tajweed_build.py [رقم سورة…]

الشكل: {سورة: [آية: [كلمة: [وصل, وقف, ابتداء, ألوان]]]}
  وصل    [أصوات, [[حكم, من, إلى, سابقة؟]…]] الكلمة موصولة بما قبلها وما بعدها
  وقف    مثلها إذا وقف القارئ عليها؛ ابتداء إذا ابتدأ بها (0 إن لم تختلف عن الوصل)
  ألوان  [[حكم, من حرف, إلى حرف]…] على نص المصحف المعروض (الوقف على رؤوس الآي)
الأصوات بأبجدية النموذج (الحركة في المد تتكرر بعددها، ں إخفاء، ۾ إقلاب أو إخفاء شفوي، ڇ قلقلة).
الأحكام: n طبيعي، m منفصل، t متصل، l لازم، a عارض، e لين، g غنة المشدد، i إدغام بغنة، j إدغام بلا غنة،
  k إخفاء، q إقلاب، s إخفاء شفوي، y إدغام شفوي، z إظهار حلقي، Q قلقلة، H تفخيم، R ترقيق، S شدة، w سكت.
"""
import json, pathlib, sys, difflib, unicodedata
from concurrent.futures import ProcessPoolExecutor
from quran_transcript import Aya, quran_phonetizer, MoshafAttributes

root = pathlib.Path(__file__).resolve().parent.parent
M = root / 'content/mushaf'
MOSHAF = MoshafAttributes(rewaya='hafs', madd_monfasel_len=4, madd_mottasel_len=4, madd_mottasel_waqf=4, madd_aared_len=4)
LONG, HAR = set('اۥۦ'), set('َُِ')
TANWIN = set('ًࣰٌࣱٍࣲ')
THROAT = set('ءهعحغخ')
HEAVY = set('خصضغطقظ')
SKIP = {'۞', '۩'}

def phon(words):
    """أصوات العبارة، ومدى كل كلمة فيها، ومصدر كل صوت (كلمة، حرف)، وصفة التفخيم لكل صوت"""
    text = ' '.join(words)
    o = quran_phonetizer(text, MOSHAF, remove_spaces=False)
    ph, owner = o.phonemes, [None] * len(o.phonemes)
    wi, ci, vanish = 0, 0, []
    for c, m in zip(text, o.mappings):
        if c == ' ': wi += 1; ci = 0; continue
        if m.deleted or m.pos[1] <= m.pos[0]:
            if c == 'ن' or c in TANWIN: vanish.append((wi, ci))
            elif c == 'م': vanish.append((wi, ci))
        for x in range(*m.pos): owner[x] = (wi, ci)
        ci += 1
    # التنوين المدغم: بقيت حركته وذهبت نونه
    own = {}
    for k, w in enumerate(owner):
        if w: own[w] = own.get(w, '') + ph[k]
    for wi, w in enumerate(words[:-1]):
        for ci, c in enumerate(w):
            if c in TANWIN and not set(own.get((wi, ci), '') + own.get((wi, ci + 1), '')) & set('نںم۾') : vanish.append((wi, ci))
    heavy, x = {}, 0
    flat = [k for k, c in enumerate(ph) if c != ' ']
    for s in o.sifat:
        for _ in s.phonemes:
            heavy[flat[x]] = s.tafkheem_or_taqeeq; x += 1
    assert x == len(flat), (text, x, len(flat))
    sounds = [(ph[k], owner[k], heavy[k]) for k in flat]
    last = (0, 0)
    for k, (c, w, h) in enumerate(sounds):  # صوت بلا مصدر يلحق بما قبله
        if w is None: sounds[k] = (c, last, h)
        last = sounds[k][1]
    return sounds, set(vanish)

def units(words, sounds, vanish, stop):
    """أحكام العبارة: [(حكم، من، إلى، الكلمة المسؤولة)]"""
    U, n, i = [], len(sounds), 0
    nun_gone = {w for w, c in vanish if words[w][c] != 'م' and c >= len(words[w].rstrip('ا')) - 4}
    while i < n:
        c, (w, ci), hv = sounds[i]
        j = i
        while j < n and sounds[j][0] == c: j += 1
        L, nxt = j - i, sounds[j] if j < n else None
        after = sounds[j + 1][0] if j + 1 < n else None
        src = words[w][ci]
        if c in LONG and L >= 2:
            if L >= 6: k = 'l'
            elif L >= 4:
                if nxt and nxt[0] == 'ء': k = 't' if nxt[1][0] == w else 'm'
                else: k = 'a'
            elif L == 3: k = 'l'
            else: k = 'n'
            U.append((k, i, j, w))
        elif c in 'وي' and L >= 3 and i and sounds[i - 1][0] == 'َ' and sounds[i - 1][1][0] == w and not (nxt and nxt[0] in HAR):
            U.append(('e' if L < 5 and j >= n - 2 and stop else 'l' if src not in 'وي' else 'e', i, j, w))
        elif c == 'ں': U.append(('k', i, j, w))
        elif c == '۾': U.append(('s' if src == 'م' else 'q', i, j, w))
        elif c == 'ڇ': U.append(('Q', i, j, w))
        elif c == 'ۜ': U.append(('w', i, j, w))
        elif c in 'نم' and L >= 3:
            p = w - 1 if ci <= 1 else None
            if p is not None and p in nun_gone and i and sounds[i - 1][1][0] != w: U.append(('i', i, j, p))
            elif src in 'ن' + ''.join(TANWIN) and w + 1 < len(words) and nxt and nxt[1][0] == w + 1 and c == 'م': U.append(('i', i, j, w))
            elif nxt and nxt[1][0] != w and w + 1 < len(words): U.append(('y' if src == 'م' else 'i', i, j, w))
            elif p is not None and (p, len(words[p]) - 1) in vanish or (p is not None and any(a == p and words[a][b] == 'م' for a, b in vanish)): U.append(('y', i, j, p))
            else: U.append(('g', i, j, w))
        elif c in 'يو' and L >= 3: U.append(('i', i, j, w - 1 if ci <= 1 and w and (w - 1) in nun_gone else w))
        elif c not in LONG and c not in HAR and L == 2:
            p = w - 1
            if c in 'لر' and ci <= 1 and w and p in nun_gone: U.append(('j', i, j, p))
            else: U.append(('S', i, j, w))
        elif c == 'ن' and L == 1 and nxt and nxt[0] in THROAT and (nxt[1][0] != w or src == 'ن'): U.append(('z', i, j, w))
        # التفخيم والترقيق: حروف الاستعلاء، والراء، ولام لفظ الجلالة
        allah = c == 'ل' and L == 2 and ''.join(x for x in words[w] if not COMB(x)).endswith('لله')
        if c in HEAVY: U.append(('H', i, j, w))
        elif c == 'ر' or (c == 'ل' and hv == 'mofakham') or allah: U.append(('H' if hv == 'mofakham' else 'R', i, j, w))
        i = j
    return U

def form(words, k, stop):
    """شكل الكلمة k داخل العبارة"""
    sounds, vanish = phon(words)
    U = units(words, sounds, vanish, stop)
    mine = [x for x, s in enumerate(sounds) if s[1][0] == k]
    if not mine: return ['', []], sounds, U, vanish
    a, b = mine[0], mine[-1] + 1
    out = [[c, s - a, e - a] + ([1] if w == k - 1 else []) for c, s, e, w in U if a <= s < b]
    return [''.join(s[0] for s in sounds[a:b]), out], sounds, U, vanish


COMB = lambda c: unicodedata.combining(c) or c in 'ٰۥۦۭۢۖۗۚۛۜۘۙ۟۠ۡۢ۬ٓٔـ'
COLOR = set('mtlaegijkqsyQHRwnz')
def colors(words, k, sounds, U, vanish, shown):
    q = words[k]; mp = {}
    for tag, a, b, c, d in difflib.SequenceMatcher(None, q, shown, autojunk=False).get_opcodes():
        for x in range(a, b): mp[x] = min(c + (x - a), max(c, d - 1)) if d > c else c
    res = []
    def put(code, chars):
        if not chars: return
        a, b = min(chars), max(chars) + 1
        while a > 0 and COMB(shown[a]) and shown[a] not in 'ۥۦ': a -= 1
        while b < len(shown) and (COMB(shown[b]) and shown[b] not in 'ۥۦ'): b += 1
        res.append([code, a, b])
    for c, s, e, w in U:
        if c == 'S': continue
        chars = [mp[sounds[x][1][1]] for x in range(s, e) if sounds[x][1][0] == k and sounds[x][1][1] in mp]
        if c == 'Q' and w == k and s and sounds[s - 1][1][0] == k: chars.append(mp[sounds[s - 1][1][1]])
        if w == k and not chars or (c in 'ijy' and w == k):  # الحرف الذي اختفى في الإدغام
            chars = [mp[b] for a, b in vanish if a == k and b in mp and b >= len(q.rstrip('ا')) - 4] or chars
        if w == k: put(c, [min(x, len(shown) - 1) for x in chars])
    return res

def row_forms(row, ws):
    return [f for w, r in zip(ws, row) if w.startswith('فِر') for f in r[:3] if f]

def build(n):
    idx = json.load(open(M / 'index.json'))['surahs'][n - 1]
    shown = json.load(open(M / f"t{idx['b']}.json"))[str(n)]['w']
    assert not any('\u06e1' in w for ws in shown for w in ws), 'شغّل mushaf_build.py أولًا، ثم هذا، ثم mushaf_lines.py'
    A = [Aya(n, a + 1).get().uthmani.replace('بَعْدَ مَا', 'بَعْدَمَا').split(' ') if (n, a + 1) in ((2, 181), (8, 6), (13, 37)) else Aya(n, a + 1).get().uthmani.split(' ') for a in range(idx['c'])]
    flat = [(a, w) for a, ws in enumerate(A) for w in ws]
    W = [w for _, w in flat]
    vis = [[k for k, w in enumerate(ws) if w not in SKIP] for ws in shown]
    out, i = [], 0
    for a, ws in enumerate(A):
        assert len(vis[a]) == len(ws), (n, a + 1, shown[a], ws)
        row = [0] * len(shown[a])
        for j, w in enumerate(ws):
            lo, hi = max(0, i - 2), min(len(W), i + 3)
            C, sn, U, V = form(W[lo:hi], i - lo, hi == len(W))
            S, sn2, U2, V2 = form(W[lo:i + 1], i - lo, True)
            B = form(W[i:hi], 0, hi == len(W))[0]
            end = j == len(ws) - 1
            col = colors(W[lo:i + 1], i - lo, sn2, U2, V2, shown[a][vis[a][j]]) if end else colors(W[lo:hi], i - lo, sn, U, V, shown[a][vis[a][j]])
            row[vis[a][j]] = [C, 0 if S == C else S, 0 if B == C else B, col]
            i += 1
        out.append(row)
    if n == 26: # «فِرْق» في الشعراء 63: في رائها الوجهان، فلا يُحكم على تفخيمها ولا ترقيقها
        for form in row_forms(out[62], shown[62]): form[1] = [u for u in form[1] if not (u[0] in 'HR' and form[0][u[1]] == 'ر')]
    return n, out

if __name__ == '__main__':
    todo = [int(x) for x in sys.argv[1:]] or list(range(1, 115))
    idx = json.load(open(M / 'index.json'))['surahs']
    with ProcessPoolExecutor(4) as ex:
        got = dict(ex.map(build, sorted(todo, key=lambda n: -idx[n - 1]['c'])))
    packs = {}
    for n in todo: packs.setdefault(idx[n - 1]['b'], []).append(n)
    for b, ns in packs.items():
        f = M / f'h{b}.json'
        cur = json.load(open(f)) if f.exists() else {}
        cur.update({str(n): got[n] for n in ns})
        f.write_text(json.dumps(dict(sorted(cur.items(), key=lambda x: int(x[0]))), ensure_ascii=False, separators=(',', ':')))
        print(f.name, f.stat().st_size)
