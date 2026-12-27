// طيف ميل اللوغاريتمي كما في Whisper (نافذة 400، قفزة 160، 80 حزمة)، يُحسب إطارًا إطارًا مع وصول الصوت:
// ما حُسب لا يُعاد، فلا يبقى عند كل قراءة للنموذج إلا التطبيع.
const N = 400, HOP = 160, BINS = 201;
export const MELS = 80, FPS = 100;
const HANN = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
const COS = new Float64Array(N), SIN = new Float64Array(N);
for (let i = 0; i < N; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = -Math.sin(2 * Math.PI * i / N); }
const FILTERS = (() => { // مرشّحات ميل بطريقة slaney كما في librosa، والمحفوظ منها ما ليس صفرًا
  const hz2mel = f => f < 1000 ? f / (200 / 3) : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27);
  const mel2hz = m => m < 15 ? m * 200 / 3 : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15));
  const top = hz2mel(8000), pts = Array.from({ length: MELS + 2 }, (_, i) => mel2hz(top * i / (MELS + 1)));
  return Array.from({ length: MELS }, (_, m) => {
    const lo = pts[m], c = pts[m + 1], hi = pts[m + 2], norm = 2 / (hi - lo), w = []; let from = -1;
    for (let k = 0; k < BINS; k++) { const f = k * 8000 / (BINS - 1), v = Math.max(0, Math.min((f - lo) / (c - lo), (hi - f) / (hi - c))) * norm; if (v > 0) { if (from < 0) from = k; w.push(v); } }
    return { from: Math.max(0, from), w: Float64Array.from(w) };
  });
})();
// فورييه لطول 400 = 16 × 25: مرحلة أولى بأساس 25 مباشرةً ثم 16، بجداول جاهزة وبلا حجز ذاكرة
const P = 25, Q = 16, aR = new Float64Array(N), aI = new Float64Array(N), pw = new Float64Array(BINS);
function power(fr) {
  // x[Q·p + q] ← مجموع على p (٢٥) ثم على q (١٦)
  for (let q = 0; q < Q; q++) for (let k1 = 0; k1 < P; k1++) {
    let r = 0, i = 0;
    for (let p = 0, t = 0; p < P; p++, t += k1 * Q) { if (t >= N) t %= N; const v = fr[Q * p + q]; r += v * COS[t]; i += v * SIN[t]; }
    const tw = (q * k1) % N, c = COS[tw], s = SIN[tw];
    aR[q * P + k1] = r * c - i * s; aI[q * P + k1] = r * s + i * c;
  }
  for (let k = 0; k < BINS; k++) {
    const k1 = k % P, k2 = (k - k1) / P; let r = 0, i = 0;
    for (let q = 0, t = 0; q < Q; q++, t += k2 * P) { if (t >= N) t %= N; const xr = aR[q * P + k1], xi = aI[q * P + k1], c = COS[t], s = SIN[t]; r += xr * c - xi * s; i += xr * s + xi * c; }
    pw[k] = r * r + i * i;
  }
}
const fr = new Float64Array(N);

/** مخزن الصوت المتدفق: push يضيف، drop يحذف من أوله، mel يعطي مدخل النموذج */
export class MelStream {
  constructor() { this.x = new Float32Array(16000 * 40); this.reset(); }
  reset() { this.n = 0; this.t = 0; this.rows = []; }
  get frames() { return Math.floor(this.n / HOP); }
  push(s) {
    if (this.n + s.length > this.x.length) { const y = new Float32Array((this.n + s.length) * 2); y.set(this.x.subarray(0, this.n)); this.x = y; }
    this.x.set(s, this.n); this.n += s.length;
    while (this.t * HOP + N / 2 <= this.n) this.rows.push(this.row(this.t++));
  }
  row(t) {
    const at = t * HOP - N / 2;
    for (let i = 0; i < N; i++) { const k = at + i; fr[i] = (k < 0 || k >= this.n ? 0 : this.x[k]) * HANN[i]; }
    power(fr);
    const out = new Float32Array(MELS);
    for (let m = 0; m < MELS; m++) { const { from, w } = FILTERS[m]; let v = 0; for (let k = 0; k < w.length; k++) v += w[k] * pw[from + k]; out[m] = Math.log10(Math.max(v, 1e-10)); }
    return out;
  }
  /** يحذف من أول الصوت عددًا من الإطارات (١٠ مللي ثانية للإطار) */
  drop(f) { if (f <= 0) return; const s = f * HOP; this.x.copyWithin(0, s, this.n); this.n -= s; this.rows.splice(0, f); this.t -= f; }
  /** pad: إطارات صمت بعد الصوت (التدريب كان على مقاطع تنتهي بسكتة) */
  mel(pad = 40) {
    const rows = this.rows.slice(); let max = -Infinity;
    for (const r of rows) for (let m = 0; m < MELS; m++) if (r[m] > max) max = r[m];
    const F = Math.min(3000, (rows.length + pad) & ~1), out = new Float32Array(MELS * F), floor = max - 8, quiet = (floor + 4) / 4;
    for (let t = 0; t < F; t++) { const r = rows[t]; for (let m = 0; m < MELS; m++) out[m * F + t] = r ? (Math.max(r[m], floor) + 4) / 4 : quiet; }
    return { data: out, F };
  }
}
