// «تعلّم الوضوء والصلاة» داخل صلاتي: المسار #/salati/wudu و #/salati/salah.
// الخطوات والأدلة والأسئلة من content/learn.json، والنصوص من ui.learn، والفيديوهات من assets/learn (بلا صوت).
// التقدم في store.state.learn[id] = {seen: [أرقام الخطوات], film: 1, best: أفضل نتيجة, cert: يوم الشهادة}.
import { store, content, fill, html, num, dayKey, wait } from '../core.js';
import { createSiraj } from '../siraj.js';
import { sparkle } from '../sky.js';
import { sfx } from '../audio.js';
import { shuffled } from '../games/order.js';

const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const QUIZ_LEN = 8, PASS = 6;

const mine = id => (store.state.learn || {})[id] || { seen: [], film: 0, best: 0, cert: '' };
function save(id, patch) {
  const all = { ...(store.state.learn || {}) };
  all[id] = { ...mine(id), ...patch };
  store.set({ learn: all });
}

/** بطاقة الدرسين في صفحة صلاتي. */
export async function learnCards(ui) {
  const t = ui.learn, data = await content('learn');
  const box = html('<section class="ln-cards"><h2></h2><div class="ln-cards__row"></div></section>');
  box.querySelector('h2').textContent = t.cards_title;
  data.lessons.forEach((l, i) => {
    const m = mine(l.id), done = m.seen.length;
    const a = html(`<a class="ln-card" href="#/salati/${l.id}" style="--i:${i}">
      <img alt="" loading="lazy" src="${l.dir}/s${i ? 4 : 6}.jpg"><span><b></b><small></small></span><i class="ln-card__badge" hidden>★</i></a>`);
    a.querySelector('b').textContent = l.title;
    a.querySelector('small').textContent = m.cert ? fill(t.card_cert, { cert: l.cert }) : fill(t.card_progress, { n: num(done), all: num(l.steps.length) });
    a.querySelector('.ln-card__badge').hidden = !m.cert;
    a.addEventListener('click', () => sfx.door());
    box.querySelector('.ln-cards__row').append(a);
  });
  return box;
}

export default async function learn(el, { ui }, id) {
  const t = ui.learn, data = await content('learn');
  const L = data.lessons.find(l => l.id === id);
  if (!L) { location.hash = '#/salati'; return; }
  const steps = L.steps, name = store.state.name;
  let cur = Math.min(Math.max(0, ...mine(id).seen.map(n => n + 1), 0), steps.length - 1);
  if (mine(id).seen.length >= steps.length) cur = 0;

  const page = html(`
    <section class="page ln">
      <header class="page__head">
        <a class="backlink" href="#/salati">${CHEVRON}<span></span></a>
        <h1></h1><p></p>
      </header>
      <article class="ln-why"><p class="ln-why__text"></p><p class="ln-why__hd"></p><small></small></article>
      <section class="ln-step" aria-live="polite">
        <div class="ln-step__media"><video muted loop playsinline autoplay preload="auto"></video><span class="ln-step__n"></span><button class="ln-snd" type="button" aria-pressed="false"></button></div>
        <div class="ln-step__body">
          <span class="chip ln-step__tag"></span>
          <h2></h2>
          <div class="ln-step__lines"></div>
          <small class="ln-step__src"></small>
        </div>
        <div class="ln-step__nav"><button class="btn btn--ghost ln-prev" type="button"></button><button class="btn ln-next" type="button"></button></div>
        <ol class="ln-dots"></ol>
      </section>
      <div class="ln-acts"><button class="btn btn--ghost ln-film-btn" type="button"></button><button class="btn ln-quiz-btn" type="button"></button></div>
      <div class="ln-film" hidden><video controls playsinline preload="none"></video></div>
      <section class="ln-quiz" hidden></section>
      <div class="ln__siraj"></div>
      <p class="ln__note"></p>
    </section>`);
  const $ = q => page.querySelector(q);
  $('.backlink span').textContent = ui.salati.title;
  $('.backlink').addEventListener('click', () => sfx.tap());
  $('h1').textContent = L.title; $('.page__head p').textContent = L.sub;
  $('.ln-why__text').textContent = L.why.text + (L.why.quran ? ` (${L.why.quran})` : '');
  $('.ln-why__hd').textContent = `${t.prophet_said} ${L.why.hadith}`;
  $('.ln-why small').textContent = L.why.src;
  $('.ln-prev').textContent = t.prev; $('.ln-film-btn').textContent = fill(t.film, { x: L.film_name }); $('.ln-quiz-btn').textContent = t.quiz;
  $('.ln__note').textContent = t.note;
  const siraj = createSiraj({ label: ui.common.siraj });
  $('.ln__siraj').append(siraj.el);
  siraj.say(name ? fill(t.hello, { name }) : t.hello_anon);

  const vid = $('.ln-step__media video'), snd = $('.ln-snd');
  // الصوت يبدأ مكتومًا (شرط التشغيل التلقائي في الجوال)، ولمسة الزر تفتحه: لمسة الطفل تسمح بالصوت في iOS وأندرويد.
  const SPK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
  const paintSnd = () => {
    const on = !vid.muted;
    snd.innerHTML = SPK + (on ? '<path d="M16 8.5q2 3.5 0 7M18.5 6q4 6 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' : '</svg>');
    snd.setAttribute('aria-pressed', String(on)); snd.setAttribute('aria-label', on ? t.sound_off : t.sound_on);
    snd.classList.toggle('is-on', on); snd.querySelector('svg').insertAdjacentHTML('afterend', `<span>${on ? t.sound_off : t.sound_on}</span>`);
  };
  snd.addEventListener('click', () => {
    vid.muted = !vid.muted; vid.loop = vid.muted;
    if (!vid.muted) { vid.currentTime = 0; }
    vid.play().catch(() => {}); paintSnd();
  });
  paintSnd();
  const dots = steps.map((s, i) => {
    const li = html('<li><button type="button"></button></li>');
    const b = li.firstElementChild;
    b.textContent = num(i + 1); b.setAttribute('aria-label', s.title);
    b.addEventListener('click', () => { sfx.step(); show(i); });
    $('.ln-dots').append(li);
    return b;
  });

  function show(i) {
    cur = i;
    const s = steps[i];
    vid.poster = `${L.dir}/s${i + 1}.jpg`;
    vid.src = `${L.dir}/s${i + 1}.mp4`;
    vid.play().catch(() => {});
    $('.ln-step__n').textContent = fill(t.step_of, { i: num(i + 1), n: num(steps.length) });
    $('.ln-step__tag').textContent = s.tag;
    $('.ln-step h2').textContent = s.title;
    $('.ln-step__lines').textContent = '';
    s.lines.forEach(line => { const p = document.createElement('p'); p.textContent = line; $('.ln-step__lines').append(p); });
    $('.ln-step__src').textContent = `${t.proof}: ${s.src}`;
    $('.ln-prev').disabled = i === 0;
    $('.ln-next').textContent = i === steps.length - 1 ? t.done : t.next;
    const seen = new Set(mine(id).seen); seen.add(i); save(id, { seen: [...seen].sort((a, b) => a - b) });
    dots.forEach((d, k) => { d.classList.toggle('is-now', k === i); d.classList.toggle('is-seen', seen.has(k)); });
    const body = $('.ln-step__body'); body.classList.remove('is-in'); void body.offsetWidth; body.classList.add('is-in');
  }

  $('.ln-prev').addEventListener('click', () => { if (cur > 0) { sfx.flip(); show(cur - 1); } });
  $('.ln-next').addEventListener('click', () => {
    if (cur < steps.length - 1) { sfx.flip(); show(cur + 1); return; }
    sfx.success(); siraj.react('joy'); sparkle($('.ln-step__media'), { count: 22, power: 5 });
    siraj.say(t.all_steps);
    $('.ln-quiz-btn').classList.add('is-call');
    $('.ln-acts').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  $('.ln-film-btn').addEventListener('click', () => {
    sfx.tap();
    const box = $('.ln-film'), v = box.querySelector('video');
    if (box.hidden) {
      box.hidden = false; v.poster = `${L.dir}/film.jpg`; v.src = `${L.dir}/film.mp4`;
      vid.pause(); v.muted = false; v.volume = 1; v.play().catch(() => {}); save(id, { film: 1 });
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else { v.pause(); box.hidden = true; vid.play().catch(() => {}); }
  });

  // ——— الاختبار ———
  $('.ln-quiz-btn').addEventListener('click', () => { sfx.door(); startQuiz(); });

  function startQuiz() {
    const box = $('.ln-quiz');
    box.hidden = false; box.textContent = '';
    $('.ln-quiz-btn').classList.remove('is-call');
    vid.pause();
    // سؤال من كل نوع أولًا ثم البقية عشوائيًّا
    const byType = {};
    shuffled(L.quiz).forEach(q => (byType[q.type] ||= []).push(q));
    const first = Object.values(byType).map(list => list.shift());
    const pool = shuffled([...first, ...shuffled(Object.values(byType).flat())].slice(0, QUIZ_LEN));
    let k = 0, right = 0;
    const head = html('<div class="ln-quiz__head"><b></b><div class="wt__dots" aria-hidden="true"></div></div>');
    head.querySelector('b').textContent = t.quiz;
    head.querySelector('.wt__dots').innerHTML = '<i></i>'.repeat(pool.length);
    const stage = html('<div class="ln-q"></div>');
    box.append(head, stage);
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    ask();

    function ask() {
      const q = pool[k];
      head.querySelectorAll('.wt__dots i').forEach((d, j) => { d.classList.toggle('is-done', j < k); d.classList.toggle('is-now', j === k); });
      stage.textContent = '';
      const prompt = html('<p class="ln-q__prompt"></p>');
      let opts, answer;
      if (q.type === 'tf') { prompt.textContent = q.q; opts = [t.true, t.false]; answer = q.a ? 0 : 1; }
      else if (q.type === 'kind') { prompt.textContent = fill(t.kind_q, { x: q.q }); opts = q.opts; answer = q.a; }
      else if (q.type === 'next') { prompt.textContent = fill(t.next_q, { x: steps[q.step].title }); opts = q.opts; answer = q.a; }
      else if (q.type === 'say') { prompt.textContent = q.q; opts = q.opts; answer = q.a; }
      else { prompt.textContent = q.q; opts = q.steps; answer = q.a; }
      stage.append(prompt);
      if (q.type === 'next' || q.type === 'say') {
        const img = html(`<img class="ln-q__pic" alt="" src="${L.dir}/s${q.step + 1}.jpg">`);
        stage.append(img);
      }
      const row = html(`<div class="ln-q__opts${q.type === 'pic' ? ' is-pics' : ''}"></div>`);
      opts.forEach((o, j) => {
        const b = html('<button class="ln-q__opt" type="button"></button>');
        if (q.type === 'pic') { b.innerHTML = `<img alt="" src="${L.dir}/s${o + 1}.jpg">`; b.setAttribute('aria-label', fill(t.pic_n, { n: num(j + 1) })); }
        else b.textContent = o;
        b.addEventListener('click', () => pick(j, b));
        row.append(b);
      });
      stage.append(row);
      const why = html('<p class="ln-q__why" aria-live="polite"></p>');
      stage.append(why);
      let tried = false, locked = false;

      async function pick(j, b) {
        if (locked) return;
        if (j !== answer) {
          tried = true; sfx.oops(); siraj.react('shy');
          b.classList.remove('is-wrong'); void b.offsetWidth; b.classList.add('is-wrong');
          why.textContent = q.why || t.try_again;
          return;
        }
        locked = true;
        if (!tried) right++;
        b.classList.add('is-right'); sfx.star(); siraj.react('joy');
        const r = b.getBoundingClientRect(); sparkle({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { count: 12, power: 4 });
        why.textContent = q.why || t.right;
        await wait(1300); if (!page.isConnected) return;
        k++;
        if (k < pool.length) ask(); else finish();
      }
    }

    function finish() {
      head.querySelectorAll('.wt__dots i').forEach(d => d.classList.add('is-done'));
      stage.textContent = '';
      const m = mine(id), pass = right >= PASS;
      if (right > m.best) save(id, { best: right });
      const res = html('<div class="ln-res"><p class="ln-res__score"></p><p class="ln-res__msg"></p><div class="ln-res__acts"><button class="btn btn--ghost" type="button"></button></div></div>');
      res.querySelector('.ln-res__score').textContent = fill(t.score, { n: num(right), all: num(pool.length) });
      res.querySelector('.ln-res__msg').textContent = pass ? t.pass : fill(t.fail, { need: num(PASS) });
      res.querySelector('button').textContent = t.again;
      res.querySelector('button').addEventListener('click', () => { sfx.tap(); startQuiz(); });
      stage.append(res);
      if (!pass) { siraj.say(t.fail_say); return; }
      sfx.success(); siraj.react('joy'); sparkle(res, { count: 34, power: 6 });
      if (!m.cert) { save(id, { cert: dayKey() }); store.set({ stars: store.state.stars + 1 }); siraj.say(t.star); }
      else siraj.say(t.pass);
      stage.append(certificate());
    }
  }

  function certificate() {
    const c = html(`<figure class="ln-cert"><div class="ln-cert__frame">
      <span class="ln-cert__star" aria-hidden="true">★</span><b></b><p class="ln-cert__to"></p><strong></strong><p class="ln-cert__line"></p><small></small>
    </div><figcaption></figcaption></figure>`);
    c.querySelector('b').textContent = fill(t.cert_title, { cert: L.cert });
    c.querySelector('.ln-cert__to').textContent = t.cert_to;
    c.querySelector('strong').textContent = store.state.name || t.cert_noname;
    c.querySelector('.ln-cert__line').textContent = L.cert_line;
    c.querySelector('small').textContent = ui.brand.name;
    c.querySelector('figcaption').textContent = t.cert_tip;
    return c;
  }

  show(cur);
  el.append(page);
  return () => { page.querySelectorAll('video').forEach(v => v.pause()); };
}
