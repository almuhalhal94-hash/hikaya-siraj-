#!/usr/bin/env python3
"""يسمع كل تلاوة مركّبة في الحكايات بنموذج التسميع نفسه (assets/tajweed) ويقارن أصواتها بأصوات الآية المعروضة كلمةً كلمة.

  pip install onnxruntime numpy praat-parselmouth
  python3 tools/recite_check.py [id ...]     (بلا معرّف = كل ما فيه recite، ومعها خيارات الأسئلة التي نصها آية)

يطبع ما يحتاج نظرًا فقط: صوت زائد أول القطعة أو آخرها (من كلمة مجاورة)، وكلمة ناقصة، وصوت حول التلاوة في وقفتها.
"""
import json, re, sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
import voice_recite as R

ROOT = R.ROOT
PH = 'ء ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي ا ۦ ۥ َ ُ ِ ۪ ـ ٲ ڇ ں ۾ ۜ ؙ'.split()
VOW = set('اۥۦَُِ۪ـٲڇؙ')


def filters():
    h2m = lambda f: f / (200 / 3) if f < 1000 else 15 + np.log(f / 1000) / (np.log(6.4) / 27)
    m2h = lambda m: m * 200 / 3 if m < 15 else 1000 * np.exp((np.log(6.4) / 27) * (m - 15))
    p = [m2h(h2m(8000) * i / 81) for i in range(82)]; f = np.arange(201) * 40.
    return np.stack([np.maximum(0, np.minimum((f - p[m]) / (p[m + 1] - p[m]), (p[m + 2] - f) / (p[m + 2] - p[m + 1]))) * 2 / (p[m + 2] - p[m]) for m in range(80)])


FB, SESS = filters(), None


def logits(x):
    """x عند 16000 (أقل من 28 ث) ← لوغاريتم الاحتمال لكل ٢٠ مللي ثانية"""
    global SESS
    if SESS is None:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = 1
        SESS = ort.InferenceSession(str(ROOT / 'assets/tajweed/stream3.onnx'), o, providers=['CPUExecutionProvider'])
    T = len(x) // 320 * 2
    y = np.pad(x, (200, 400)); han = .5 - .5 * np.cos(2 * np.pi * np.arange(400) / 400)
    fr = np.stack([y[t * 160:t * 160 + 400] * han for t in range(T)])
    m = np.log10(np.maximum((np.abs(np.fft.rfft(fr, axis=1)) ** 2) @ FB.T, 1e-10)); top = m.max() - 8
    m = np.vstack([(np.maximum(m, top) + 4) / 4, np.full((12, 80), (top + 4) / 4)]).T[None].astype(np.float32)
    i = lambda n: np.array([n], np.int64)
    feed = {'mel': m, 'riwaya': i(0), 'at': i(0), 'skip': i(0)}
    for a in SESS.get_inputs():
        if a.name not in feed: feed[a.name] = np.zeros((1, 0, 512), np.float32)
    return SESS.run(['logprobs'], feed)[0][0]


def hear(x44):
    """[(صوت، زمنه ms)] مع دمج المكرر"""
    import subprocess
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(R.SR), '-ac', '1', '-i', '-', '-ar', '16000', '-f', 'f32le', '-'], input=x44.astype(np.float32).tobytes(), capture_output=True, check=True)
    x = np.frombuffer(r.stdout, np.float32); out, a = [], 0
    while a < len(x):
        b = len(x)
        if b - a > 26 * 16000:  # القطع عند أهدأ موضع
            e = np.convolve(x[a + 16 * 16000:a + 26 * 16000] ** 2, np.ones(3200), 'same'); b = a + 16 * 16000 + int(e.argmin())
        if b - a > 1600:
            k = logits(x[a:b]).argmax(1); prev = 0
            for q, c in enumerate(k):
                if c and c != prev and not (out and out[-1][0] == PH[c - 1]): out.append((PH[c - 1], a // 16 + q * 20))
                prev = c
        a = b
    return out


def squash(s): return re.sub(r'(.)\1+', r'\1', s)


H = {}
def phones(refs):
    """[(الكلمة، أصواتها)] للكلمات المعروضة بأشكالها: ابتداء ووصل ووقف"""
    for p in (ROOT / 'content/mushaf').glob('h*.json') if not H else []: H.update(json.loads(p.read_text()))
    out = []
    for s, a, w0, w1 in refs:
        toks = next(w for ss, aa, w in R.QURAN if (ss, aa) == (s, a))
        real = [i for i, t in enumerate(toks) if re.search('[\u0621-\u064a\u0671]', t)]
        d = [w for w in H[str(s)][a - 1] if isinstance(w, list)]; assert len(d) == len(real), (s, a, len(d), len(real))
        ks = [k for k in range(len(real)) if w0 <= real[k] <= w1]
        for k in ks:
            w = d[k]; alt = {squash(w[0][0])}  # الوصل، ومعه الابتداء لأول كلمة والوقف لآخرها
            if k == ks[0] and w[2]: alt.add(squash(w[2][0]))
            if k == ks[-1] and w[1]: alt.add(squash(w[1][0]))
            out.append((toks[real[k]], sorted(alt)))
    return out


def compare(heard, words):
    """أقرب الأشكال الجائزة إلى المسموع"""
    best = None
    pick = [i for i, (_, a) in enumerate(words) if len(a) > 1]; now = [a[0] for _, a in words]
    for i in pick or [0]:
        for f in words[i][1] if words else []:
            t = now[:i] + [f] + now[i + 1:]; r = match(heard, [(w, p) for (w, _), p in zip(words, t)])
            if best is None or r[3] < best[3]: best, keep = r, t
        now = keep
    return (*best, ''.join(now))


def match(heard, words):
    """محاذاة: أصوات زائدة أولًا وآخرًا، والكلمات التي لم تُسمع، ونسبة الخلاف"""
    ref = [(c, i) for i, (_, p) in enumerate(words) for c in p]; h = [c for c, _ in heard]
    n, m = len(h), len(ref); cost = lambda c: .5 if c in VOW else 1
    D = np.zeros((n + 1, m + 1)); B = np.zeros((n + 1, m + 1), int)
    for i in range(1, n + 1): D[i, 0] = D[i - 1, 0] + cost(h[i - 1]); B[i, 0] = 1
    for j in range(1, m + 1): D[0, j] = D[0, j - 1] + cost(ref[j - 1][0]); B[0, j] = 2
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            a, b = h[i - 1], ref[j - 1][0]
            s = 0 if a == b else .6 if a in VOW and b in VOW else 1.3
            v = (D[i - 1, j - 1] + s, D[i - 1, j] + cost(a), D[i, j - 1] + cost(b)); k = int(np.argmin(v)); D[i, j] = v[k]; B[i, j] = k
    i, j, hit, mt = n, m, [0.] * len(words), []
    while i or j:
        k = B[i, j]
        if k == 0:
            if h[i - 1] == ref[j - 1][0]: hit[ref[j - 1][1]] += 1; mt.append(i - 1)
            i -= 1; j -= 1
        elif k == 1: i -= 1
        else: j -= 1
    first, last = (min(mt), max(mt)) if mt else (n, -1)
    miss = [w for (w, p), k in zip(words, hit) if k < .6 * len(p)]
    if h and mt:  # أول حرف وآخر حرف من المعروض: هل سُمعا؟
        if ref[0][0] not in h[:first + 2]: miss.insert(0, 'أول حرف: ' + words[0][0])
        tail = [c for c, _ in ref if c not in VOW][-1]
        if tail not in h[last - 2 if last > 1 else 0:]: miss.append('آخر حرف: ' + words[-1][0])
    return ''.join(h[:first]), ''.join(h[last + 1:]), miss, D[n, m] / max(1, m)


def job(a):
    name, src, r0, r1, words = a
    x = R.decode(ROOT / src); q = lambda ms: int(ms * R.SR / 1000)
    lv = lambda y: 20 * np.log10(np.sqrt((y ** 2).mean()) + 1e-9) if len(y) else -99
    side = max(lv(x[q(max(0, r0 - 420)):q(r0 - 30)]), lv(x[q(r1 + 60):q(r1 + 500)])) if r1 else -99
    heard = hear(x[q(r0):q(r1 + 40)] if r1 else x)
    a, b, miss, rate, text = compare(heard, words)
    return name, a, b, miss, rate, side, ''.join(c for c, _ in heard), text


def jobs(ids):
    R.QURAN = R.mushaf(); out = []
    V = json.load(open(ROOT / 'content/voice.json')); S = {s['id']: s for s in json.load(open(ROOT / 'content/stories.json'))['stories']}
    for sid in ids or [k for k in V if k[0] != '_']:
        e, st = V[sid], S[sid]
        clips = [(f's{i + 1}', c, st['scenes'][i]['text']) for i, c in enumerate(e['scenes'])]
        for k, n, t in (('q', 'choice', st.get('choice', {}).get('question')), ('lesson', 'lesson', st.get('lesson'))):
            if e.get(n): clips.append((k, e[n], t))
        for k, c, t in clips:
            for (r0, r1), g in zip(c.get('recite', []), R.runs(t)):
                refs = [r for b in g for r in R.locate(b.split(' '))]
                ws = [w for r in refs for w in phones([r])]
                out.append((f'{sid}/{k} ' + ' '.join('%d:%d[%d-%d]' % r for r in refs), c['src'], r0, r1, ws))
        o = (e.get('options') or {}).get('o1', {})
        if o.get('ref'): out.append((f'{sid}/o1 {o["ref"]}', o['src'], 0, 0, phones([tuple(o['ref'])])))
    return out


if __name__ == '__main__':
    J = jobs(sys.argv[1:]); bad = 0
    with Pool(4) as p:
        for n, a, b, miss, rate, side, h, r in p.imap(job, J, chunksize=4):
            if a or b or miss or rate > .15 or side > -50:
                bad += 1; print(f'{n}\n   زائد أولًا «{a}» آخرًا «{b}» ناقص {miss} خلاف {rate:.2f} حول {side:.0f}dB\n   سُمع  {h}\n   النص {r}')
    print(f'فُحصت {len(J)} تلاوة، وتحتاج نظرًا {bad}')
