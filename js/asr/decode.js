// من احتمالات النموذج (إطار كل ٢٠ مللي ثانية، أو hop) إلى نص الأصوات مع زمن كل صوت وثقته
export const PH = ['ء', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي', 'ا', 'ۦ', 'ۥ', 'َ', 'ُ', 'ِ', '۪', 'ـ', 'ٲ', 'ڇ', 'ں', '۾', 'ۜ', 'ؙ'];
const V = PH.length + 1, ID = new Map(PH.map((c, i) => [c, i + 1]));

/** lp: لوغاريتم الاحتمال [T × 43]، tf: التفخيم [T × 4] (فراغ، مفخّم، مرقّق، مفخّم يسيرًا)، off: زمن أول إطار بالثواني، skip: ما قبله حُكم عليه فيُترك، hop: زمن الإطار */
export function decodeFrames(lp, tf, T, off = 0, skip = -Infinity, hop = 0.02) {
  let heard = '', prev = 0, last = 0; const p = [], t = [], fr = [];
  for (let q = 0; q < T; q++) {
    let k = 0, v = -Infinity; const a = q * V;
    for (let i = 0; i < V; i++) if (lp[a + i] > v) { v = lp[a + i]; k = i; }
    if (k) { last = q; if (k !== prev && off + (q + 0.5) * hop >= skip) { heard += PH[k - 1]; p.push(Math.exp(v)); t.push(off + (q + 0.5) * hop); fr.push(q); } }
    prev = k;
  }
  t.push(off + (last + 1) * hop); fr.push(T);
  const clamp = q => Math.max(0, Math.min(T, q));
  /** أعلى احتمال للصوت c بين إطاري الصوتين i وe */
  const peak = (c, i, e) => { const id = ID.get(c); let m = -Infinity; for (let q = clamp(fr[i] ?? T), z = clamp((fr[e] ?? T) + 1); q < z; q++) m = Math.max(m, lp[q * V + id]); return Math.exp(m); };
  // التفخيم: نبضة واحدة لكل حرف عند إطاره نفسه؛ وما ابتعد عنه لحرف مجاور
  const spikes = new Map();
  for (let q = 0; q < T; q++) {
    let k = 0, v = -Infinity; for (let i = 0; i < 4; i++) if (tf[q * 4 + i] > v) { v = tf[q * 4 + i]; k = i; }
    if (k) spikes.set(q, [k === 2 ? 'light' : 'heavy', Math.exp(v)]);
  }
  const taf = i => spikes.get(fr[i]) || spikes.get(fr[i] - 1) || null; // [light|heavy، الثقة]
  return { heard, p, t, fr, peak, taf, lp, lo: clamp(Math.ceil((skip - off) / hop - 0.5)) }; // lo: أول إطار لم يُحكم عليه
}
