// عامل التسميع: يعمل في الخلفية فلا تتجمد الواجهة. نموذج ترتيل (whisper-base المدرَّب على القرآن، مكمَّم)
// يُحمَّل مرة واحدة ويُحفظ في ذاكرة المتصفح، ثم يعمل داخل الجهاز بلا إنترنت ولا يُرسل صوت الطفل إلى أي مكان.
// الملفات في assets/asr يولّدها tools/asr_build.py من النموذج الأصلي: المشفّر يقبل طولًا متغيّرًا (فالمقطع القصير
// أسرع بكثير من نافذة الثلاثين ثانية كاملة)، ومفاتيح الانتباه للمشفّر تُحسب مرة واحدة (cross_kv)، والمفكّك بذاكرة
// الخطوات السابقة، ومفرداته مقصورة على رموز العربية (١١١٧ رمزًا من ٥١٨٦٥) فتصير كل خطوة أسرع بعشرات المرات.
import * as ort from '../../assets/vendor/ort/ort.wasm.min.mjs';

ort.env.wasm.wasmPaths = new URL('../../assets/vendor/ort/', import.meta.url).href;
ort.env.wasm.numThreads = 1;

const CACHE = 'siraj-asr-1';
let enc = null, ckv = null, dec = null, vocab = null, toNew = null, SOT, AR, TRANSCRIBE, NOTS, EOT, SPACE;

// ——— التحميل مع نسبة التقدّم، ومن ذاكرة المتصفح إن سبق ———
async function grab(url, onBytes) {
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) { const b = await hit.arrayBuffer(); onBytes(b.byteLength); return b; } } catch {}
  const res = await fetch(url);
  if (!res.ok) throw new Error('http ' + res.status);
  const reader = res.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.byteLength; onBytes(value.byteLength); }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.byteLength; }
  try { await cache?.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); } catch {}
  return buf.buffer;
}

async function load({ base, files, total }) {
  let done = 0, last = 0;
  const tick = n => { done += n; const now = Date.now(); if (now - last > 120) { last = now; postMessage({ type: 'progress', done, total }); } };
  const [e, c, d, v] = await Promise.all(files.map(f => grab(base + f, tick)));
  postMessage({ type: 'progress', done: total, total, stage: 'init' });
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  enc = await ort.InferenceSession.create(new Uint8Array(e), opt);
  ckv = await ort.InferenceSession.create(new Uint8Array(c), opt);
  dec = await ort.InferenceSession.create(new Uint8Array(d), opt);
  const list = JSON.parse(new TextDecoder().decode(v)); // [[الرقم الأصلي، نص الرمز]…] بترتيب المفكّك
  vocab = list.map(x => x[1]); toNew = new Map(list.map((x, k) => [x[0], k]));
  [SOT, AR, TRANSCRIBE, NOTS, EOT, SPACE] = [50258, 50272, 50359, 50363, 50257, 220].map(id => toNew.get(id));
}

// ——— فك الرموز إلى نص (ترميز البايتات في GPT-2) ———
const U2B = (() => {
  const bs = []; for (let i = 33; i <= 126; i++) bs.push(i); for (let i = 161; i <= 172; i++) bs.push(i); for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = bs.slice(); let n = 0;
  for (let b = 0; b < 256; b++) if (!bs.includes(b)) { bs.push(b); cs.push(256 + n++); }
  const m = new Map(); bs.forEach((b, i) => m.set(String.fromCharCode(cs[i]), b)); return m;
})();
const utf8 = new TextDecoder();
function detok(ids) {
  const bytes = [];
  for (const id of ids) for (const ch of vocab[id]) bytes.push(U2B.get(ch));
  return utf8.decode(new Uint8Array(bytes));
}

// ——— طيف ميل اللوغاريتمي كما في Whisper (n_fft 400، hop 160، 80 حزمة، 30 ثانية) ———
const N = 400, HOP = 160, BINS = 201, MELS = 80, FRAMES = 3000, SAMPLES = 480000;
const HANN = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
const COS = new Float64Array(N), SIN = new Float64Array(N);
for (let i = 0; i < N; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = -Math.sin(2 * Math.PI * i / N); }
const FILTERS = (() => { // مرشّحات ميل بطريقة slaney كما في librosa
  const hz2mel = f => f < 1000 ? f / (200 / 3) : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27);
  const mel2hz = m => m < 15 ? m * 200 / 3 : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15));
  const top = hz2mel(8000), pts = Array.from({ length: MELS + 2 }, (_, i) => mel2hz(top * i / (MELS + 1)));
  const W = Array.from({ length: MELS }, () => new Float32Array(BINS));
  for (let m = 0; m < MELS; m++) {
    const lo = pts[m], c = pts[m + 1], hi = pts[m + 2], norm = 2 / (hi - lo);
    for (let k = 0; k < BINS; k++) { const f = k * 8000 / (BINS - 1); W[m][k] = Math.max(0, Math.min((f - lo) / (c - lo), (hi - f) / (hi - c))) * norm; }
  }
  return W;
})();
// تحويل فورييه سريع مختلط الأساس لطول 400 = 2⁴ × 5²
function fft(re, im, n, stride, off, outR, outI, oo) {
  if (n === 1) { outR[oo] = re[off]; outI[oo] = im[off]; return; }
  const p = n % 2 === 0 ? 2 : 5, m = n / p, tr = new Float64Array(n), ti = new Float64Array(n);
  for (let r = 0; r < p; r++) fft(re, im, m, stride * p, off + r * stride, tr, ti, r * m);
  const step = N / n;
  for (let k = 0; k < m; k++) for (let q = 0; q < p; q++) {
    const kk = k + q * m; let sr = 0, si = 0;
    for (let r = 0; r < p; r++) {
      const idx = (r * kk * step) % N, c = COS[idx], s = SIN[idx], xr = tr[r * m + k], xi = ti[r * m + k];
      sr += xr * c - xi * s; si += xr * s + xi * c;
    }
    outR[oo + kk] = sr; outI[oo + kk] = si;
  }
}
function logMel(audio, F) {
  const len = Math.min(audio.length, SAMPLES), x = new Float32Array(SAMPLES + N);
  for (let i = 0; i < len; i++) x[i + N / 2] = audio[i];
  for (let i = 1; i <= N / 2; i++) x[N / 2 - i] = x[N / 2 + i]; // انعكاس في البداية (والنهاية صفر لأن الحشو صمت)
  const mel = new Float32Array(MELS * F), fr = new Float64Array(N), zi = new Float64Array(N), oR = new Float64Array(N), oI = new Float64Array(N), pw = new Float64Array(BINS);
  const used = Math.min(F, Math.ceil((len + N) / HOP) + 1);
  let max = -Infinity;
  for (let t = 0; t < F; t++) {
    if (t < used) {
      for (let i = 0; i < N; i++) fr[i] = x[t * HOP + i] * HANN[i];
      zi.fill(0); fft(fr, zi, N, 1, 0, oR, oI, 0);
      for (let k = 0; k < BINS; k++) pw[k] = oR[k] * oR[k] + oI[k] * oI[k];
    }
    for (let m = 0; m < MELS; m++) {
      let v = 0;
      if (t < used) { const w = FILTERS[m]; for (let k = 0; k < BINS; k++) v += w[k] * pw[k]; }
      const l = Math.log10(Math.max(v, 1e-10)); mel[m * F + t] = l; if (l > max) max = l;
    }
  }
  for (let i = 0; i < mel.length; i++) mel[i] = (Math.max(mel[i], max - 8) + 4) / 4;
  return mel;
}

// ——— مطابقة الكلمات: هيكل الحروف بلا حركات ولا ألفات ولا همزات (نفسه في tools/recite_build.py) ———
const skel = w => w.normalize('NFKD').replace(/[ً-ٰٟۖ-ۭـء]/g, '')
  .replace(/[ٱأإآ]/g, '').replace(/ى/g, 'ي').replace(/[اۥۦ\s]/g, '').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
function lev(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// تسامح يسير: حرف واحد في الكلمة الطويلة لا يُعدّ خطأ (قد يكون من النموذج لا من الطفل)
// والوصل: تنوين آخر الآية يُنطق نونًا (ضبحًا ← ضبحن)، والتاء المربوطة تاءً (نعمةً ← نعمتن)
const wasl = w => w.length < 4 ? w : w.replace(/ن$/, '').replace(/ت$/, 'ه'); // لا يُمسّ القصير (مَن/ما)
const same = (a, b) => a === b || wasl(a) === wasl(b) || wasl(wasl(a)) === wasl(b) || wasl(a) === wasl(wasl(b))
  || (Math.min(a.length, b.length) >= 5 && lev(a, b) <= 1);

// ——— الفك الجشِع خطوة خطوة بذاكرة المفاتيح ———
async function greedy(h, maxTok) {
  const kv = await ckv.run({ encoder_hidden_states: h });
  const feeds = {};
  for (let i = 0; i < 6; i++) {
    feeds[`past_key_values.${i}.encoder.key`] = kv[`present.${i}.encoder.key`];
    feeds[`past_key_values.${i}.encoder.value`] = kv[`present.${i}.encoder.value`];
    feeds[`past_key_values.${i}.decoder.key`] = new ort.Tensor('float32', new Float32Array(0), [1, 8, 0, 64]);
    feeds[`past_key_values.${i}.decoder.value`] = new ort.Tensor('float32', new Float32Array(0), [1, 8, 0, 64]);
  }
  let cur = [SOT, AR, TRANSCRIBE, NOTS];
  const out = [];
  while (out.length < maxTok) {
    feeds.input_ids = new ort.Tensor('int64', BigInt64Array.from(cur, BigInt), [1, cur.length]);
    const r = await dec.run(feeds);
    const lg = r.logits.data, V = r.logits.dims[2], row = (cur.length - 1) * V;
    let best = 0, bv = -Infinity;
    for (let v = 0; v < V; v++) {
      if (!out.length && (v === EOT || v === SPACE)) continue; // كما في begin_suppress_tokens
      if (lg[row + v] > bv) { bv = lg[row + v]; best = v; }
    }
    for (let i = 0; i < 6; i++) { // ذاكرة الخطوة التالية
      for (const kind of ['key', 'value']) { feeds[`past_key_values.${i}.decoder.${kind}`].dispose?.(); feeds[`past_key_values.${i}.decoder.${kind}`] = r[`present.${i}.decoder.${kind}`]; }
    }
    r.logits.dispose?.();
    if (best === EOT) break;
    out.push(best); cur = [best];
    // حماية من التكرار الدائري
    if (out.length > 40) { const a = out.slice(-15).join(), b = out.slice(-30, -15).join(); if (a === b) break; }
  }
  return detok(out).trim();
}

// محاذاة كلمات القراءة على كلمات النص: لكل كلمة من النص حالها، والنهاية حيث توقف الطفل
// back: كلمات مراجعة قبل الموضع الحالي، يجوز أن يبدأ الطفل من أيٍّ منها (إعادة آية لتصحيحها)
function align(heard, target, back = 0) {
  const H = heard.map(skel), T = target.map(w => skel(detok(w.map(id => toNew.get(id)))));
  const n = H.length, m = T.length, INF = 1e9;
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF)), B = Array.from({ length: n + 1 }, () => new Int8Array(m + 1));
  D[0][0] = 0;
  for (let j = 1; j <= m; j++) { D[0][j] = Math.max(0, j - back); B[0][j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 0; j <= m; j++) {
    let v = D[i - 1][j] + 1, b = 1; // كلمة زائدة (تكرار أو تردد)
    if (j > 0) {
      const ok = same(H[i - 1], T[j - 1]);
      const sv = D[i - 1][j - 1] + (ok ? 0 : 1); if (sv < v) { v = sv; b = ok ? 3 : 4; }
      const dv = D[i][j - 1] + 1; if (dv < v) { v = dv; b = 2; }
    }
    D[i][j] = v; B[i][j] = b;
  }
  let end = 0; for (let j = 0; j <= m; j++) if (D[n][j] < D[n][end] || (D[n][j] === D[n][end] && j > end)) end = j;
  const state = Array.from({ length: end }, (_, k) => k < back ? null : 'miss'), got = new Array(end).fill('');
  let i = n, j = end;
  while (i > 0 || j > back) {
    const b = B[i][j];
    if (b === 3) { state[j - 1] = 'ok'; i--; j--; }
    else if (b === 4) { state[j - 1] = 'err'; got[j - 1] = heard[i - 1]; i--; j--; }
    else if (b === 2) { j--; }
    else i--;
  }
  return { state, got, end };
}

onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') { await load(data); postMessage({ type: 'ready' }); return; }
    if (data.type === 'run') {
      const t0 = performance.now(), secs = data.audio.length / 16000;
      // نافذة على قدر المقطع (ثانيتان ونصف بعده، وثماني ثوانٍ على الأقل): أسرع، ولا يكرّر النموذج آخر الكلام
      const F = Math.min(FRAMES, Math.max(800, Math.ceil((secs + 2.5) * 100))) & ~1;
      const mel = logMel(data.audio, F);
      const { last_hidden_state: h } = await enc.run({ input_features: new ort.Tensor('float32', mel, [1, MELS, F]) });
      const t1 = performance.now();
      const text = await greedy(h, Math.round(secs * 14 + 16));
      const heard = (data.before || []).concat(text.split(/\s+/).filter(Boolean)); // وما بقي بلا مطابقة من المقطع السابق
      postMessage({ type: 'result', id: data.id, text, ...align(heard, data.target, data.back || 0), ms: [Math.round(t1 - t0), Math.round(performance.now() - t1)] });
    }
  } catch (err) { postMessage({ type: 'error', id: data.id, message: String(err?.message || err) }); }
};
