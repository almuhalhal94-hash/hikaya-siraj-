// الأذن: تقرأ الصوت المتدفق بالنموذج دون أن تعيد قراءة ما مضى.
// كل إطار (٢٠ مللي ثانية) سُمع بعده ما يكفي يُثبَّت: تُحفظ نتيجته، وتُحفظ «ذاكرته» في طبقات النموذج (المفاتيح والقيم)،
// فلا يُحسب في كل مرة إلا آخر الصوت، والنموذج يرى ما قبله من الذاكرة. فالكلفة ثابتة مهما طال النَّفَس.
import { MELS } from './mel.js';

const DIM = 512, SLOTS = 12, V = 43, G = 4;
const LIMIT = 1400; // أبعد موضع يعرفه النموذج ١٥٠٠ إطار (٣٠ ثانية)، فيُبدأ العدّ من جديد قبله
/** ahead: كم إطارًا يُسمع بعد الإطار قبل تثبيته (وlean للجهاز البطيء: أسرع بربع، ودقته كدقة القراءة الكاملة)، memory: كم إطارًا يبقى في الذاكرة، pad: إطارات صمت بعد آخر الصوت (التدريب على مقاطع تنتهي بسكتة) */
export const EAR = { ahead: 60, lean: 40, memory: 250, pad: 6 };

export class Ear {
  /** run({mel, F, at, skip, past, P}) ← {lp, tf, kv, T} */
  constructor(run) { this.run = run; this.kv = Array.from({ length: SLOTS }, () => new Float32Array(DIM * (LIMIT + 200))); this.lean = false; this.clear(); }
  /** صوت جديد: لا ذاكرة قبله */
  clear() { this.n = 0; this.at = 0; this.from = 0; this.lp = []; this.tf = []; }
  /** حُذف f إطار ميل من أول الصوت (زوجي): تبقى ذاكرته ولا تبقى نتيجته */
  drop(f) { const q = f / 2; if (q > this.n) { this.clear(); return; } this.n -= q; this.at += q; this.lp.splice(0, q); this.tf.splice(0, q); }
  /** يعيد نتيجة الصوت كله الذي في mel. n: المثبَّت منه، at: موضع أوله عند النموذج، from: أول موضع في الذاكرة */
  async read(mel) {
    const { rows } = mel, all = rows.length >> 1;
    if (this.at + all + EAR.pad > LIMIT) this.clear();
    const { n, at } = this, skip = n ? 1 : 0, first = 2 * (n - skip), F = 2 * (all + EAR.pad) - first, x = new Float32Array(MELS * F);
    let max = -Infinity; for (const r of rows) for (let m = 0; m < MELS; m++) if (r[m] > max) max = r[m];
    const floor = max - 8, quiet = (floor + 4) / 4;
    for (let t = 0; t < F; t++) { const r = t + first < 2 * all ? rows[t + first] : null; for (let m = 0; m < MELS; m++) x[m * F + t] = r ? (Math.max(r[m], floor) + 4) / 4 : quiet; }
    const pos = at + n, from = Math.max(this.from, pos - EAR.memory), P = pos - from;
    const r = await this.run({ mel: x, F, at: pos, skip, P, past: this.kv.map(b => b.subarray(from * DIM, pos * DIM)) });
    const T = n + r.T, lp = new Float32Array(T * V), tf = new Float32Array(T * G);
    for (let q = 0; q < n; q++) { lp.set(this.lp[q], q * V); tf.set(this.tf[q], q * G); }
    lp.set(r.lp, n * V); tf.set(r.tf, n * G);
    const fix = Math.max(0, all - (this.lean ? EAR.lean : EAR.ahead) - n);
    for (let q = 0; q < fix; q++) { this.lp.push(r.lp.slice(q * V, (q + 1) * V)); this.tf.push(r.tf.slice(q * G, (q + 1) * G)); }
    if (fix) for (let s = 0; s < SLOTS; s++) this.kv[s].set(r.kv.subarray(s * r.T * DIM, (s * r.T + fix) * DIM), pos * DIM);
    this.n += fix; this.from = from;
    return { lp, tf, T, F };
  }
}
