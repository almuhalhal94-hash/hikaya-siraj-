// ترجمة حكم محرك «تلاوة» إلى ما تعرضه شاشة التسميع: خطأ بيّن في حركة أو حرف، أو «أعد الكلمة»، أو ملاحظة تجويد خفيفة.
const BASE = { 'ɫ': 'ل', 'ʀ': 'ر', 'ŋ': 'ن', 'ɱ': 'م', Q: 'ق', T: 'ط', B: 'ب', J: 'ج', D: 'د' }, V = { a: 'َ', i: 'ِ', u: 'ُ', 'ā': 'َ', 'ī': 'ِ', 'ū': 'ُ' };
const MADD = { muttasil: 't', muttasil_waqf: 't', munfasil: 'm', lazim: 'l', aarid: 'a', leen: 'e', tabii: 'n' }, GHUNNA = ['g', 'k', 'i', 'q', 's', 'y'];
const FAULT = /^(wrong_word|added_word|short_vowel|long_vowel|consonant_)/; // ما يغيّر الكلمة: حركة أو حرف أو كلمة

/** أول موضع اختلفت فيه الكلمة المسموعة عن المكتوبة */
function diff(want = '', got = '') {
  const a = [...want], b = [...got]; let i = 0, n = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (n < a.length - i && n < b.length - i && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  const x = a.slice(i, a.length - n), y = b.slice(i, b.length - n); let on = ''; for (let j = i; j-- > 0;) if (!V[a[j]]) { on = BASE[a[j]] || a[j]; break; }
  return { x, y, on, end: i >= a.length - 1 };
}
/** e: حدث المحرك، d: نطق الكلمة وأحكامها عند سراج. يعيد {fix} خطأ، أو {ask} يعيدها، أو {note} ملاحظة */
export function explain(e, d) {
  const c = e.errorClass, sure = e.state === 'confirmed';
  if (c === 'madd_natural') return sure && e.madd ? { note: { c: MADD[e.madd.rule] || 'n', k: e.madd.direction === 'long' ? 'long' : e.madd.held < 1.5 ? 'none' : 'short' } } : null;
  if (c === 'ghunna') return sure ? { note: { c: GHUNNA.find(r => (d?.[0]?.[1] || []).some(x => x[0] === r)) || 'g', k: 'short' } } : null;
  if (c === 'qalqalah') return sure ? { note: { c: 'Q', k: 'none' } } : null;
  if (c === 'tafkheem') { const { x } = diff(e.expected, e.observed); return sure ? { note: x[0] === 'ɫ' || x[0] === 'ʀ' ? { c: 'H', k: 'light' } : { c: 'R', k: 'heavy' } } : null; }
  // الشدة أكثر ما يتّهم به المحرك قارئًا مصيبًا، والمد الطبيعي قريب منها: يُطلب الإعادة ولا يُحكم بالخطأ
  if (!sure || !FAULT.test(c)) return { ask: { t: 'say' } };
  const { x, y, on, end } = diff(e.expected, e.observed);
  if (x.length === 1 && y.length === 1) {
    if (V[x[0]] && V[y[0]] && V[x[0]] !== V[y[0]]) return { fix: { t: 'vowel', on, want: V[x[0]], got: V[y[0]], end } };
    if (!V[x[0]] && !V[y[0]] && (BASE[x[0]] || x[0]) !== (BASE[y[0]] || y[0])) return { fix: { t: 'letter', on: '', want: BASE[x[0]] || x[0], got: BASE[y[0]] || y[0] } };
  }
  return { fix: null };
}
