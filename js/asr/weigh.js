// الموازنة: هل قال القارئ الحركة المكتوبة أم غيرها؟
// النموذج إذا كتب ما سمعه مال إلى الآية التي يعرفها فأصلح خطأ القارئ من عنده. فلا نسأله «ماذا سمعت؟» بل نسأله عن الصوت نفسه:
// كم يشبه الكلمة كما هي، وكم يشبهها لو كانت الفتحة كسرة أو الضمة فتحة؟ (مجموع كل مسارات CTC في مدى الكلمة). فإن رجحت الحركة الأخرى فهو لحن.
import { PH } from './decode.js';

const V = PH.length + 1, FLOOR = -12, NONE = -1e9, ID = new Map(PH.map((c, i) => [c, i + 1])), HAR = 'َُِ';
const SHORT = { 'ا': 'َ', 'ۥ': 'ُ', 'ۦ': 'ِ' }, SILENT = 'ڇۜـؙ';
// ما يُعدّ صوتًا واحدًا هنا: الحركة وحرف مدها (المدود لها حكم آخر)، والنون والميم ظاهرتين ومخفاتين
const SAME = { 'َ': 'َاٲ۪', 'ُ': 'ُۥ', 'ِ': 'ِۦ', 'ن': 'نں', 'ں': 'ںن', 'م': 'م۾', '۾': '۾مں' };
const WEAK = 'ءهنميوع';
// حرف مكان حرف: ما يقع فيه الناس فعلًا من تبديل الحروف المتقاربة («المقضوب» و«الهمد»)
const PAIR = { 'غ': 'قخعك', 'ق': 'كغء', 'ك': 'قخغ', 'خ': 'حغهك', 'ح': 'هخع', 'ه': 'حءع', 'ع': 'ءحغه', 'ء': 'عهق', 'ص': 'سز', 'س': 'صثزش', 'ث': 'ستف', 'ذ': 'زدظ', 'ز': 'ذس', 'ظ': 'ضزذد', 'ض': 'دظط', 'ط': 'تد', 'ت': 'طدث', 'د': 'ضتذ', 'ج': 'شزيد', 'ش': 'سج', 'ر': 'لغ', 'ل': 'رن', 'ف': 'بث', 'ب': 'فم' };
const sum = (a, b) => a > b ? a + Math.log1p(Math.exp(b - a)) : b > -1e8 ? b + Math.log1p(Math.exp(a - b)) : a;

/** أصوات الكلمة بلا تكرار: [[الصوت، موضعه في النص]] */
function sounds(s) {
  const out = [];
  for (let k = 0; k < s.length; k++) { const c = SHORT[s[k]] || s[k]; if (!SILENT.includes(c) && out[out.length - 1]?.[0] !== c) out.push([c, k]); }
  return out;
}

/** v: زيارة كلمة من follow، S: ناتج decodeFrames. يعيد {r: كم ترجح الحركة الأخرى (لوغاريتم)، want، got، k: موضعها في النص، gap: بُعد الصوت عن الكلمة المكتوبة، drop: أرجح ما سقط من وسطها {r، k، c، vowel}،
 *  other: أرجح حرف قيل مكان حرف {r، extra، k، want، got}، halt: كم ترجح الحركة على السكون في كلمة وقف عليها {r، got}}.
 *  more: ما يُشترط من الرجحان فوق المعتاد لمواضع بعينها (extra)، off: مثلها للحروف، stop: شكل الكلمة موقوفًا عليها إن وقف القارئ هنا */
export function weigh(v, S, more = () => 0, off = () => 0, stop = '') {
  const { lp, fr } = S, end = fr[fr.length - 1], from = Math.max(S.lo, v.h0 ? fr[v.h0 - 1] + 1 : (fr[0] ?? 0) - 15), T = Math.min(end, fr[v.h1] ?? end) - from;
  const word = sounds(v.s), best = { r: NONE, extra: 0, gap: Infinity, drop: null, other: null, halt: null };
  if (T < 2 || !word.length) return best;
  const rows = new Map(), row = c => {
    if (!rows.has(c)) { const ids = [...(SAME[c] || c)].map(x => ID.get(x)); rows.set(c, Float64Array.from({ length: T }, (_, t) => { let x = NONE; for (const i of ids) x = sum(x, lp[(from + t) * V + i]); return Math.max(x, FLOOR); })); }
    return rows.get(c);
  };
  const rest = Float64Array.from({ length: T }, (_, t) => { const a = (from + t) * V; return Math.max(FLOOR, sum(lp[a], sum(lp[a + ID.get('ڇ')], lp[a + ID.get('ۜ')]))); });
  const has = word.map(x => x[0]); let a = new Float64Array(2 * word.length + 9), b = new Float64Array(2 * word.length + 9);
  const score = cs => { // احتمال هذه الأصوات في مدى الكلمة. يجوز أن يطول الصوت أو يُضعَّف
    const e = cs.map(row), N = 2 * cs.length + 1;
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
  const written = score(has); let top = 0;
  for (let t = 0; t < T; t++) { let m = NONE; for (let i = 0, q = (from + t) * V; i < V; i++) if (lp[q + i] > m) m = lp[q + i]; top += m; }
  best.gap = top - written;
  word.forEach(([c, k], i) => { if (HAR.includes(c)) for (const x of HAR) if (x !== c) { const w = { k, want: c, got: x, end: i === word.length - 1 }, extra = more(w, v.s); if (extra === Infinity) continue; const r = score(has.map((c, q) => q === i ? x : c)) - written; if (r - extra > best.r - best.extra) Object.assign(best, w, { r, extra }); } });
  // حرف أو حركة سقطت من وسط الكلمة (أولها وآخرها يضعفان في السمع والوقف فلا يُحكم عليهما)
  for (let i = 1; i < word.length - 1; i++) {
    const [c, k] = word[i]; if ('ں۾'.includes(c)) continue;
    const cs = has.filter((_, q) => q !== i && !(q === i + 1 && has[i - 1] === has[i + 1])), r = score(cs) - written - (WEAK.includes(c) ? 2 : 0);
    if (!best.drop || r > best.drop.r) best.drop = { r, k, c, vowel: HAR.includes(c) };
  }
  // الحرف المبدل: لا يُوزن إلا ما له أثر في الصوت، فلا يبطؤ الجهاز
  word.forEach(([c, k], i) => { for (const x of PAIR[c] || '') {
    const e = row(x); let m = NONE; for (let t = 0; t < T; t++) if (e[t] > m) m = e[t]; if (m < -4) continue;
    const w = { k, want: c, got: x, first: !i }, extra = off(w, v.s), r = score(has.map((c, q) => q === i ? x : c)) - written;
    if (!best.other || r - extra > best.other.r - best.other.extra) best.other = { ...w, r, extra };
  } });
  if (stop) { // وقف: هل سكّن آخرها أم نطق حركته (أو تنوينه)؟
    const q = sounds(stop).map(x => x[0]), z = q[q.length - 1], still = score(q);
    if (!HAR.includes(z)) for (const x of HAR) for (const cs of z === 'ن' ? [[...q, x]] : [[...q, x], [...q, x, 'ن']]) { const r = score(cs) - still; if (!best.halt || r > best.halt.r) best.halt = { r, got: x, on: z, nun: cs.length > q.length + 1 }; }
  }
  return best;
}
