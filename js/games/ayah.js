// لعبة «رتّب الآية»: كلمات آية من قصار السور مبعثرة، يلمسها الطفل بترتيبها فتنتظم في سطر المصحف.
// النص من content/quran.json (api.alquran.cloud) لا يُكتب باليد، وبعد إتمام الآية تُسمع تلاوتها للشيخ العفاسي
// بلا أي مؤثر فوقها. وفي المستويات العليا (extra) كلمة دخيلة من آية أخرى يعرف الطفل أنها ليست من هذه.
// وبعد خطأين يظهر زر سماع الآية ليتذكّر، وتقف البطاقات حتى تنتهي التلاوة. علامات الوقف تبقى ملتصقة بكلمتها كما هي في البيانات.
import { content, fill, html, num, suraName, wait } from '../core.js';
import { sparkle } from '../sky.js';
import { sfx } from '../audio.js';
import { shuffled } from './order.js';
import { choose as pickFor, mark } from './memory.js';

export default function ayah(board, api) {
  const { level, t } = api;
  let alive = true, scolded = false, r = 0, mistakes = 0, slips = 0, miss = false, rounds = [], pool = [], audio = null;
  const root = html(`
    <div class="ay">
      <div class="ay__dots" aria-hidden="true"></div>
      <figure class="ay__card"><figcaption></figcaption><p class="ay__line" dir="rtl"></p></figure>
      <div class="ay__tiles"></div>
      <button class="ay__hear btn btn--ghost" type="button" hidden></button>
      <button class="ay__listen btn btn--ghost" type="button" hidden></button>
    </div>`);
  const line = root.querySelector('.ay__line'), tiles = root.querySelector('.ay__tiles'), cap = root.querySelector('figcaption');
  const listen = root.querySelector('.ay__listen');
  const hear = root.querySelector('.ay__hear');
  hear.textContent = t.hear;
  board.append(root);
  const intro = level.extra ? t.intro_extra : t.intro;
  api.say(intro);

  content('quran').then(q => {
    if (!alive) return;
    pool = q.surahs.filter(s => level.surahs.includes(s.n))
      .flatMap(s => s.ayahs.map(a => ({ s, a, key: `${s.n}:${a.n}` })))
      .filter(x => x.a.w.length >= (level.min || 3) && x.a.w.length <= (level.max || 7));
    rounds = pickFor('ayah', pool, level.count || 3, x => x.key);
    root.querySelector('.ay__dots').innerHTML = '<i></i>'.repeat(rounds.length);
    show();
  });

  function show() {
    const { s } = rounds[r], a = { ...rounds[r].a, w: rounds[r].a.w.map(w => w.replace(/^\ufeff/, '')) };
    root.querySelectorAll('.ay__dots i').forEach((d, k) => { d.classList.toggle('is-done', k < r); d.classList.toggle('is-now', k === r); });
    cap.textContent = fill(t.from, { name: suraName(s.name), a: num(a.n) });
    line.textContent = ''; tiles.textContent = ''; listen.hidden = true; hear.hidden = true; miss = false; slips = 0;
    const slots = a.w.map(() => { const x = html('<span class="ay__slot"></span>'); line.append(x, ' '); return x; });
    const end = html('<span class="ay__end"></span>'); end.textContent = `۝${num(a.n)}`; line.append(end);
    let next = 0;
    let order; do order = shuffled(a.w.map((_, i) => i)); while (a.w.length > 1 && order.every((v, i) => v === i));
    // الكلمة الدخيلة: من آية أخرى في المستوى، وليست في هذه الآية
    const plain = w => w.replace(/[^\u0621-\u064a\u0671]/g, ''), mine = new Set(a.w.map(plain));
    const strange = level.extra ? shuffled(pool.filter(x => x.key !== rounds[r].key).flatMap(x => x.a.w.map(w => w.replace(/^\ufeff/, ''))).filter(w => plain(w).length > 3 && !mine.has(plain(w)))).slice(0, level.extra) : [];
    if (strange.length) order = shuffled([...order, ...strange.map((_, k) => a.w.length + k)]);
    order.forEach((i, k) => {
      const b = html(`<button type="button" class="ay__tile" style="--i:${k}"></button>`);
      const word = a.w[i] ?? strange[i - a.w.length];
      b.textContent = word;
      b.addEventListener('click', async () => {
        if (b.disabled) return;
        if (word !== a.w[next]) { // كلمة مكررة في الآية تُقبل في أي موضع لها
          mistakes++; slips++; miss = scolded = true;
          b.classList.remove('is-wrong'); void b.offsetWidth; b.classList.add('is-wrong');
          if (i >= a.w.length) { api.teach(t.stranger); b.disabled = true; b.classList.add('is-used'); }
          else api.teach(next ? t.not_yet : t.not_first);
          if (slips >= 2) hear.hidden = false;
          return;
        }
        sfx.tap();
        b.disabled = true; b.classList.add('is-used');
        slots[next].textContent = a.w[next]; slots[next].classList.add('is-full');
        next++;
        // رسالة الخطأ لا تبقى بعد أن يصيب
        if (next < a.w.length) { if (scolded) { scolded = false; api.say(t.keep_on); } return; }
        scolded = false; api.say(t.done);
        tiles.querySelectorAll('.ay__tile').forEach(x => { x.disabled = true; x.classList.add('is-used'); }); hear.hidden = true;
        mark('ayah', rounds[r].key, !miss);
        line.classList.add('is-done'); sparkle(line, { count: 18, power: 4 });
        await wait(500);
        if (!alive) return;
        recite(a);
      });
      tiles.append(b);
    });
    hear.onclick = () => { // يسمع الآية ثم يكمل؛ لا لمس ولا مؤثرات فوق التلاوة
      if (audio) audio.pause();
      const x = audio = new Audio(`assets/quran/${a.a}`), done = () => { if (audio !== x) return; audio = null; tiles.classList.remove('is-wait'); hear.disabled = false; };
      tiles.classList.add('is-wait'); hear.disabled = true;
      x.addEventListener('ended', done); x.addEventListener('error', done);
      x.play().catch(done);
    };
    root.querySelector('.ay__card').classList.remove('is-in'); void root.offsetWidth; root.querySelector('.ay__card').classList.add('is-in');
  }

  // التلاوة بعد الإتمام، ثم الآية التالية. إن لم يعمل الصوت يظهر زر «التالية».
  function recite(a) {
    if (audio) audio.pause();
    audio = new Audio(`assets/quran/${a.a}`);
    const go = async () => {
      if (!alive) return;
      line.classList.remove('is-done');
      if (++r < rounds.length) { show(); api.say(level.extra ? intro : t.new_ayah); }
      else api.win(mistakes === 0 ? 3 : mistakes <= 3 ? 2 : 1);
    };
    listen.hidden = false; listen.textContent = t.next;
    listen.onclick = () => { if (audio) audio.pause(); audio = null; sfx.tap(); go(); };
    audio.addEventListener('ended', async () => { await wait(500); if (audio) { audio = null; go(); } });
    audio.play().catch(() => {});
  }

  return () => { alive = false; if (audio) audio.pause(); };
}
