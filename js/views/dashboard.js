// «لوحة الأهل» في صفحة الأهالي: تقدّم كل طفل من ملفه في هذا الجهاز (بلا إرسال أي بيانات).
// النصوص في ui.dash، والأرقام من readKid لكل طفل، ورفوف الحكايات من library.json، والفيديوهات من learn.json.
import { kids, readKid, content, counted, html, num, fill, dayKey } from '../core.js';
import { lanternSvg } from '../kids-art.js';
import { sfx } from '../audio.js';
import familyCorner from './family.js';

const keyAt = off => { const n = new Date(); return dayKey(new Date(n.getFullYear(), n.getMonth(), n.getDate() + off)); };

export default async function dashboard(ui) {
  const t = ui.dash;
  const [lib, learn, quran, { stories }] = await Promise.all([content('library'), content('learn'), content('quran'), content('catalog')]);
  const titles = new Map(stories.map(s => [s.id, s.title])), byId = new Map(stories.map(s => [s.id, s]));
  const box = html(`<section class="db"><h2></h2><p class="db__intro"></p><div class="db__tabs" role="tablist"></div><div class="db__body"></div>
    <section class="db-films"><h3></h3><p></p><div class="db-films__row"></div></section></section>`);
  const $ = q => box.querySelector(q);
  $('h2').textContent = t.title; $('.db__intro').textContent = t.intro;
  let sel = kids.current.id;

  const tabs = () => {
    $('.db__tabs').textContent = '';
    kids.list.forEach(k => {
      const b = html(`<button class="db-tab" type="button" role="tab" style="--kid:${k.color}">${lanternSvg(k.color, k.sign)}<span></span></button>`);
      b.querySelector('span').textContent = k.name || ui.kids.no_name;
      b.setAttribute('aria-selected', String(k.id === sel));
      b.addEventListener('click', () => { sfx.tap(); sel = k.id; tabs(); body(); });
      $('.db__tabs').append(b);
    });
    const m = html('<a class="db-tab db-tab--add" href="#/kids"></a>');
    m.textContent = t.manage;
    $('.db__tabs').append(m);
  };

  function tile(label, value, sub, pct) {
    const d = html(`<div class="db-tile"><small></small><b></b><span></span>${pct == null ? '' : '<i class="db-bar"><i></i></i>'}</div>`);
    d.querySelector('small').textContent = label; d.querySelector('b').textContent = value; d.querySelector('span').textContent = sub || '';
    if (pct != null) d.querySelector('.db-bar i').style.width = `${Math.round(Math.min(1, pct) * 100)}%`;
    return d;
  }

  function body() {
    const s = readKid(sel), k = kids.list.find(x => x.id === sel), B = $('.db__body');
    B.textContent = ''; B.style.setProperty('--kid', k.color);
    B.append(familyCorner(ui, k, s, byId));
    const done = new Set(s.completed || []);
    const total = lib.shelves.reduce((a, sh) => a + sh.items.filter(i => i.story).length, 0);

    // أيام هذا الأسبوع (من السبت)
    const back = (new Date().getDay() + 1) % 7, week = Array.from({ length: back + 1 }, (_, i) => keyAt(i - back));
    const visits = week.filter(d => (s.days || []).includes(d)).length;
    const pr = s.salati?.days || {}, prayers = week.reduce((a, d) => a + (pr[d] || []).length, 0);
    const full = Object.values(pr).filter(d => d.length >= 5).length;
    const q = s.quran || {}, heard = Object.values(q).filter(x => x?.heard).length, hifz = Object.values(q).filter(x => x?.hifz).length;
    const gameStars = Object.values(s.games || {}).flat().reduce((a, v) => a + (v || 0), 0);
    const ad = s.adhkarTotal || {};

    // أسبوعه في رسم واحد: صلوات كل يوم (من السبت)، والنقطة تعني أنه زار سراج يومها
    const wk = html('<div class="db-week"><header><h3></h3><small></small></header><div class="db-week__bars"></div></div>');
    wk.querySelector('h3').textContent = t.week; wk.querySelector('small').textContent = t.week_sub;
    Array.from({ length: 7 }, (_, i) => keyAt(i - back)).forEach((d, i) => {
      const n = (pr[d] || []).length, b = html(`<div class="db-week__day${i === back ? ' is-today' : ''}${i > back ? ' is-later' : ''}"><i style="--h:${(n / 5) * 100}%;--d:${i * 70}ms"></i><b></b><small></small></div>`);
      b.querySelector('b').textContent = n ? num(n) : '';
      b.querySelector('small').textContent = t.week_days[i];
      if ((s.days || []).includes(d)) b.classList.add('is-seen');
      wk.querySelector('.db-week__bars').append(b);
    });
    B.append(wk);
    const grid = html('<div class="db-grid"></div>');
    grid.append(
      tile(t.stars, `★ ${num(s.stars || 0)}`, fill(t.badges, { n: num((s.badges || []).length) })),
      tile(t.visits, fill(t.of, { n: num(visits), all: counted(back + 1, ui.count.of_days) }), fill(t.all_days, { n: num((s.days || []).length) }), visits / (back + 1)),
      tile(t.stories, fill(t.of, { n: num(done.size), all: num(total) }), titles.has(s.lastStoryId) ? fill(t.last, { x: titles.get(s.lastStoryId) }) : '', done.size / total),
      tile(t.prayers, fill(t.of, { n: num(prayers), all: num((back + 1) * 5) }), fill(t.full_days, { n: num(full) }), prayers / ((back + 1) * 5)),
      tile(t.quran, fill(t.hifz, { n: num(hifz), all: num(quran.surahs.length) }), fill(t.heard, { n: num(heard) }), hifz / quran.surahs.length),
      tile(t.adhkar, fill(t.adhkar_v, { m: num(ad.morning || 0), e: num(ad.evening || 0) }), ''),
      tile(t.hadith, fill(t.hadith_v, { n: num(s.hadith?.days?.length || 0) }), fill(t.hadith_h, { n: num(s.hadith?.hifz?.length || 0) })),
      tile(t.games, `★ ${num(gameStars)}`, '')
    );
    B.append(grid);

    // الرفوف
    const shelves = html('<div class="db-shelves"><h3></h3></div>');
    shelves.querySelector('h3').textContent = t.shelves;
    lib.shelves.forEach(sh => {
      const ids = sh.items.filter(i => i.story), n = ids.filter(i => done.has(i.story)).length;
      const next = ids.find(i => !done.has(i.story));
      const row = html('<div class="db-shelf"><b></b><i class="db-bar"><i></i></i><span></span></div>');
      row.querySelector('b').textContent = sh.title;
      row.querySelector('.db-bar i').style.width = `${ids.length ? Math.round(n / ids.length * 100) : 0}%`;
      row.querySelector('span').textContent = fill(t.shelf_v, { n: num(n), all: num(ids.length) }) + (next && n ? fill(t.shelf_next, { x: next.name }) : '');
      shelves.append(row);
    });
    B.append(shelves);

    // تعلّم الوضوء والصلاة
    const lr = html('<div class="db-learn"><h3></h3></div>');
    lr.querySelector('h3').textContent = t.learn;
    learn.lessons.forEach(l => {
      const m = s.learn?.[l.id] || {};
      const row = html('<p class="db-learn__row"><b></b> <span></span></p>');
      row.querySelector('b').textContent = l.title;
      row.querySelector('span').textContent = m.cert ? fill(t.learn_cert, { cert: l.cert }) : fill(t.learn_v, { n: num((m.seen || []).length), all: counted(l.steps.length, ui.count.step) });
      lr.append(row);
    });
    B.append(lr);

    // اقتراحات للأهل
    const tips = [];
    if (!s.learn?.wudu?.cert) tips.push(t.tip_wudu);
    if (prayers < (back + 1) * 3) tips.push(t.tip_salah);
    if (!hifz) tips.push(t.tip_quran);
    if (done.size < 3) tips.push(t.tip_story);
    if (!tips.length) tips.push(t.tip_great);
    const tp = html('<div class="db-tips"><h3></h3><ul></ul></div>');
    tp.querySelector('h3').textContent = fill(t.tips, { name: k.name || ui.kids.no_name });
    tips.slice(0, 3).forEach(x => { const li = document.createElement('li'); li.textContent = x; tp.querySelector('ul').append(li); });
    B.append(tp);
  }

  // شاهدوا معًا: فيلما الوضوء والصلاة
  $('.db-films h3').textContent = t.films; $('.db-films p').textContent = t.films_sub;
  learn.lessons.forEach(l => {
    const f = html(`<figure class="db-film"><video controls playsinline preload="none" poster="${l.dir}/film.jpg" src="${l.dir}/film.mp4"></video><figcaption></figcaption></figure>`);
    f.querySelector('figcaption').textContent = l.title;
    $('.db-films__row').append(f);
  });

  tabs(); body();
  return box;
}
