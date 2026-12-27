// تلاوة الشيخ مشاري العفاسي معيارًا للنطق: تشغيل كلمة أو كلمات بعينها من الآية بصوته، بتوقيت الكلمات.
// قصار السور والفاتحة من ملفات الموقع (assets/quran)، وغيرها بالبث من verses.quran.com.
import { content } from './core.js';

// ——— توقيت كلمات التلاوة: محلي للعفاسي في قصار السور، ومن api.quran.com لغيره ———
const timings = new Map();
export function fetchTimes(rid, n) {
  const k = `${rid}:${n}`;
  if (!timings.has(k)) {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 9000);
    timings.set(k, fetch(`https://api.quran.com/api/v4/recitations/${rid}/by_chapter/${n}?per_page=300&fields=segments`, { signal: ctl.signal })
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(d => Object.fromEntries(d.audio_files.map(f => [Number(f.verse_key.split(':')[1]),
        (f.segments || []).filter(x => x.length >= 4).map(x => x.map(Number)).sort((a, b) => a[0] - b[0]).map(x => [x[2], x[3]])])))
      .catch(() => { timings.delete(k); return {}; })
      .finally(() => clearTimeout(tm)));
  }
  return timings.get(k);
}

const pad = n => String(n).padStart(3, '0');
let audio = null, stopAt = 0, raf = 0, onEnd = null;
export function hush() { cancelAnimationFrame(raf); if (audio) audio.pause(); const f = onEnd; onEnd = null; f?.(); }

/** يشغّل كلمات الآية من u0 إلى u1 (أو الآية كلها إن لم تُذكر). total: عدد كلمات الآية. يعيد وعدًا ينتهي بانتهاء الصوت */
export async function sayWords(n, a, u0, u1, total) {
  hush();
  audio ||= new Audio();
  const local = (await content('quran')).surahs.find(s => s.n === n)?.ayahs[a - 1];
  audio.src = local ? `assets/quran/${pad(n)}${pad(a)}.mp3` : `https://verses.quran.com/Alafasy/mp3/${pad(n)}${pad(a)}.mp3`;
  const unlocked = audio.play(); audio.pause(); unlocked?.catch(() => {}); // يفتح الصوت بلمسة المستخدم قبل انتظار التوقيت
  const t = u0 === undefined ? null : local ? local.t : (await fetchTimes(7, n))[a];
  const fits = t && t.length === total; // توقيت لا يطابق كلمات النص: تُسمع الآية كاملة
  if (fits) { audio.currentTime = Math.max(0, t[u0][0] / 1000 - 0.04); stopAt = t[u1][1] / 1000 + 0.12; } else { audio.currentTime = 0; stopAt = Infinity; }
  await new Promise((res, rej) => {
    onEnd = res;
    audio.onended = hush;
    const watch = () => { if (audio.currentTime >= stopAt) { hush(); return; } raf = requestAnimationFrame(watch); };
    audio.play().then(watch, e => { onEnd = null; e?.name === 'AbortError' ? res() : rej(e); });
  });
}
