// منطق التسميع والتجويد (بلا نموذج ولا شاشة): يأخذ ما سمعه النموذج بأبجدية الأصوات، ويحاذيه مع الكلمات كما يجب أن تُنطق
// (content/mushaf/h<b>.json)، ثم يحكم على كل كلمة وعلى كل حكم تجويد فيها.
// فكرة قياس المد بزمن المد الطبيعي عند القارئ نفسه من مشروع HisnLabs tajweed-v2 (رخصة Apache-2.0).
import { weigh } from './weigh.js';

const LONG = 'اۥۦ', HAR = 'َُِ', NASAL = 'نمںو۾ي';
const isV = c => LONG.includes(c) || HAR.includes(c);
const SHORT_OF = { 'ا': 'َ', 'ۥ': 'ُ', 'ۦ': 'ِ' };
// حروف متقاربة الصوت: الخلط بينها أخف في المحاذاة (ويبقى خطأ في الحكم إن تيقّن النموذج)
const NEAR = ['سصثز', 'تطد', 'ذظزض', 'حهخ', 'ءع', 'قكغ', 'دض', 'نںم۾'].map(s => new Set(s));
const near = (a, b) => NEAR.some(s => s.has(a) && s.has(b));

function subCost(a, b) {
  if (a === b) return 0;
  const va = isV(a), vb = isV(b);
  if (va && vb) return (SHORT_OF[a] || a) === (SHORT_OF[b] || b) ? 0.3 : 0.8;
  if (va !== vb) return 1.6;
  return near(a, b) ? 0.7 : 1.1;
}
// حذف حرف مكرر (طول مد أو غنة) رخيص، والحركة القصيرة والقلقلة أرخص من الحرف
const lossCost = (c, prev) => c === prev ? 0.12 : c === 'ڇ' ? 0.15 : isV(c) ? 0.6 : 1;

/** الأشكال الأربعة للكلمة: وصل، وقف، ابتداء، ابتداء ووقف */
export function forms(w) {
  if (w.F) return w.F;
  const [C, S0, B0] = w.d, S = S0 || C, B = B0 || C;
  let X = S;
  if (B0) { // الابتداء بها والوقف عليها: أول الابتداء مع آخر الوقف
    let k = 0; const c = C[0], b = B[0];
    while (k < c.length && k < b.length && c[c.length - 1 - k] === b[b.length - 1 - k]) k++;
    const ch = c.length - k, bh = b.length - k;
    if (S[0].startsWith(c.slice(0, ch))) X = [b.slice(0, bh) + S[0].slice(ch), S[1].filter(u => u[1] >= ch).map(u => [u[0], u[1] - ch + bh, u[2] - ch + bh]).concat(B[1].filter(u => u[1] < bh && u[2] <= bh))];
  }
  return w.F = [C, S, B, X].map(([s, u]) => ({ s, u }));
}

/** محاذاة المسموع مع النص من موضع القارئ.
 *  heard: نص الأصوات، words: كل الكلمات {d}، at: الكلمة المنتظرة، fresh: بداية نَفَس جديد، lo/hi: حدود الصفحة المفتوحة فلا يخرج منها،
 *  back/jump: كم كلمة قبله وبعده يجوز أن يبدأ منها النَّفَس، free: يبدأ من أي آية في الحدود بلا تفضيل
 *  يعيد زيارات الكلمات بالترتيب: [{w, f, map}] وmap[i] = رقم الصوت المسموع المقابل لصوت النص i أو -1، وextra: أصوات زائدة */
export function follow(heard, words, at, { fresh = true, lo: LO = 0, hi: HI = words.length, back = 12, ahead = 45, jump = 5, free = false, final = false } = {}) {
  const lo = free ? LO : Math.max(LO, at - back), hi = Math.min(HI, free ? HI : at + ahead), n = heard.length, NW = hi - lo;
  if (!n || NW <= 0) return { visits: [], cost: 0 };
  // العقد: كل شكل مختلف من كل كلمة سلسلة متتابعة
  const st = [], startOf = new Int32Array(NW * 4), lenOf = new Int32Array(NW * 4); let total = 0;
  for (let w = 0; w < NW; w++) { const F = forms(words[lo + w]); for (let f = 0; f < 4; f++) { startOf[w * 4 + f] = total; lenOf[w * 4 + f] = F[f].s.length; total += F[f].s.length + 1; st.push(F[f].s); } }
  const opens = new Float64Array(NW + 1); for (let w = 0; w < NW; w++) opens[w + 1] = opens[w] + (words[lo + w].pre ? 1 : 0);
  const headOf = new Int32Array(NW); for (let w = 1; w < NW; w++) headOf[w] = words[lo + w - 1].pre && !words[lo + w].pre ? w : headOf[w - 1]; // أول سورتها: الإعادة لا ترجع إلى سورة قبلها
  // البسملة بين سورتين: تركها ليس بُعدًا
  const INF = 1e9, D = new Float64Array((n + 1) * total).fill(INF), P = new Int32Array((n + 1) * total).fill(-1);
  // P: رقم الخلية السابقة (i·total + عقدة)
  const enter = new Float64Array(NW * 2), enterP = new Int32Array(NW * 2); // أفضل دخول إلى الكلمة موصولة (0) أو مبتدأً بها (1)
  for (let i = 0; i <= n; i++) {
    const row = i * total, prv = row - total;
    enter.fill(INF); enterP.fill(-1);
    if (i === 0) for (let w = 0; w < NW; w++) {
      const at0 = Math.max(0, Math.min(NW, at - lo)), d = lo + w - at - (lo + w > at ? opens[w] - opens[at0] : 0);
      if (d < 0 && !fresh) continue;
      if (free) { enter[w * 2 + 1] = w === 0 || words[lo + w].k !== words[lo + w - 1].k ? 0 : 0.6; enter[w * 2 + 1] += Math.min(0.5, (d < 0 ? -d * 1.5 : d) * 0.004); continue; } // أي آية في الصفحة المفتوحة
      if (d > jump) continue;
      const c = d === 0 ? 0 : d < 0 ? 0.8 + Math.min(1.2, -d * 0.04) : 3 + Math.min(4, d * 0.12);
      enter[w * 2 + 1] = c + (fresh ? 0 : 0.2); if (!fresh || d === 0) enter[w * 2] = c + (fresh ? 0.3 : 0);
    }
    let bestS = INF, bestSP = -1; const ring = [];
    for (let w = 0; w < NW; w++) {
      if (w && i) { // من آخر الكلمة السابقة
        for (let f = 0; f < 4; f++) {
          const e = row + startOf[(w - 1) * 4 + f] + lenOf[(w - 1) * 4 + f], v = D[e], stop = f === 1 || f === 3, k = w * 2 + (stop ? 1 : 0);
          if (v < enter[k]) { enter[k] = v; enterP[k] = e; }
          if (stop && v + 0.5 < enter[w * 2]) { enter[w * 2] = v + 0.5; enterP[w * 2] = e; }
          if (!stop && v + 0.5 < enter[w * 2 + 1]) { enter[w * 2 + 1] = v + 0.5; enterP[w * 2 + 1] = e; }
        }
        // كلمة متروكة
        const skip = words[lo + w - 1].pre ? 0.05 : Math.min(4, 1.2 + lenOf[(w - 1) * 4] * 0.45);
        for (let k = 0; k < 2; k++) if (enter[(w - 1) * 2 + k] + skip < enter[w * 2 + k]) { enter[w * 2 + k] = enter[(w - 1) * 2 + k] + skip; enterP[w * 2 + k] = enterP[(w - 1) * 2 + k]; }
      }
      for (let f = 0; f < 4; f++) {
        const s = st[w * 4 + f], a = row + startOf[w * 4 + f], b = f >= 2 ? 1 : 0, L = s.length;
        if (f === 3 && s === st[w * 4 + 1] && enter[w * 2 + 1] >= enter[w * 2]) { /* مثل الوقف */ }
        let v = enter[w * 2 + b], p = enterP[w * 2 + b];
        if (i) { const ins = D[a - total] + 0.9; if (ins < v) { v = ins; p = a - total; } }
        D[a] = v; P[a] = p;
        for (let j = 1; j <= L; j++) {
          const c = s[j - 1]; v = D[a + j - 1] + lossCost(c, s[j - 2]); p = a + j - 1;
          if (i) {
            const h = heard[i - 1], m = D[prv + startOf[w * 4 + f] + j - 1] + subCost(h, c); if (m <= v) { v = m; p = prv + startOf[w * 4 + f] + j - 1; }
            const x = D[prv + startOf[w * 4 + f] + j] + (h === c ? 0.12 : h === 'ڇ' ? 0.3 : isV(h) ? 0.6 : 1); if (x < v) { v = x; p = prv + startOf[w * 4 + f] + j; }
          }
          D[a + j] = v; P[a + j] = p;
        }
      }
      // إعادة من كلمة سابقة بعد وقف: يعود القارئ كلمات قليلة
      if (i) { const e1 = row + startOf[w * 4 + 1] + lenOf[w * 4 + 1], e3 = row + startOf[w * 4 + 3] + lenOf[w * 4 + 3], e = D[e1] <= D[e3] ? e1 : e3; ring.push([w, D[e], e]); }
    }
    if (i) for (const [w, v, e] of ring) for (let b = Math.max(0, w - 9, opens[w] ? headOf[w] : 0); b <= w; b++) { // الإعادة تُفتح في أول العقدة للخطوة التالية
      const c = v + 1.1; for (let f = 2; f < 4; f++) { const a = row + startOf[b * 4 + f]; if (c < D[a]) { D[a] = c; P[a] = e; } }
    }
  }
  // النهاية: أي موضع داخل كلمة، والأولى أن تنتهي عند آخرها
  let best = INF, cell = -1; const row = n * total;
  for (let w = 0; w < NW; w++) for (let f = 0; f < 4; f++) for (let j = 0; j <= lenOf[w * 4 + f]; j++) {
    const left = lenOf[w * 4 + f] - j, v = D[row + startOf[w * 4 + f] + j] + (left ? (final ? Math.min(1.2, left * 0.3) : 0.05) : (f === 1 || f === 3) ? (final ? 0 : 0.08) : (final ? 0.1 : 0)) + w * 1e-6;
    if (j && v < best) { best = v; cell = row + startOf[w * 4 + f] + j; }
  }
  // الرجوع: ما يقابل كل صوت
  const nodeW = new Int32Array(total), nodeF = new Int8Array(total), nodeJ = new Int32Array(total);
  for (let k = 0; k < NW * 4; k++) for (let j = 0; j <= lenOf[k]; j++) { const x = startOf[k] + j; nodeW[x] = k >> 2; nodeF[x] = k & 3; nodeJ[x] = j; }
  const visits = []; let cur = null, end = cell >= 0 ? nodeJ[cell % total] : 0;
  while (cell >= 0) {
    const i = Math.floor(cell / total), x = cell % total, w = nodeW[x], f = nodeF[x], j = nodeJ[x];
    if (!cur || cur.w !== lo + w || cur.f !== f || cur.closed) { cur = { w: lo + w, f, s: st[w * 4 + f], map: new Array(lenOf[w * 4 + f]).fill(-1), extra: [], reach: j, h0: i, h1: i }; visits.push(cur); }
    const pc = P[cell]; cur.h0 = i;
    if (pc < 0) break;
    const pi = Math.floor(pc / total), px = pc % total;
    if (pi < i) { if (nodeW[px] === w && nodeF[px] === f && nodeJ[px] === j - 1) cur.map[j - 1] = i - 1; else cur.extra.push([j, i - 1]); }
    if (nodeW[px] !== w || nodeF[px] !== f || nodeJ[px] > j) cur.closed = true;
    cell = pc;
  }
  visits.reverse();
  if (visits.length) visits[visits.length - 1].partial = end < visits[visits.length - 1].s.length;
  return { visits, cost: best };
}

// ——— الحكم ———
const ALLOW = { n: [2], m: [2, 4, 5], t: [4, 5, 6], l: [6], a: [2, 4, 6], e: [2, 4, 6] }; // المقبول من الحركات (طيبة النشر أوسع من الشاطبية)
export const WANT = { n: 2, m: 4, t: 4, l: 6, a: 4, e: 4 };

const run = (heard, a, b, c) => { // أطول تتابع للصوت c قرب المدى
  let k = -1; for (let i = Math.max(0, a); i < Math.min(heard.length, b); i++) if (heard[i] === c) { k = i; break; }
  if (k < 0) return [0, a, a];
  let s = k, e = k; while (s > 0 && heard[s - 1] === c) s--; while (e < heard.length && heard[e] === c) e++;
  return [e - s, s, e];
};
const seg = (v, a, b) => { // مدى المسموع المقابل لأصوات النص [a, b)
  let lo = Infinity, hi = -1; for (let k = a; k < b; k++) if (v.map[k] >= 0) { lo = Math.min(lo, v.map[k]); hi = Math.max(hi, v.map[k] + 1); }
  for (const [j, i] of v.extra) if (j > a && j <= b) { lo = Math.min(lo, i); hi = Math.max(hi, i + 1); }
  if (hi >= 0) return [lo, hi];
  let l = v.h0; for (let k = a - 1; k >= 0; k--) if (v.map[k] >= 0) { l = v.map[k] + 1; break; }
  return [l, l];
};

// اللحن الجلي: حركة مكان حركة (weigh.js)، وحركة على ساكن، وشدّة متروكة، وحرف مكان حرف.
// TILT: كم ترجح الحركة الأخرى حتى تُعدّ خطأ، وFAR: أبعد ما يكون الصوت عن الكلمة (بحركتها أو بالحركة التي سُمعت) وهي مقبولة وإن كتب النموذج بعض حروفها على غير وجهها.
// الحدّان مضبوطان على قرّاء تعمّدوا الخطأ، وعلى قراءات متعلمين شهد لها مراجعون بأنها صحيحة، وعلى تلاوة العفاسي (انظر CLAUDE.md)
// drop: كم يرجح سقوط حرف (وstill: سقوط حركته) من وسط الكلمة. ask: ما دون tilt بقليل: لا يُحسب خطأ، لكن يُطلب من القارئ أن يعيد الكلمة، وhalf مثلها لما سقط: فالطفل قد يخفي حرفًا وهو يقوله
export const LIMITS = { tilt: -0.5, far: 25, echo: 4, plain: 4, drop: 6, still: 5, ask: 2.5, half: 3, other: 2, halt: 1, soft: 2, mid: true, own: true };
/** حدود محرك «المعلّم القرآني» (muaalem-ear.js): يكتب ما سمعه ولا يميل إلى الآية المحفوظة. ما فوق الحد خطأ بيّن، وما دونه بقليل «أعدها»، فلا يُتّهم الطفل بشك.
 *  soft: من أي رجحان يُطلب إعادة الحرف، mid: هل يُحكم بالوقف في وسط النَّفَس (نبضاته تتأخر مع الغنة فيُظن الوصل وقفًا)، own: استثناءات تخص ميل النموذج الأول */
export const MUAALEM = { tilt: 2, far: 25, echo: 4, plain: 5, drop: 6, still: 5, ask: 3, half: 3, other: 4, halt: 3, soft: 1.5, mid: false, own: false };
export const tune = profile => Object.assign(LIMITS, profile);
const LONG_OF = { 'َ': 'ا', 'ُ': 'ۥ', 'ِ': 'ۦ' }, short = c => SHORT_OF[c] || c;
const more = ({ want, got, k }, s) => {
  const on = s[k - 1], next = s[k + 1];
  if (want === 'ُ' && got === 'ِ' && (next === 'ي' || (on === 'ي' && s[k - 2] === 'ُ'))) return Infinity; // «الغُيوب»: تُسمع كسرة عند كثير ممن يقرؤها صحيحة، وهي قراءة متواترة لغير حفص
  if (want === 'ِ' && got === 'َ' && on === 'ع') return 8; // «عِلم»: العين تفتح الكسرة بعدها
  if (LIMITS.own && want === 'ِ' && got !== 'ِ' && k === s.length - 1 && s.endsWith('رَحمَاانِ')) return -4.5; // «الرحمنِ»: يحفظها النموذج فيكتبها مكسورة وإن فُتحت؛ ومن قرأها صحيحة أبعد من هذا الحد بكثير
  if (LIMITS.own && want === 'َ' && got === 'ِ' && next !== 'ي') return -1.5; // النموذج يميل إلى الفتحة، فيكفي الكسرةَ دليلٌ أقل («نِستعين»)
  return want === 'َ' && ((next === 'ي' && got === 'ِ') || (next === 'و' && got === 'ُ')) ? 2 : 0; // اللين: «عَليهم» و«قَوم»
};
// حرف مكان حرف: أول النَّفَس يُسمع ضعيفًا، والهمزة والهاء أضعف الحروف، واللام والراء تتأثران بما بعدهما، فيُطلب لها دليل أكثر
const offBy = ({ want, got, first }) => (first ? 1.5 : 0) + ('ءه'.includes(want) ? 2 : 0) + (got === 'ء' ? 1 : 0) + ((want === 'ل' && got === 'ن') || (want === 'ر' && got === 'غ') ? 2 : 0);
function clearMistake(v, S) {
  const { s, map } = v, H = S.heard, p = S.p, stop = v.f & 1;
  const odds = (c, i) => isV(c) ? Math.max(S.peak(short(c), i, i), S.peak(LONG_OF[short(c)], i, i)) : S.peak(c, i, i);
  const clear = (i, c) => p[i] >= 0.9 && odds(c, i) <= 0.03;
  for (let k = 0; k < s.length; k++) {
    const c = s[k], i = map[k]; if (s[k - 1] === c || i < 0) continue;
    const h = H[i]; if (isV(c)) continue;
    if (isV(h) || c === 'ڇ' || c === 'ۜ') continue;
    // الشدّة: حرف مشدّد بين حركتين سُمع خفيفًا، وزمنه زمن الحرف الواحد
    if (h === c && k && s[k + 1] === c && !'نم'.includes(c) && isV(s[k + 2] || '') && isV(H[i - 1] || '') && isV(H[i + 1] || '') && p[i] > 0.8 && S.t[i + 1] - S.t[i - 1] < 0.3) return { t: 'shadda', on: c, k, i };
  }
  const joined = stop ? forms(S.words[v.w])[v.f - 1].s : s, tail = joined[joined.length - 1];
  for (const [j, i] of v.extra) { // حركة على ساكن
    const h = H[i], a = s[j - 1], b = s[j] === 'ڇ' && j === s.length - 1 ? '' : s[j]; if (!isV(h) || !a || isV(a) || (b && isV(b)) || !(p[i - 1] > 0.8) || isV(H[i - 1])) continue;
    if (!b && isV(tail)) { // آخرها متحرك في الوصل وقد وصلها بحركة أخرى: «الحمدَ لله»
      if (short(h) === short(tail) || !clear(i, tail) || (v.final && 'قطبجدڇ'.includes(a))) continue; // نبرة القلقلة عند الوقف تشبه الحركة
      return { t: 'vowel', want: short(tail), got: short(h), on: a === 'ڇ' ? s[j - 2] : a, end: true, k: j - 1, i };
    }
    if ('قطبجدڇ'.includes(a) || p[i] < 0.95 || (b ? !(p[i + 1] > 0.8) : v.w === S.lastW)) continue;
    return { t: a === b ? 'open' : 'sukun', got: short(h), on: a, end: !b, k: j - 1, i };
  }
  return null;
}

/** هل قُرئت الكلمة صحيحة؟ near: تشبه الكلمة (للمتابعة)، ok: صحيحة بلا لحن جلي، fix: اللحن الجلي {t: vowel|sukun|open|shadda|letter, want, got, on: الحرف، end: آخر الكلمة}. S: {heard, p, t, peak} */
export function wordState(v, S) {
  // آخر الموقوف عليه بقلقلة: نبرتها تشبه الحركة فلا يُحكم على حركته إلا إن كانت بيّنة
  const tail = v.s.at(-1), rest = v.final || (LIMITS.mid && v.h1 < S.t.length && v.h1 > v.h0 && S.t[v.h1] - S.t[v.h1 - 1] > 0.45);
  const w = weigh(v, S, (x, s) => x.end && rest && tail === s[x.k] && 'قطبجد'.includes(s[x.k - 1]) ? LIMITS.echo : more(x, s), offBy, rest && (v.final ? !S.cut : !'اۥۦ'.includes(tail)) ? forms(S.words[v.w])[v.f | 1].s : ''); // المد الطويل في الوصل «مالَهُۥٓ أخلده» ليس وقفًا
  let cons = 0, bad = 0, letter = null, twin = null;
  for (let k = 0; k < v.s.length; k++) {
    const c = v.s[k]; if (v.s[k - 1] === c || c === 'ڇ' || c === 'ۜ' || isV(c)) continue;
    const i = v.map[k], h = i >= 0 ? S.heard[i] : '';
    cons++;
    if (!h) { // النون المدغمة، والهمزة، وآخر الكلمة تُسمع أحيانًا ضعيفة
      bad += 'نںم۾ءه'.includes(c) ? 0.5 : 1; continue;
    }
    if (h === c || (NASAL.includes(h) && 'نںم۾'.includes(c)) || (NASAL.includes(c) && 'نںم۾'.includes(h) && v.s[k + 1] === c)) continue;
    const sure = S.p[i] > 0.8; bad += sure ? 1 : 0.4;
    if (sure && !isV(h) && h !== 'ڇ') letter ||= { t: 'letter', want: c, got: h, i, k };
    if (near(h, c) && !'نںم۾'.includes(c) && S.p[i] > 0.97 && S.peak(c, i, i) < 0.005) twin ||= { want: c, got: h, i, k }; // حرف مكان حرف يشبهه: «الهمد» و«المستكيم»
  }
  for (const [, i] of v.extra) if (!isV(S.heard[i]) && S.heard[i] !== 'ڇ' && S.heard[i] !== S.heard[i - 1] && S.p[i] > 0.7) bad += 0.5;
  const tol = cons <= 2 ? 0.5 : cons <= 4 ? 1 : 1.5, close = bad <= tol || w.gap - Math.max(0, w.r) <= LIMITS.far;
  const said = at => { let i = v.map[at]; for (let k = at; i < 0 && k > 0;) i = v.map[--k]; return i < 0 ? Math.min(v.h0, S.heard.length - 1) : i; }; // موضع الحركة فيما سُمع
  const swap = close && w.r > LIMITS.tilt + w.extra ? { t: 'vowel', want: w.want, got: w.got, on: v.s[w.k - 1] || '', end: w.end, k: w.k, i: said(w.k), plain: w.r - w.extra > LIMITS.plain } : null;
  const o = w.other, other = close && o && o.r > LIMITS.other + o.extra ? { t: 'letter', want: o.want, got: o.got, k: o.k, i: said(o.k) } : null;
  const hl = w.halt, halt = close && hl && hl.r > LIMITS.halt + ('قطبجد'.includes(hl.on) ? LIMITS.echo : 0) ? { t: 'halt', on: hl.on, got: hl.got, end: true, k: v.s.length - 1, i: said(v.s.length - 1) } : null;
  const d = w.drop, gone = close && d && d.r > LIMITS.half ? { t: d.vowel ? 'still' : 'drop', on: d.vowel ? v.s[d.k - 1] || '' : d.c, want: d.vowel ? d.c : '', k: d.k, i: said(d.k) } : null, lost = gone && d.r > (d.vowel ? LIMITS.still : LIMITS.drop) ? gone : null;
  let seen = close && !swap && !other && !halt ? clearMistake(v, S) : null, soft = null;
  if (!LIMITS.own) { // ما كتبه النموذج دون أن ترجّحه الموازنة: «أعدها» لا خطأ
    if (seen && !(seen.t === 'vowel')) { soft = seen; seen = null; }
    if (twin) { soft ||= { t: 'letter', ...twin }; twin = null; }
    if (!other && close && o && o.r > LIMITS.soft + o.extra) soft ||= { t: 'letter', want: o.want, got: o.got };
  }
  const clear = swap || close ? swap || other || halt || seen || lost || (twin && { t: 'letter', ...twin }) : null; // الكلمة أقرب إلى الصحة لكن فيها لحن جلي
  const ok = close && !clear, ask = ok && w.r > LIMITS.tilt + w.extra - LIMITS.ask ? { t: 'vowel', want: w.want, got: w.got, on: v.s[w.k - 1] || '', end: w.end } : ok ? gone || soft : null;
  return { ok, near: close, bad, cons, fix: clear || letter, ask };
}

/** سرعة القارئ: ثواني الحركة الواحدة من مدوده الطبيعية */
export class Tempo {
  constructor() { this.a = []; }
  add(d) { if (d > 0.1 && d < 1.6) { this.a.push(d); if (this.a.length > 24) this.a.shift(); } }
  get unit() { if (this.a.length < 3) return 0; const s = [...this.a].sort((x, y) => x - y); return s[s.length >> 1] / 2; }
}
const dur = (S, s, e) => Math.max(0, S.t[Math.min(e, S.t.length - 1)] - (s && HAR.includes(S.heard[s - 1]) ? S.t[s - 1] : S.t[s]));

/** يجمع المدود الطبيعية من الزيارات قبل الحكم */
export function pace(visits, S, tempo) {
  visits.forEach((v, q) => { if (v.f === 1 || v.f === 3 || v.paced) return; v.paced = true; for (const [c, a, b] of forms(S.words[v.w])[v.f].u) if (c === 'n') { const [x, y] = seg(v, a, b), [n, s, e] = run(S.heard, x, y, v.s[a]); if (n && n <= 3 && e < S.heard.length) tempo.add(dur(S, s, e)); } });
}

/** أخطاء التجويد في زيارة كلمة: [{c: الحكم, k: نوع الخطأ, got, want, w: الكلمة المسؤولة, u: مداها}] */
export function judge(v, S, tempo, opt = {}) {
  if (v.final && !(v.f & 1) && v.map[v.map.length - 1] < 0) { // وقف ولم يُسمع آخر الكلمة: نحكم عليها بشكل الوقف
    const s = forms(S.words[v.w])[v.f + 1].s; let k = 0; while (k < s.length && s[k] === v.s[k]) k++;
    const full = v.reach >= k, map = Array.from(s, (_, i) => i < k ? v.map[i] : -1);
    for (let i = k; i < s.length; i++) if (s[i] === v.s[k]) map[i] = v.map[k] ?? -1;
    v = { ...v, f: v.f + 1, s, map, reach: full ? s.length : v.reach, partial: !full };
  }
  const U = forms(S.words[v.w])[v.f].u, H = S.heard, out = [], min = opt.min ?? 0.35;
  const sure = (a, b, m = min) => { let x = 1; for (let i = Math.max(0, a); i < Math.min(H.length, b); i++) x = Math.min(x, S.p[i]); return x >= m; };
  const add = (c, k, u, extra = {}) => out.push({ c, k, w: v.w - (u[3] || 0), ...extra });
  // زمن الحكم من أول الحرف الذي قبله (بحركته) إلى الحرف الذي بعده: أثبت من عدّ الرموز. الحدود مضبوطة على أحكام بشرية (انظر CLAUDE.md)
  const span = (i, e) => { let s = i; if (s && HAR.includes(H[s - 1])) s--; if (s && s <= i && !isV(H[s - 1])) s--; return S.t[e] - S.t[s]; };
  const brief = (i, e, sec, beats, bare = false) => { if (e >= H.length || (i >= e && !bare)) return false; const d = span(i, e), q = tempo.unit; return d < sec && (!q || d / q < beats); };
  const hold = (i, e) => brief(i, e, opt.gs ?? 0.62, opt.gr ?? 3.4), hide = (i, e, bare) => brief(i, e, opt.ks ?? 0.72, opt.kr ?? 5, bare);
  // التفخيم والترقيق: يُحكم عند ثقة النموذج، ولا يُحكم على أول النَّفَس فهو يُسمع ضعيفًا
  const heavy = [], weigh = (k, want, u) => { const i = v.map[k], h = i >= 1 && H[i] === v.s[k] && S.taf && S.taf(i); if (h && h[0] !== want && h[1] > (opt.taf ?? 0.95)) add(want === 'heavy' ? 'H' : 'R', want === 'heavy' ? 'light' : 'heavy', u, { letter: v.s[k] }); };
  // حُذفت الغنة كلها: لا نون ولا ميم، والحرف التالي قريب
  const gone = (b, lo) => { const e = b < v.s.length ? v.map[b] : v.h1; return e >= lo && !/[نمں۾]/.test(H.slice(lo, e + 1)) && hide(lo, e, true); };
  const near0 = v.map.findIndex(i => i >= 0);
  for (const u of U) {
    const [c, a, b] = u, g = v.s[a]; let [x, y] = seg(v, a, b); const tail = b >= v.s.length;
    if (v.partial && b >= v.reach && !(c === 'Q' && v.final && tail && v.reach >= a - 1)) continue;
    if (ALLOW[c]) {
      let [n, s, e] = run(H, x - 1, y + 1, g);
      if (c === 'e') { if (!n) continue; }
      if (!n) { // المد محذوف: بقيت الحركة القصيرة وحدها
        const i = v.map[a - 1] ?? -1; if (c === 'n' && tail) continue; // آخر الموصول قد يُقصر لالتقاء الساكنين
        if (i >= 0 && sure(i, i + 1, 0.8) && c !== 'e') add(c, 'none', u, { got: 1, want: WANT[c] }); continue;
      }
      const unit = tempo.unit, sec = dur(S, s, e), tc = unit ? sec / unit : 0;
      let got = n;
      if (n >= 4 && tc) got = tc >= 8.3 ? 6 : tc >= 7 ? 5 : 4; // الرموز تقف عند ٤، فالزمن يفصل بين ٤ و٦
      if (n >= 4 && !tc) got = ALLOW[c].includes(6) ? 6 : 4;
      const okd = ALLOW[c], close = okd.reduce((p, q) => Math.abs(q - got) < Math.abs(p - got) ? q : p);
      if (c === 'l') { if (n <= 3) add(c, 'short', u, { got: n, want: 6 }); else if (tc && tc < 4.6) add(c, 'short', u, { got: 4, want: 6 }); }
      else if (c === 'n') { if (n >= 4 && (tc ? tc > (opt.nl ?? 4.4) : sec > (opt.ns ?? 0.85)) && sure(s, e, 0.5)) add(c, 'long', u, { got: tc ? Math.min(6, Math.round(tc / 2) * 2) : 4, want: 2 }); }
      else if ((c === 'm' || c === 't') && brief(s, e, opt.ms ?? 1, opt.mr ?? 6.5)) add(c, 'short', u, { got: Math.min(3, Math.max(2, Math.round(tc) || n)), want: 4 });
      else if (Math.abs(got - close) > 1 || (c === 't' && n <= 2)) add(c, got < close ? 'short' : 'long', u, { got, want: WANT[c] });
      else if (c === 'm' && n <= 2 && opt.strict !== false) add(c, 'short', u, { got: n, want: 4, soft: true }); // القصر وجه جائز من طيبة النشر: تنبيه لا خطأ
      continue;
    }
    if (c === 'Q') {
      if (tail && !v.final) { if (v.w === S.lastW) continue; }
      const i = v.map[a - 1] ?? -1;
      if (i >= 0 && H.slice(i, i + 3).includes('ڇ')) continue;
      const lo = i >= 0 ? i : Math.max(v.h0, y - 1), hi = i >= 0 ? i + 2 : y + 1; // حرف القلقلة بلا نبرة يُسمع أحيانًا حرفًا آخر أو لا يُسمع
      if (S.peak('ڇ', lo, hi) < (opt.q ?? 0.3) && (i < 0 ? tail : (v.final && tail) || sure(i, i + 1, 0.6))) add(c, 'none', u, { letter: v.s[a - 1] });
    } else if (c === 'k') {
      const lo = (v.map[a - 1] ?? -1) >= 0 ? v.map[a - 1] + 1 : x, z = H.slice(lo, Math.max(lo, y) + 1), i = z.search(/[نم]/), n = (z.match(/ں/g) || []).length;
      if (!n && i >= 0 && sure(lo + i, lo + i + 1, 0.6)) add(c, 'izhar', u);
      else if (n ? hide(lo, y) : lo > 0 && (v.map[b] >= 0 ? hide(lo, v.map[b], true) : gone(b, lo))) add(c, 'short', u); // ومنه حذف النون كلها: «أَتَ» في «أنتَ»
    } else if (c === 'q' || c === 's') {
      const lo = Math.max(0, x - 1), z = H.slice(lo, y + 1), i = z.search(/[نم]/);
      if (!z.includes('۾') && i >= 0 && sure(lo + i, lo + i + 1, 0.6) && (z[i] === 'ن' || hold(lo + i, y))) add(c, z[i] === 'ن' ? 'izhar' : 'short', u);
      else if (z.includes('۾') ? hold(H.indexOf('۾', lo), H.lastIndexOf('۾', y) + 1) : i < 0 && v.map[a - 1] >= 0 && gone(b, v.map[a - 1] + 1)) add(c, 'short', u);
    } else if (c === 'g' || c === 'i' || c === 'y') {
      const [n, s, e] = run(H, x - 1, y + 1, g);
      const nun = c === 'i' && g !== 'ن' && n && H[s - 1] === 'ن'; // نون ظاهرة قبل الحرف مباشرة
      if (nun) { if (sure(s - 1, s, 0.6)) add(c, 'izhar', u, { letter: g }); }
      else if (n && e < H.length && hold(s, e)) add(c, 'short', u);
    } else if (c === 'j') {
      const [n, s] = run(H, x - 1, y + 1, g); if (n && H[s - 1] === 'ن' && sure(s - 1, s, 0.6)) add(c, 'izhar', u, { letter: g });
    } else if (c === 'z') {
      const z = H.slice(Math.max(0, x - 1), y + 1); if (z.includes('ںں') && !z.includes('ن')) { const i = H.indexOf('ں', Math.max(0, x - 1)); if (sure(i, i + 2, 0.7)) add(c, 'ikhfa', u); }
    } else if (c === 'S') {
      const [n, s, e] = run(H, x, y, g); if (n === 1 && a !== near0 && sure(s - 1, e + 1, 0.85)) add(c, 'none', u, { letter: g });
    } else if ((c === 'H' || c === 'R') && S.taf) {
      heavy.push(a); weigh(a, c === 'H' ? 'heavy' : 'light', u);
    }
  }
  // بقية الحروف مرقّقة دائمًا
  for (let k = 0; k < v.s.length; k++) if ('بتثجحدذزسشعفكه'.includes(v.s[k]) && v.s[k - 1] !== v.s[k] && !heavy.includes(k)) weigh(k, 'light', ['R', k, k + 1]);
  // وصل بعد مد منفصل وقُرئ حركتين كأنه وقف: لا سكتة بعده
  if ((v.f === 1 || v.f === 3) && !v.final) {
    const m = forms(S.words[v.w])[v.f - 1].u.find(u => u[0] === 'm' && u[2] >= forms(S.words[v.w])[v.f - 1].s.length), g = v.s[v.s.length - 1];
    if (m && 'اۥۦ'.includes(g)) {
      const k = v.s.indexOf(g, v.s.length - 2), i = v.map[k - 1] ?? -1, j = v.map[k - 2] ?? -1, [n, s0, e0] = run(H, v.h0, v.h1 + 1, g); // قد تُحذف الألف كلها: «لَنَ إنك»
      const [s, e] = n ? [s0, e0] : i >= 0 ? [i + 1, i + 1] : j >= 0 ? [j + 1, j + 1] : [0, 0];
      if (e && e < H.length && brief(s, e, opt.ms ?? 1, opt.mr ?? 6.5, true)) add('m', 'short', m, { got: n ? 2 : 1, want: 4 });
    }
  }
  return out;
}
