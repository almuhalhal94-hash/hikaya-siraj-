// من احتمالات النموذج (إطار كل ٢٠ مللي ثانية) إلى نص الأصوات مع زمن كل صوت وثقته
export const PH = ['ء', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي', 'ا', 'ۦ', 'ۥ', 'َ', 'ُ', 'ِ', '۪', 'ـ', 'ٲ', 'ڇ', 'ں', '۾', 'ۜ', 'ؙ'];
const V = PH.length + 1, ID = new Map(PH.map((c, i) => [c, i + 1]));

/** lp: لوغاريتم الاحتمال [T × 43]، tf: التفخيم [T × 4] (فراغ، مفخّم، مرقّق، مفخّم يسيرًا)، off: زمن أول إطار بالثواني، skip: ما قبله حُكم عليه فيُترك */
export function decodeFrames(lp, tf, T, off = 0, skip = -Infinity) {
  let heard = '', prev = 0, last = 0; const p = [], t = [], fr = [];
  for (let q = 0; q < T; q++) {
    let k = 0, v = -Infinity; const a = q * V;
    for (let i = 0; i < V; i++) if (lp[a + i] > v) { v = lp[a + i]; k = i; }
    if (k) { last = q; if (k !== prev && off + (q + 0.5) * 0.02 >= skip) { heard += PH[k - 1]; p.push(Math.exp(v)); t.push(off + (q + 0.5) * 0.02); fr.push(q); } }
    prev = k;
  }
  t.push(off + (last + 1) * 0.02); fr.push(T);
  const clamp = q => Math.max(0, Math.min(T, q));
  /** أعلى احتمال للصوت c بين إطاري الصوتين i وe */
  const peak = (c, i, e) => { const id = ID.get(c); let m = -Infinity; for (let q = clamp(fr[i] ?? T), z = clamp((fr[e] ?? T) + 1); q < z; q++) m = Math.max(m, lp[q * V + id]); return Math.exp(m); };
  const taf = (i, e) => {
    let H = 0, L = 0; for (let q = clamp(fr[i] - 3), z = clamp((fr[e] ?? T) + 1); q < z; q++) { H = Math.max(H, Math.exp(tf[q * 4 + 1]), Math.exp(tf[q * 4 + 3])); L = Math.max(L, Math.exp(tf[q * 4 + 2])); }
    return [H, L];
  };
  return { heard, p, t, fr, peak, taf };
}
