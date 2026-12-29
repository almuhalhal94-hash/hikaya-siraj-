// أذن «المعلّم القرآني»: تقرأ الصوت المتدفق بنموذج obadx/muaalem-fastconformer-base-v1، وتعطي بقية التسميع ما كانت تعطيه ear.js.
// مأخوذة من web/inference.js في https://github.com/obadx/quran-muaalem (Copyright (c) 2025 obadx، رخصة QML 1.1 في assets/muaalem/LICENSE)
// وعُدّلت لسراج في 29 ديسمبر 2026: تُخرج احتمالات كل صوت بدل أرجحها، ويُحذف من أولها ما حُكم عليه.
const PAD = 120, CHUNK = 8560, OVER = 240, SAMPLES = 8680, MEL_T = 55, HOP = 160, FIRST = 49, NEXT = 52, KEEP5 = 5, IN = 57, WARM = 8, OUT = 13, BINS = 80;
const V = 43, G = 4, IDS = 44, LV = 5; // عندهم رمزان للفراغ (PAD وEOS)، وعندنا واحد؛ وترتيب الأصوات واحد

/** الصوت وحده (الطيف يحسبه نموذجهم) */
export class Pcm {
  constructor() { this.reset(); }
  reset() { this.n = 0; this.gone = 0; this.x = new Float32Array(16000 * 40); }
  push(s) { const at = this.gone + this.n; if (at + s.length > this.x.length) { const y = new Float32Array((at + s.length) * 2); y.set(this.x.subarray(0, at)); this.x = y; } this.x.set(s, at); this.n += s.length; }
  drop(f) { if (f > 0) { this.n -= f * HOP; this.gone += f * HOP; } }
}

export class MuaalemEar {
  /** net: {reset()، mel(صوت ٨٦٨٠) ← ٨٠×٥٥، step(طيف ٨٠×٥٧) ← {ph: ١٣×٤٤، tf: ١٣×٥}} لوغاريتم الاحتمال، والذاكرة عنده */
  constructor(net) { this.net = net; this.hop = 0.04; this.clear(); }
  clear() { this.net.reset(); this.chunks = this.steps = 0; this.rows = []; this.lp = []; this.tf = []; }
  drop(f) { this.lp.splice(0, f / 4); this.tf.splice(0, f / 4); }
  async read(pcm, final) {
    const all = pcm.gone + pcm.n;
    while (final ? this.chunks * (CHUNK - OVER) < all && (!this.chunks || (this.chunks - 1) * (CHUNK - OVER) + CHUNK < all) : all > this.chunks * (CHUNK - OVER) + CHUNK) await this.spectrum(pcm, all, final);
    if (final) this.rows.length = Math.min(this.rows.length, Math.floor((all + PAD) / HOP) + 1);
    for (;;) { const o = this.steps ? FIRST - KEEP5 + NEXT * (this.steps - 1) : 0; if (final ? o >= this.rows.length : o + (this.steps ? IN : FIRST) > this.rows.length) break; await this.step(o); }
    const T = this.lp.length, lp = new Float32Array(T * V), tf = new Float32Array(T * G);
    for (let q = 0; q < T; q++) { lp.set(this.lp[q], q * V); tf.set(this.tf[q], q * G); }
    return { lp, tf, T };
  }
  async spectrum(pcm, all, final) {
    const c = this.chunks++, at = c * (CHUNK - OVER), x = new Float32Array(SAMPLES);
    x.set(pcm.x.subarray(at, Math.min(all, at + CHUNK)), PAD);
    const m = await this.net.mel(x), end = final && at + CHUNK >= all ? MEL_T : MEL_T - 1;
    for (let t = c ? 2 : 0; t < end; t++) { const r = new Float32Array(BINS); for (let b = 0; b < BINS; b++) r[b] = m[b * MEL_T + t]; this.rows.push(r); }
  }
  async step(o) {
    const warm = this.steps++ ? 0 : WARM, x = new Float32Array(BINS * IN);
    for (let t = warm; t < IN; t++) { const r = this.rows[o + t - warm]; if (r) for (let b = 0; b < BINS; b++) x[b * IN + t] = r[b]; }
    const { ph, tf } = await this.net.step(x), add = (a, b) => Math.log(Math.exp(a) + Math.exp(b) + 1e-30);
    for (let q = 0; q < OUT; q++) {
      const a = new Float32Array(V), g = new Float32Array(G); a[0] = add(ph[q * IDS], ph[q * IDS + 1]); for (let i = 1; i < V; i++) a[i] = ph[q * IDS + i + 1];
      g[0] = add(tf[q * LV], tf[q * LV + 1]); for (let i = 1; i < G; i++) g[i] = tf[q * LV + i + 1];
      this.lp.push(a); this.tf.push(g);
    }
  }
}
