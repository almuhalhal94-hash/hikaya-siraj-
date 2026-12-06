// شاشة «من أنت؟»: تظهر مرة عند فتح التطبيق إذا كان في الجهاز أكثر من طفل، فيلمس الطفل فانوسه.
// النصوص في ui.kids (pick_*). اختيار طفل آخر يعيد التحميل على ملفه؛ اختيار الحالي يغلق الشاشة فقط.
import { kids, readKid, html, num, fill } from './core.js';
import { lanternSvg } from './kids-art.js';
import { sparkle } from './sky.js';
import { sfx } from './audio.js';

export function pickKid(ui) {
  if (!kids.needPick) return;
  const t = ui.kids;
  const box = html(`<div class="kp" role="dialog" aria-modal="true"><div class="kp__in">
    <h2></h2><p></p><div class="kp__grid"></div><a class="kp__add" href="#/kids"></a></div></div>`);
  const $ = q => box.querySelector(q);
  $('h2').textContent = t.pick_title; $('p').textContent = t.pick_sub; $('.kp__add').textContent = t.pick_add;
  box.setAttribute('aria-label', t.pick_title);
  const close = () => {
    kids.picked();
    box.classList.add('is-out');
    setTimeout(() => box.remove(), 420);
    document.removeEventListener('keydown', esc);
  };
  const esc = e => { if (e.key === 'Escape') close(); };
  kids.list.forEach((k, i) => {
    const s = readKid(k.id);
    const card = html(`<button class="kd-card kp-card" type="button" style="--kid:${k.color};--i:${i}">${lanternSvg(k.color, k.sign)}<b></b><span class="kd-card__stats"></span></button>`);
    card.querySelector('b').textContent = k.name || t.no_name;
    card.querySelector('.kd-card__stats').textContent = fill(t.stats, { s: num(s.stars || 0), n: num((s.completed || []).length) });
    card.addEventListener('click', () => {
      sfx.door(); sparkle(card, { count: 24, power: 6 });
      box.classList.add('is-chosen'); card.classList.add('is-chosen');
      if (k.id === kids.current.id) setTimeout(close, 380);
      else setTimeout(() => kids.use(k.id), 480);
    }, { once: true });
    $('.kp__grid').append(card);
  });
  $('.kp__add').addEventListener('click', close);
  document.addEventListener('keydown', esc);
  document.body.append(box);
  requestAnimationFrame(() => box.querySelector('.kp-card')?.focus({ preventScroll: true }));
}
