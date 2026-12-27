// لعبة «من الشاهد؟»، ثلاثة أوضاع (mode في witness_levels):
// pick: الشاهد يسأل عن حكايته. dark: الشاهد مخبوء في الظلام، ويكشفه الطفل بنور الفانوس تحت إصبعه ثم يسمّيه.
// image: تُذكر الحكاية ويختار الطفل شاهدها من الصور.
// اللعبة صامتة (لا أصوات عند الشهود، طلب أ. طلال)، والاهتزاز والحركة بدل الصوت.
import { content, fill, html, wait } from '../core.js';
import { thumbnail } from '../film/engine.js';
import { ART } from '../film/witness-art.js';
import { sparkle } from '../sky.js';
import { shuffled } from './order.js';
import { choose as pickFor, mark } from './memory.js';

// شهود متشابهو الرسم: لا يجتمعون في سؤال واحد
const LOOKS = [['cave', 'kahf', 'peak', 'uhud', 'valley', 'earth', 'trench', 'shore'], ['well', 'zamzam'], ['pleiades', 'meteor'], ['lamp', 'candle'],
  ['wall', 'oldwall', 'dam', 'palace', 'mosque', 'suffa', 'hijr', 'radm', 'aqsa'], ['sun', 'dawn'], ['sea', 'river'], ['door', 'mihrab', 'musalla'],
  ['suhuf', 'mushaf'], ['blanket', 'cloth', 'burda', 'khimar'], ['sheep', 'ram'], ['wind', 'cloud'], ['cup', 'bowl', 'jar', 'ewer', 'qirba'], ['rock', 'pebble', 'millstone'], ['trunk', 'reed', 'palm']];
const look = a => { const i = LOOKS.findIndex(l => l.includes(a)); return i < 0 ? a : i; };

// كلمة مشتركة بين اسم الشاهد والجواب تفضح الجواب («عصا موسى» ← «قصة موسى»)
const COMMON = new Set(['قصة', 'عليه', 'عليها', 'السلام', 'رضي', 'الله', 'عنه', 'عنها', 'عنهما', 'بن', 'بنت', 'ابن', 'من', 'في', 'ﷺ']);
const words = s => s.replace(/[\u064b-\u0652\u0670]/g, '').replace(/[أإآ]/g, 'ا').split(/\s+/).filter(w => !COMMON.has(w)).map(w => w.replace(/^(وال|بال|ال|لل)/, ''));
const gives = it => { const a = new Set(words(it.answer)); return words(it.witness).some(w => a.has(w)); };

const figure = art => { const a = ART[art]; return a ? `<svg class="wt__fig" viewBox="0 0 200 200" style="--wt-skin:${a.skin};--wt-ink:${a.ink}" aria-hidden="true">${a.svg}</svg>` : ''; };

export default function witness(board, api) {
  const { level, data, t, scenes } = api, mode = level.mode || 'pick';
  let alive = true, rounds = [], r = 0, mistakes = 0, miss = false, busy = false, arts = {};

  const root = html(`
    <div class="wt wt--${mode}">
      <div class="wt__dots" aria-hidden="true"></div>
      ${mode === 'image' ? '<p class="wt__q"></p>' : '<figure class="wt__who"><div class="wt__art"></div><figcaption></figcaption></figure>'}
      <div class="wt__opts"></div>
    </div>`);
  const $ = q => root.querySelector(q), who = $('.wt__who'), opts = $('.wt__opts');
  let dots = [];
  board.append(root);

  content('catalog').then(({ stories }) => {
    if (!alive) return;
    stories.forEach(s => { arts[s.id] = s.art; });
    let pool = data.who_is_witness.filter(it => ART[arts[it.story]]);
    if (mode === 'pick') pool = pool.filter(it => !gives(it));
    if (mode === 'dark') { // رسم واحد لكل شاهد، واسم قصير يُقرأ بسرعة
      const seen = new Set();
      pool = shuffled(pool).filter(it => it.witness.length <= 18 && !seen.has(arts[it.story]) && seen.add(arts[it.story]));
    }
    rounds = pickFor('witness', pool, level.count || 5, it => it.story);
    $('.wt__dots').innerHTML = '<i></i>'.repeat(rounds.length);
    dots = [...root.querySelectorAll('.wt__dots i')];
    show();
  });

  /** شهود آخرون للاختيار بينهم، برسوم لا تشبه الصحيح ولا بعضها. */
  function others(item, n) {
    const used = new Set([look(arts[item.story])]), out = [];
    for (const it of shuffled(data.who_is_witness)) {
      const a = arts[it.story];
      if (!ART[a] || used.has(look(a)) || it.answer === item.answer || (mode === 'dark' && it.witness.length > 18)) continue;
      used.add(look(a)); out.push(it);
      if (out.length === n) break;
    }
    return out;
  }

  function show() {
    const item = rounds[r], n = level.options || 3;
    dots.forEach((d, k) => { d.classList.toggle('is-done', k < r); d.classList.toggle('is-now', k === r); });
    busy = false; miss = false; opts.textContent = '';
    if (mode === 'image') {
      const q = $('.wt__q');
      q.textContent = item.answer; q.classList.remove('is-in'); void q.offsetWidth; q.classList.add('is-in');
      shuffled([item, ...others(item, n - 1)]).forEach((it, k) => option(k, it === item, it.witness, figure(arts[it.story])));
      api.say(t.ask_image);
      return;
    }
    const dir = scenes[item.story], spec = dir?.scenes?.[dir.thumb || 0];
    $('.wt__art').innerHTML = (spec ? thumbnail(spec) : '<div class="wt__noart"></div>') + figure(arts[item.story]);
    $('figcaption').textContent = mode === 'dark' ? '' : item.witness;
    who.classList.remove('is-in', 'is-lit'); void who.offsetWidth; who.classList.add('is-in');
    if (mode === 'dark') {
      who.style.setProperty('--r', `${level.radius || 70}px`);
      who.style.setProperty('--lx', '50%'); who.style.setProperty('--ly', '112%');
      shuffled([item, ...others(item, n - 1)]).forEach((it, k) => option(k, it === item, it.witness));
      api.say(t.ask_dark);
    } else {
      shuffled([item.answer, ...item.wrong.slice(0, Math.max(n - 1, 1))]).forEach((text, k) => option(k, text === item.answer, text));
      api.say(t.ask, { witness: item.witness });
    }
  }

  function option(k, ok, label, pic = '') {
    const b = html(`<button class="wt__opt${pic ? ' wt__opt--pic' : ''}" type="button" style="--i:${k}">${pic}<span></span></button>`);
    b.querySelector('span').textContent = label;
    b.addEventListener('click', () => answer(b, ok));
    if (ok) b.dataset.ok = '1';
    opts.append(b);
  }

  async function answer(btn, ok) {
    if (busy || btn.disabled) return;
    const item = rounds[r];
    if (!ok) {
      mistakes++; miss = true; btn.disabled = true; btn.classList.add('is-wrong');
      const left = [...opts.children].filter(b => !b.disabled);
      if (left.length > 1) api.oops(mode === 'dark' ? t.look_more : ''); else api.teach(t.last_one);
      if (left.length === 1) left[0].classList.add('is-hint');
      return;
    }
    busy = true;
    mark('witness', item.story, !miss);
    btn.classList.add('is-right'); who?.classList.add('is-glow', 'is-lit');
    if (mode === 'dark') { $('figcaption').textContent = item.witness; api.say(t.lit, { witness: item.witness, story: item.answer }); }
    if (mode === 'image') { opts.classList.add('is-told'); api.say(t.lit, { witness: item.witness, story: item.answer }); }
    api.cheer(); sparkle(btn, { count: 14, power: 4 });
    await wait(mode === 'pick' ? 1000 : 2300);
    if (!alive || !api.alive()) return;
    who?.classList.remove('is-glow'); opts.classList.remove('is-told');
    if (++r < rounds.length) show();
    else { dots.forEach(d => { d.classList.add('is-done'); d.classList.remove('is-now'); }); api.win(mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1); }
  }

  if (mode === 'dark') { // النور يتبع الإصبع، والأسهم للوحة المفاتيح
    const at = { x: 0.5, y: 1.1 };
    const paint = () => { who.style.setProperty('--lx', `${at.x * 100}%`); who.style.setProperty('--ly', `${at.y * 100}%`); };
    const move = e => { const b = who.getBoundingClientRect(); at.x = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)); at.y = Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)); paint(); };
    who.tabIndex = 0; who.setAttribute('role', 'application'); who.setAttribute('aria-label', t.dark_label);
    who.addEventListener('pointerdown', e => { who.setPointerCapture(e.pointerId); move(e); });
    who.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure) move(e); });
    who.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
      e.preventDefault(); at.x = Math.min(1, Math.max(0, at.x + d[0] * 0.08)); at.y = Math.min(1, Math.max(0, at.y + d[1] * 0.12)); paint();
    });
  }
  return () => { alive = false; };
}
