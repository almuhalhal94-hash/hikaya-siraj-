// «أطفالي»: لكل طفل ملف خاص (اسمه، لون فانوسه، علامته، نجومه وحكاياته). المسار #/kids.
// القائمة في kids (core.js)، والنصوص في ui.kids. تبديل الطفل يعيد تحميل الموقع على الرئيسية.
import { kids, readKid, KID_COLORS, KID_SIGNS, html, num, fill } from '../core.js';
import { lanternSvg, signSvg } from '../kids-art.js';
import { sparkle } from '../sky.js';
import { sfx } from '../audio.js';

const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const clean = s => s.replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

export default function kidsView(el, { ui }) {
  const t = ui.kids;
  const page = html(`
    <section class="page kd">
      <header class="page__head">
        <a class="backlink" href="#/">${CHEVRON}<span></span></a>
        <h1></h1><p></p>
      </header>
      <div class="kd__grid"></div>
      <section class="kd-form" hidden></section>
      <p class="kd__note"></p>
    </section>`);
  const $ = q => page.querySelector(q);
  $('.backlink span').textContent = ui.common.home;
  $('h1').textContent = t.title; $('.page__head p').textContent = t.sub; $('.kd__note').textContent = t.note;

  function grid() {
    const box = $('.kd__grid'); box.textContent = '';
    kids.list.forEach((k, i) => {
      const s = readKid(k.id), now = k.id === kids.current.id;
      const card = html(`<button class="kd-card${now ? ' is-now' : ''}" type="button" style="--kid:${k.color};--i:${i}">
        ${lanternSvg(k.color, k.sign)}<b></b><span class="kd-card__stats"></span><em class="kd-card__now"></em></button>`);
      card.querySelector('b').textContent = k.name || t.no_name;
      card.querySelector('.kd-card__stats').textContent = fill(t.stats, { s: num(s.stars || 0), n: num((s.completed || []).length) });
      card.querySelector('em').textContent = now ? t.now : t.tap;
      card.addEventListener('click', () => {
        if (now) { sfx.tap(); form(k); return; }
        sfx.door(); sparkle(card, { count: 20, power: 5 });
        setTimeout(() => kids.use(k.id), 450);
      });
      box.append(card);
    });
    const add = html(`<button class="kd-card kd-card--add" type="button" style="--i:${kids.list.length}">
      <span class="kd-card__ring" aria-hidden="true"></span><b></b><span class="kd-card__stats"></span></button>`);
    add.querySelector('b').textContent = t.add; add.querySelector('.kd-card__stats').textContent = t.add_sub;
    add.addEventListener('click', () => { sfx.tap(); form(null); });
    box.append(add);
  }

  /** نموذج إضافة طفل أو تعديل الحالي. */
  function form(kid) {
    const used = kids.list.map(k => k.color);
    let color = kid?.color || KID_COLORS.find(c => !used.includes(c)) || KID_COLORS[0];
    let sign = kid?.sign || KID_SIGNS[kids.list.length % KID_SIGNS.length];
    const f = $('.kd-form'); f.hidden = false; f.textContent = '';
    const body = html(`<form novalidate>
      <div class="kd-form__preview"></div>
      <h2></h2>
      <input class="namebox__input" maxlength="16" type="text" autocomplete="off" enterkeyhint="done">
      <p class="kd-form__label kd-form__label--c"></p><div class="kd-form__colors"></div>
      <p class="kd-form__label kd-form__label--s"></p><div class="kd-form__signs"></div>
      <div class="kd-form__acts"><button class="btn" type="submit"></button><button class="btn btn--ghost kd-cancel" type="button"></button></div>
      <button class="kd-del" type="button" hidden></button>
    </form>`);
    f.append(body);
    const q = s => body.querySelector(s), input = q('input');
    q('h2').textContent = kid ? t.edit_title : t.add_title;
    input.placeholder = t.name_ph; input.setAttribute('aria-label', t.name_ph); input.value = kid?.name || '';
    q('.kd-form__label--c').textContent = t.color; q('.kd-form__label--s').textContent = t.sign;
    q('button[type=submit]').textContent = kid ? t.save : t.create; q('.kd-cancel').textContent = t.cancel;
    const paint = () => {
      q('.kd-form__preview').innerHTML = lanternSvg(color, sign);
      body.querySelectorAll('.kd-sw').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === color)));
      body.querySelectorAll('.kd-sg').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.s === sign)); b.innerHTML = signSvg(b.dataset.s, color); });
    };
    KID_COLORS.forEach(c => {
      const b = html(`<button class="kd-sw" type="button" data-c="${c}" style="--c:${c}"></button>`);
      b.setAttribute('aria-label', t.color);
      b.addEventListener('click', () => { sfx.step(); color = c; paint(); });
      q('.kd-form__colors').append(b);
    });
    KID_SIGNS.forEach(s => {
      const b = html(`<button class="kd-sg" type="button" data-s="${s}"></button>`);
      b.setAttribute('aria-label', t.signs[s]);
      b.addEventListener('click', () => { sfx.step(); sign = s; paint(); });
      q('.kd-form__signs').append(b);
    });
    paint();
    q('.kd-cancel').addEventListener('click', () => { sfx.tap(); f.hidden = true; });
    if (kid && kids.list.length > 1) {
      const del = q('.kd-del'); del.hidden = false; del.textContent = t.delete;
      let armed = false;
      del.addEventListener('click', () => {
        if (!armed) { armed = true; sfx.oops(); del.textContent = fill(t.delete_sure, { name: kid.name || t.no_name }); del.classList.add('is-armed'); return; }
        kids.remove(kid.id);
      });
    }
    body.addEventListener('submit', e => {
      e.preventDefault();
      const name = clean(input.value);
      if (!name) { sfx.oops(); input.focus(); body.classList.remove('is-shake'); void body.offsetWidth; body.classList.add('is-shake'); return; }
      sfx.success();
      if (kid) {
        kids.update(kid.id, { name, color, sign });
        document.dispatchEvent(new CustomEvent('siraj:kid'));
        f.hidden = true; grid();
      } else kids.add({ name, color, sign });
    });
    f.scrollIntoView({ behavior: 'smooth', block: 'center' });
    input.focus({ preventScroll: true });
  }

  grid();
  el.append(page);
}
