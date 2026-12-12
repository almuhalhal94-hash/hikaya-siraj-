// صفحة «سجلّ التجربة» لوليّ الأمر (نسخة تجريبية): أين تردد الطفل، وأين توقف، وأين أخطأ، وأين خرج سريعًا.
// السجلّ في هذا الجهاز فقط (localStorage) ولا يُرسل لأي مكان.
import { html, num } from '../core.js';
import { labLog } from '../lab.js';

const NAMES = { '': 'الرئيسية (الوادي)', stories: 'مكتبة الحكايات', quran: 'قرآني', games: 'الألعاب', adhkar: 'أذكاري', salati: 'صلاتي', hadith: 'حديث الأسبوع', house: 'خزانة الشهود', parents: 'صفحة الأهالي', kids: 'الأطفال', lab: 'سجلّ التجربة' };
const GAMES = { order: 'رتّب الأحداث', witness: 'من الشاهد؟', maze: 'متاهات الرحلات', map: 'أين حدثت؟', blank: 'الكلمة الناقصة', catch: 'صائد النجوم', pairs: 'بطاقات الشهود', ayah: 'رتّب الآية' };
function place(r) {
  const [a = '', b, c] = r.replace(/^#\/?/, '').split('/');
  if (a === 'stories' && b) return 'حكاية: ' + decodeURIComponent(b);
  if (a === 'games' && b) return `لعبة ${GAMES[b] || b}${c ? ` (المستوى ${num(+c)})` : ''}`;
  if (a === 'quran' && b) return `قرآني: سورة رقم ${num(+b)}`;
  if (a === 'adhkar' && b) return { morning: 'أذكار الصباح', evening: 'أذكار المساء', daily: 'أذكار يومي' }[b] || 'أذكاري';
  return NAMES[a] || a;
}
const sec = ms => num(Math.round(ms / 1000));
const KIND = {
  slow: e => `تردد ${sec(e.ms)} ثانية قبل أول لمسة`,
  idle: e => e.first ? 'دخل ولم يلمس شيئًا مدة طويلة' : 'توقف ولم يلمس شيئًا ١٠ ثوانٍ أو أكثر',
  quick: e => `خرج بعد ${sec(e.ms)} ثوانٍ فقط دون أن يلمس شيئًا`,
  oops: () => 'أخطأ في إجابة (وجاءته مساعدة)',
  win: () => 'نجح وسمع المديح'
};

export default async function lab(el) {
  const log = labLog.read();
  const by = {};
  log.forEach(e => {
    const k = place(e.r); const s = by[k] ||= { visits: 0, ms: 0, slow: 0, idle: 0, quick: 0, oops: 0, win: 0 };
    if (e.k === 'enter') s.visits++;
    if (e.k === 'leave') s.ms += e.ms || 0;
    if (s[e.k] !== undefined && e.k !== 'visits' && e.k !== 'ms') s[e.k]++;
  });
  const rows = Object.entries(by).map(([k, s]) => ({ k, ...s, score: s.slow * 2 + s.idle * 3 + s.quick * 2 + s.oops })).sort((a, b) => b.score - a.score);
  const page = html(`<section class="labp">
    <h1>سجلّ التجربة</h1>
    <p class="labp__lead">جرّب سراج مع طفلك ثم افتح هذه الصفحة: الأماكن مرتبة من الأكثر ترددًا. السجلّ في هذا الجهاز فقط ولا يُرسل لأحد.</p>
    <div class="labp__top"></div>
    <h2>كل الأماكن</h2>
    <div class="labp__table"></div>
    <h2>آخر ما حدث</h2>
    <ol class="labp__feed"></ol>
    <div class="labp__btns"><a class="btn btn--ghost" href="#/parents">رجوع</a><button class="btn btn--ghost labp__clear" type="button">امسح السجلّ</button></div>
  </section>`);
  const top = page.querySelector('.labp__top');
  const hot = rows.filter(r => r.score > 0).slice(0, 3);
  top.innerHTML = hot.length ? '' : '<p class="labp__empty">لا شيء بعد. دع طفلك يستعمل سراج، وسيظهر هنا أين تردد أو توقف.</p>';
  hot.forEach(r => {
    const c = html('<div class="labp__hot"><b></b><span></span></div>');
    c.querySelector('b').textContent = r.k;
    const bits = []; if (r.slow) bits.push(`تردد ${num(r.slow)}`); if (r.idle) bits.push(`توقف ${num(r.idle)}`); if (r.quick) bits.push(`خروج سريع ${num(r.quick)}`); if (r.oops) bits.push(`أخطاء ${num(r.oops)}`);
    c.querySelector('span').textContent = bits.join('، ');
    top.append(c);
  });
  const tb = page.querySelector('.labp__table');
  rows.forEach(r => {
    const d = html('<div class="labp__row"><b></b><span></span></div>');
    d.querySelector('b').textContent = r.k;
    d.querySelector('span').textContent = `زيارات ${num(r.visits)}، وقت ${sec(r.ms)} ث، تردد ${num(r.slow + r.idle)}، خروج سريع ${num(r.quick)}، أخطاء ${num(r.oops)}`;
    tb.append(d);
  });
  const feed = page.querySelector('.labp__feed');
  log.filter(e => KIND[e.k]).slice(-30).reverse().forEach(e => {
    const li = document.createElement('li');
    const t = new Date(e.at);
    li.textContent = `${num(t.getHours())}:${String(t.getMinutes()).padStart(2, '0').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d])} — ${place(e.r)}: ${KIND[e.k](e)}`;
    feed.append(li);
  });
  page.querySelector('.labp__clear').addEventListener('click', () => { labLog.clear(); location.reload(); });
  el.append(page);
}
