// الموازنة: هل قال القارئ الحركة المكتوبة أم غيرها؟
// النموذج إذا كتب ما سمعه مال إلى الآية التي يعرفها فأصلح خطأ القارئ من عنده. فلا نسأله «ماذا سمعت؟» بل نسأله عن الصوت نفسه:
// كم يشبه الكلمة كما هي، وكم يشبهها لو كانت الفتحة كسرة أو الضمة فتحة؟ (مجموع كل مسارات CTC في مدى الكلمة). فإن رجحت الحركة الأخرى فهو لحن.
import { PH } from './decode.js';

const V = PH.length + 1, FLOOR = -12, NONE = -1e9, ID = new Map(PH.map((c, i) => [c, i + 1])), HAR = 'َُِ';
const SHORT = { 'ا': 'َ', 'ۥ': 'ُ', 'ۦ': 'ِ' }, SILENT = 'ڇۜـؙ';
// ما يُعدّ صوتًا واحدًا هنا: الحركة وحرف مدها (المدود لها حكم آخر)، والنون والميم ظاهرتين ومخفاتين
const SAME = { 'َ': 'َاٲ۪', 'ُ': 'ُۥ', 'ِ': 'ِۦ', 'ن': 'نں', 'ں': 'ںن', 'م': 'م۾', '۾': '۾مں' };
const sum = (a, b) => a > b ? a + Math.log1p(Math.exp(b - a)) : b > -1e8 ? b + Math.log1p(Math.exp(a - b)) : a;

/** أصوات الكلمة بلا تكرار: [[الصوت، موضعه في النص]] */
function sounds(s) {
  const out = [];
  for (let k = 0; k < s.length; k++) { const c = SHORT[s[k]] || s[k]; if (!SILENT.includes(c) && out[out.length - 1]?.[0] !== c) out.push([c, k]); }
  return out;
}

/** v: زيارة كلمة من follow، S: ناتج decodeFrames. يعيد {r: كم ترجح الحركة الأخرى (لوغاريتم)، want، got، k: موضعها في النص، gap: بُعد الصوت عن الكلمة المكتوبة}.
 *  more: ما يُشترط من الرجحان فوق المعتاد لمواضع بعينها (extra) */
export function weigh(v, S, more = () => 0) {
  const { lp, fr } = S, end = fr[fr.length - 1], from = Math.max(S.lo, v.h0 ? fr[v.h0 - 1] + 1 : (fr[0] ?? 0) - 15), T = Math.min(end, fr[v.h1] ?? end) - from;
  const word = sounds(v.s), best = { r: NONE, extra: 0, gap: Infinity };
  if (T < 2 || !word.length) return best;
  const rows = new Map(), row = c => {
    if (!rows.has(c)) { const ids = [...(SAME[c] || c)].map(x => ID.get(x)); rows.set(c, Float64Array.from({ length: T }, (_, t) => { let x = NONE; for (const i of ids) x = sum(x, lp[(from + t) * V + i]); return Math.max(x, FLOOR); })); }
    return rows.get(c);
  };
  const rest = Float64Array.from({ length: T }, (_, t) => { const a = (from + t) * V; return Math.max(FLOOR, sum(lp[a], sum(lp[a + ID.get('ڇ')], lp[a + ID.get('ۜ')]))); });
  const N = 2 * word.length + 1; let a = new Float64Array(N), b = new Float64Array(N);
  const score = (at, other) => { // احتمال الكلمة كلها، وفي موضع at حركة أخرى. يجوز أن يطول الصوت أو يُضعَّف
    const cs = word.map(([c], i) => i === at ? other : c), e = cs.map(row);
    a.fill(NONE); a[0] = rest[0]; a[1] = e[0][0];
    for (let t = 1; t < T; t++) {
      for (let s = 0; s < N; s++) {
        let x = a[s]; if (s) x = sum(x, a[s - 1]);
        if (s & 1) { if (s > 1 && cs[s >> 1] !== cs[(s >> 1) - 1]) x = sum(x, a[s - 2]); x = sum(x, a[s + 1]); }
        b[s] = x + (s & 1 ? e[s >> 1][t] : rest[t]);
      }
      [a, b] = [b, a];
    }
    return sum(a[N - 1], a[N - 2]);
  };
  const written = score(-1); let top = 0;
  for (let t = 0; t < T; t++) { let m = NONE; for (let i = 0, q = (from + t) * V; i < V; i++) if (lp[q + i] > m) m = lp[q + i]; top += m; }
  best.gap = top - written;
  word.forEach(([c, k], i) => { if (HAR.includes(c)) for (const x of HAR) if (x !== c) { const w = { k, want: c, got: x, end: i === word.length - 1 }, extra = more(w, v.s); if (extra === Infinity) continue; const r = score(i, x) - written; if (r - extra > best.r - best.extra) Object.assign(best, w, { r, extra }); } });
  return best;
}
