// «ركن الأهل» أعلى لوحة كل طفل: سؤال المائدة من حكايته، ورحلة يومه وفوانيس أسبوعه،
// وما تعلّمه هذا الأسبوع، وبطاقة الأسبوع للمشاركة. كل شيء من ملف الطفل في هذا الجهاز؛ لا يُرسل شيء.
// النصوص في ui.fam، والسؤال وجوابه من حقل ask في catalog.json (سؤال الاختيار في الحكاية نفسها).
import { html, num, fill, dayKey } from '../core.js';
import { STATIONS, COLORS, dayStations, weekDays, lanternArt } from '../journey.js';
import { sfx } from '../audio.js';

export function weekOf(s, byId) {
  const days = weekDays(), now = dayKey(), set = new Set(days);
  const read = [...new Set((s.readLog || []).filter(([d]) => set.has(d)).map(([, id]) => id))].filter(id => byId.has(id));
  const pr = s.salati?.days || {};
  return {
    days, now,
    lit: days.map(d => (d > now ? [] : dayStations(s, d))),
    read,
    prayers: days.reduce((a, d) => a + (pr[d] || []).length, 0),
    visits: days.filter(d => (s.days || []).includes(d)).length
  };
}

export default function familyCorner(ui, k, s, byId) {
  const t = ui.fam, V = ui.home.v2, name = k.name || ui.kids.no_name;
  const box = html(`<section class="fam">
      <article class="fam-ask"><header><span class="fam-ask__ic" aria-hidden="true"></span><div><h3></h3><small></small></div></header><div class="fam-ask__body"></div></article>
      <article class="fam-day"><header><h3></h3><small></small></header><div class="fam-day__row"></div><div class="fam-week"></div><p class="fam-week__sum"></p></article>
      <article class="fam-learnt"><h3></h3><ul></ul></article>
      <button class="btn fam-share" type="button"></button>
    </section>`);
  const $ = q => box.querySelector(q);
  box.style.setProperty('--kid', k.color);

  // ——— سؤال المائدة ———
  $('.fam-ask__ic').innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 13h16a8 8 0 0 1-16 0z" fill="currentColor"/><path d="M8 4q1.5 2 0 4M12 3q1.5 2.5 0 5M16 4q1.5 2 0 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M2.5 21h19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  $('.fam-ask h3').textContent = t.ask_title;
  const lastId = s.lastStoryId || (s.completed || []).at(-1);
  const st = lastId && byId.get(lastId), body = $('.fam-ask__body');
  if (!st) {
    $('.fam-ask small').textContent = t.ask_sub;
    const p = document.createElement('p'); p.className = 'fam-ask__empty'; p.textContent = fill(t.ask_none, { name }); body.append(p);
  } else {
    $('.fam-ask small').textContent = fill(s.storyDay === dayKey() ? t.ask_today : t.ask_last, { name, x: st.title });
    const qs = [];
    if (st.ask) qs.push({ q: st.ask.q, a: st.ask.a });
    qs.push({ q: fill(t.ask_lesson, { x: st.witness }), a: st.lesson });
    qs.push({ q: fill(/تحكي/.test(st.title) ? t.ask_tell_f : t.ask_tell, { x: st.witness }), a: t.ask_tell_a });
    qs.forEach((x, i) => {
      const row = html(`<div class="fam-q" style="--i:${i}"><b class="fam-q__n"></b><p class="fam-q__q"></p><button class="fam-q__show" type="button"></button><p class="fam-q__a" hidden></p></div>`);
      row.querySelector('.fam-q__n').textContent = num(i + 1);
      row.querySelector('.fam-q__q').textContent = x.q;
      row.querySelector('.fam-q__show').textContent = t.ask_show;
      row.querySelector('.fam-q__a').textContent = x.a;
      row.querySelector('.fam-q__show').addEventListener('click', e => { sfx.tap(); e.currentTarget.hidden = true; row.querySelector('.fam-q__a').hidden = false; });
      body.append(row);
    });
    const tip = document.createElement('p'); tip.className = 'fam-ask__tip'; tip.textContent = t.ask_tip; body.append(tip);
  }

  // ——— رحلة يومه وفوانيس الأسبوع ———
  const w = weekOf(s, byId), todayLit = w.lit[w.days.indexOf(w.now)] || [];
  $('.fam-day h3').textContent = fill(t.day_title, { name });
  $('.fam-day header small').textContent = fill(t.day_sub, { i: num(todayLit.length) });
  const label = { morning: V.q_morning, salati: V.q_salati, story: V.q_story, quran: V.j_quran, night: V.j_night };
  STATIONS.forEach(id => {
    const on = todayLit.includes(id);
    const c = html(`<span class="fam-st${on ? ' is-on' : ''}" style="--c:${COLORS[id]}"><i></i><small></small></span>`);
    c.querySelector('small').textContent = label[id];
    $('.fam-day__row').append(c);
  });
  let full = 0;
  w.days.forEach((d, i) => {
    if (w.lit[i].length === 5) full++;
    const c = html(`<span class="fam-wd${d === w.now ? ' is-today' : ''}${d > w.now ? ' is-later' : ''}">${lanternArt(w.lit[i], { size: 'mini', glow: k.color })}<small></small></span>`);
    c.querySelector('small').textContent = ui.dash.week_days[i];
    $('.fam-week').append(c);
  });
  $('.fam-week__sum').textContent = fill(t.week_sum, { full: num(full), r: num(w.read.length), p: num(w.prayers) });

  // ——— ما تعلّمه هذا الأسبوع (دروس الحكايات التي قرأها) ———
  $('.fam-learnt h3').textContent = fill(t.learnt, { name });
  const ul = $('.fam-learnt ul');
  if (!w.read.length) { const li = document.createElement('li'); li.className = 'is-empty'; li.textContent = t.learnt_none; ul.append(li); }
  w.read.slice(-6).reverse().forEach(id => {
    const x = byId.get(id), li = html('<li><b></b><span></span></li>');
    li.querySelector('b').textContent = x.title; li.querySelector('span').textContent = x.lesson;
    ul.append(li);
  });

  // ——— بطاقة الأسبوع ———
  const share = $('.fam-share');
  share.textContent = t.share;
  share.addEventListener('click', async () => {
    sfx.tap(); share.disabled = true; share.textContent = t.share_busy;
    try {
      const { weekCard } = await import('../share-card.js');
      await weekCard({ ui, k, name, w, full, byId });
    } catch (e) { console.error(e); }
    share.disabled = false; share.textContent = t.share;
  });
  return box;
}
