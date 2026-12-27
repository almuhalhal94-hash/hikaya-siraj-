// وضع «سمّعني» في صفحة السورة: يختار القارئ أن يسمّع غيبًا (المصحف مخفي وتنكشف كل كلمة لحظة قراءتها) أو وهو ينظر.
// الكلمة الصحيحة خضراء، والخطأ أحمر، والمتروكة برتقالية، وتحت الكلمة خط متموّج إن كان في تجويدها ملاحظة:
// لمسها يُظهر اسم الحكم وما يُصلحه، ويُسمع الكلمة بصوت الشيخ العفاسي. كل شيء داخل الجهاز.
import { store, content, fill, html, num } from '../core.js';
import { sparkle } from '../sky.js';
import { sfx } from '../audio.js';
import { sayWords, hush } from '../afasy.js';

const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>';
const STOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2.500" fill="currentColor"/></svg>';
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.200" fill="currentColor"/></svg>';
const VEIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10c2.500 3.500 5.500 5 9 5s6.500-1.500 9-5M5.500 13.500l-1.800 2.300M12 15v3M18.500 13.500l1.800 2.300" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>';
const SPAN = 'ijkqszyzm'; // أحكام يظهر أثرها مع الكلمة التالية، فتُسمعان معًا
const HARAKA = { 'َ': 'fatha', 'ُ': 'damma', 'ِ': 'kasra' };

/** ctx: {root, t, n, meta, text, ayahEl, focusAyah, sheet, start, stopAudio, mark, mine, flash, plainName} */
export function tasmee(ctx) {
  const { root, t, n, meta, text, ayahEl, focusAyah, leafs, pageOf, page } = ctx;
  let engine = null, listener = null, words = null, before = [], rules = null, from = 0, p = 0, top = 0, fixedAll = 0, on = false, listening = false, alive = true, fixMode = false, summed = false, blind = false, strict = true, toast = 0, picked = false;
  const stats = { ok: 0, err: 0, miss: 0, tj: 0 };
  const wst = new Map();   // رقم الكلمة ← {s, fix: اللحن الجلي}: آخر حكم على كل كلمة (والتصحيح يرفعه إلى صحيحة)
  const notes = new Map(); // رقم الكلمة المقروءة ← ملاحظات تجويدها [{c, k, w, got, want, letter}]
  const panel = html(`
    <div class="qr-rec" hidden>
      <button type="button" class="qr-rec__x"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg></button>
      <button type="button" class="qr-rec__orb">${MIC}<i></i></button>
      <div class="qr-rec__info"><b class="qr-rec__say" aria-live="polite"></b><span class="qr-rec__count"><em class="is-ok"></em><em class="is-err"></em><em class="is-miss"></em><em class="is-tj"></em></span></div>
      <div class="qr-rec__side"><button type="button" class="qr__opt qr-rec__hint" hidden></button><button type="button" class="qr__opt qr-rec__done"></button></div>
    </div>`);
  root.append(panel);
  const say = panel.querySelector('.qr-rec__say'), orb = panel.querySelector('.qr-rec__orb'), hint = panel.querySelector('.qr-rec__hint');
  panel.querySelector('.qr-rec__x').setAttribute('aria-label', t.close);
  panel.querySelector('.qr-rec__done').textContent = t.rec_done; hint.textContent = t.rec_hint;

  const allNotes = () => [...notes.values()].flat();
  const paintCount = () => {
    stats.ok = stats.err = stats.miss = 0; wst.forEach(v => stats[v.s]++); stats.tj = allNotes().length;
    const [a, b, c, d] = panel.querySelectorAll('.qr-rec__count em');
    a.textContent = `✓ ${num(stats.ok)}`; b.textContent = `✗ ${num(stats.err)}`; c.textContent = fill(t.rec_missed, { n: num(stats.miss) }); d.textContent = fill(t.rec_tj, { n: num(stats.tj) });
    b.hidden = !stats.err; c.hidden = !stats.miss; d.hidden = !stats.tj;
  };
  // كلمة المصحف داخل الرسالة تُكتب بخطه
  const setSay = (s, hold = 0) => { if (!hold && Date.now() < toast) return; toast = hold ? Date.now() + hold : 0; say.replaceChildren(...s.split(/(﴿[^﴾]*﴾)/).filter(Boolean).map(x => { if (x[0] !== '﴿') return x; const q = document.createElement('bdi'); q.className = 'qr-rec__q'; q.textContent = x.slice(1, -1); return q; })); say.classList.toggle('is-note', !!hold); };

  async function loadWords() {
    const [h, first, tj] = await Promise.all([content(`mushaf/h${meta.b}`), n === 1 || n === 9 ? null : content('mushaf/h0'), content('tajweed')]);
    words = []; h[String(n)].forEach((ws, k) => ws.forEach((d, u) => { if (d) words.push({ d, k, u }); }));
    before = first ? first['1'][0].filter(Boolean) : []; rules = tj.rules;
  }

  // ——— الدخول: اختيار الطريقة (ومعه تحميل النموذج أول مرة بإذن)، ثم المايك ———
  /** picked: اختار القارئ الآية بنفسه، وإلا فهو حرّ يبدأ من أي آية في الصفحة المفتوحة */
  async function open(startAyah, chosen = false) {
    if (on) return;
    const asr = await import('../asr/tasmee.js');
    if (!asr.supported()) { ctx.flash(t.rec_unsupported); return; }
    engine = asr;
    const cached = await asr.isCached();
    if (cached) asr.prepare().catch(() => {}); // يُجهَّز والقارئ يختار
    if (!(await choose(asr, cached)) || !alive) return;
    try { await Promise.all([asr.prepare(), words || loadWords()]); } catch { ctx.flash(t.rec_fail); return; }
    ctx.stopAudio(); hush();
    on = true; root.classList.add('is-rec'); root.classList.toggle('is-blind', blind); panel.hidden = false; hint.hidden = !blind;
    picked = chosen; from = Math.max(0, words.findIndex(w => w.k === startAyah)); p = top = from;
    engine.begin(words, from, from === 0 ? before : [], leafs.map(k => words.findIndex(w => w.k >= k)), receive);
    focusAyah(startAyah); paintCount(); nowAyah();
    await listen();
  }

  function choose(asr, cached) {
    return new Promise(res => {
      const pref = { mode: 'see', tajweed: true, ...store.state.recite };
      const body = html(`<div class="qr-how"><h2></h2><div class="qr-how__modes" role="radiogroup">
          <button type="button" role="radio" data-m="blind">${VEIL}<b></b><small></small></button><button type="button" role="radio" data-m="see">${EYE}<b></b><small></small></button></div>
        <label class="qr-how__tj"><input type="checkbox"><span><b></b><small></small></span></label>
        <ul class="qr-dl__list"></ul><div class="qr-dl__bar" hidden><i></i></div><p class="qr-dl__state" aria-live="polite"></p><button type="button" class="btn qr-dl__go"></button></div>`);
      const $ = q => body.querySelector(q);
      $('h2').textContent = t.rec_how;
      body.querySelectorAll('[data-m]').forEach(b => {
        b.querySelector('b').textContent = t[`rec_${b.dataset.m}`]; b.querySelector('small').textContent = t[`rec_${b.dataset.m}_p`];
        b.addEventListener('click', () => { sfx.tap(); pref.mode = b.dataset.m; paint(); });
      });
      const paint = () => body.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.m === pref.mode)));
      paint();
      $('.qr-how__tj b').textContent = t.rec_tj_on; $('.qr-how__tj small').textContent = t.rec_tj_p; $('.qr-how__tj input').checked = pref.tajweed;
      [cached ? null : fill(t.rec_size, { mb: num(asr.MODEL_MB) }), t.rec_private, t.rec_honest].filter(Boolean).forEach(x => { const li = document.createElement('li'); li.textContent = x; $('.qr-dl__list').append(li); });
      const go = $('.qr-dl__go'), bar = $('.qr-dl__bar'), st = $('.qr-dl__state');
      go.textContent = cached ? t.rec_start : t.rec_get;
      let settled = false;
      const close = ctx.sheet(body, () => { if (!settled) { settled = true; res(false); } });
      go.addEventListener('click', async () => {
        sfx.tap(); go.disabled = true; pref.tajweed = $('.qr-how__tj input').checked;
        store.set({ recite: pref }); blind = pref.mode === 'blind'; strict = pref.tajweed;
        if (!cached) bar.hidden = false; else st.textContent = t.rec_init;
        try {
          await Promise.all([asr.prepare((f, stage) => { bar.firstElementChild.style.width = `${Math.round(f * 100)}%`; st.textContent = stage === 'init' ? t.rec_init : fill(t.rec_progress, { p: num(Math.round(f * 100)) }); }), words || loadWords()]);
          if (settled) return; settled = true; close(); res(true);
        } catch { st.textContent = t.rec_fail; go.disabled = false; go.textContent = t.rec_retry; }
      });
    });
  }

  async function listen() {
    if (listening || !on) return;
    ctx.stopAudio(); hush();
    listener = new engine.Listener({ onLevel: v => orb.style.setProperty('--lv', v.toFixed(2)), onSpeech: s => orb.classList.toggle('is-talk', s), onTrouble: k => { if (on) setSay(k === 'back' ? t.rec_mic_back : k === 'gone' ? t.rec_mic_gone : t.rec_mic_dead, k === 'back' ? 2500 : 60000); } });
    try { await listener.start(); }
    catch { listener?.stop(); listener = null; setSay(t.rec_mic, 1); orb.classList.remove('is-on'); return; }
    if (!alive || !on) { listener.stop(); return; }
    listening = true; orb.classList.add('is-on'); orb.innerHTML = `${STOP}<i></i>`; orb.setAttribute('aria-label', t.rec_pause);
    nowAyah();
  }
  function pauseListen() {
    if (!listening) return;
    listening = false; listener?.stop(); listener = null;
    orb.classList.remove('is-on', 'is-talk'); orb.innerHTML = `${MIC}<i></i>`; orb.setAttribute('aria-label', t.rec_resume);
    if (on) setSay(t.rec_paused);
  }
  orb.addEventListener('click', () => { sfx.tap(); listening ? pauseListen() : listen(); });

  /** ينقل موضع التسميع إلى آية لمسها القارئ أو أول صفحة قلبها بنفسه */
  function moveTo(k, chosen) {
    if (!on) return;
    const i = words.findIndex(w => w.k === k); if (i < 0) return;
    picked = chosen; p = i; fixMode = false; engine.seek(i); toast = 0; nowAyah();
  }

  let target = null;
  function nowAyah() {
    if (fixMode) { setSay(t.rec_fix_now); return; }
    const w = words[Math.min(p, words.length - 1)], el = ayahEl(w.k);
    if (target !== el) { target?.classList.remove('is-target'); target = el; el.classList.add('is-target'); if (pageOf(w.k) >= page()) focusAyah(w.k); } // لا تُقلب الصفحة إلى الوراء وحدها أبدًا
    setSay(!listening ? t.rec_paused : picked || wst.size ? fill(t.rec_read, { a: num(w.k + 1) }) : t.rec_free);
  }

  const elOf = i => ayahEl(words[i].k).querySelectorAll('.qr-w')[words[i].u];

  // ——— ما يصل من العامل، مرتين أو ثلاثًا في الثانية ———
  function receive(m) {
    if (!on) return;
    if (m.type === 'error') { setSay(t.rec_fail, 3000); return; }
    if (m.type === 'seeking') { if (m.times > 1) setSay(t.rec_seek, 4000); return; } // المايك يعمل، والمتابعة تبحث عن الموضع
    if (m.lost) { setSay(fill(t.rec_lost, { a: num(words[Math.min(p, words.length - 1)].k + 1) }), 3000); return; }
    if (m.quick?.length) { mark(m.quick); paintCount(); } // خطأ بيّن: يظهر والقارئ ما زال في الكلمة التالية
    m.live.forEach(i => elOf(i).classList.add('is-said')); // تنكشف فورًا، والحكم بعد لحظة
    if (!m.words.length && !m.miss.length && !m.final) { if (m.live.length) follow(m.live[m.live.length - 1]); return; }
    const left = new Set(m.miss);
    // وهو ينظر في المصحف يقرأ ما شاء: آية لم يقرأ منها شيئًا ليست خطأ، أما غيبًا فهي آية نسيها
    if (!blind) [...new Set(m.miss.map(i => words[i].k))].forEach(k => { const all = words.flatMap((w, i) => w.k === k ? [i] : []); if (all.every(i => left.has(i))) all.forEach(i => left.delete(i)); });
    left.forEach(i => { if (!wst.has(i)) { wst.set(i, { s: 'miss' }); paint(i); } });
    mark(m.words);
    p = m.at; top = Math.max(top, p);
    paintCount();
    if (top >= words.length) { if (!stats.err && !stats.miss && !stats.tj) { finish(); return; } if (!fixMode) { fixMode = true; target?.classList.remove('is-target'); } }
    nowAyah();
  }
  /** يعلّم الكلمات بحسب الحكم عليها، ويقول للقارئ آخر خطأ منها */
  function mark(list) {
    let fixed = 0; const fresh = [], wrong = [];
    list.forEach(x => {
      const prev = wst.get(x.w), had = notes.get(x.w);
      if (x.ok) {
        wst.set(x.w, { s: 'ok' }); if (prev && prev.s !== 'ok') { fixed++; }
        if (strict) { if (x.notes.length) { notes.set(x.w, x.notes); if (!had) fresh.push(...x.notes); } else if (had) { notes.delete(x.w); fixed++; } }
        paint(x.w, !!prev && (prev.s !== 'ok' || (had && !x.notes.length)));
        new Set([...(had || []), ...x.notes].map(y => y.w)).forEach(i => i !== x.w && paint(i));
      } else if (x.near || prev?.s !== 'ok') { // آخر قراءة هي المعتبرة إن كان الخطأ بيّنًا؛ وما لم يتضح لا يُلغي قراءة صحيحة
        wst.set(x.w, { s: 'err', fix: x.fix }); notes.delete(x.w); paint(x.w);
        if (x.near && x.fix && !x.sent) wrong.push(x);
      }
    });
    fixedAll += fixed;
    if (fixed) setSay(fill(t.rec_fixed, { n: num(fixed) }), 2500);
    if (fresh.length) { const y = fresh[fresh.length - 1], w = words[y.w]; setSay(`${rules[y.c].name}: ${fix(y)[1]} ﴿${text[w.k][w.u]}﴾`, 3800); }
    if (wrong.length) { const x = wrong[wrong.length - 1], w = words[x.w]; setSay(`${mistake(x.fix)[1]} ﴿${text[w.k][w.u]}﴾`, 5000); }
  }
  const follow = i => { const { k } = words[i]; if (k !== words[Math.min(p, words.length - 1)].k && pageOf(k) >= page()) focusAyah(k); };

  function paint(i, fixed) {
    const el = elOf(i), s = wst.get(i)?.s; if (!el || !s) return;
    el.classList.remove('is-ok', 'is-err', 'is-miss'); el.classList.add(`is-${s}`, 'is-said');
    el.classList.toggle('is-fixed', !!fixed && s === 'ok');
    el.classList.toggle('is-tj', s === 'ok' && allNotes().some(x => x.w === i));
    if (fixed) sparkle(el, { count: 10, power: 4 });
  }
  const fix = x => rules[x.c].fix?.[x.k] || Object.values(rules[x.c].fix || { a: ['', ''] })[0];

  /** اللحن الجلي بلفظ واضح: [اسمه، ما سُمع والصواب] */
  const ON = { 'ں': 'ن', '۾': 'م', 'ا': '', 'ۥ': '', 'ۦ': '' };
  const mistake = f => {
    if (!f) return [t.rec_err_t, t.rec_word];
    const h = c => t.harakat[HARAKA[c]], on = ON[f.on] ?? f.on ?? '', c = x => ON[x] ?? x;
    const text = fill(t.rec_clear[f.t], { got: f.t === 'letter' ? c(f.got) : on + (f.got || ''), want: f.t === 'letter' ? c(f.want) : on + (f.want || ''), on, hg: h(f.got) || '', hw: h(f.want) || '' });
    return [t.rec_clear_t[f.t === 'vowel' && f.end ? 'end' : f.t], text];
  };

  // غيبًا: تلميح يكشف الكلمة التالية لحظة
  hint.addEventListener('click', () => { sfx.tap(); if (p >= words.length) return; const el = elOf(p); el.classList.add('is-peek'); setTimeout(() => el.classList.remove('is-peek'), 1600); });

  // لمس كلمة عليها علامة: ما الخطأ، واسم الحكم، والصحيح بصوت العفاسي
  root.addEventListener('click', e => {
    if (!on) return;
    const el = e.target.closest('.qr-w.is-err, .qr-w.is-miss, .qr-w.is-tj');
    if (!el) { const ay = e.target.closest('.qr-ayah'); if (ay) { e.stopPropagation(); sfx.tap(); moveTo(Number(ay.dataset.k), true); } return; } // لمس آية: التسميع من عندها
    e.stopPropagation();
    const k = Number(el.closest('.qr-ayah').dataset.k), u = [...ayahEl(k).querySelectorAll('.qr-w')].indexOf(el);
    openFix(words.findIndex(w => w.k === k && w.u === u));
  }, true);

  function openFix(i) {
    const { k, u } = words[i], st = wst.get(i), mine = st.s === 'ok' ? allNotes().filter(x => x.w === i) : [];
    pauseListen();
    const body = html(`<div class="qr-fix"><p class="qr-fix__w" dir="rtl"></p><div class="qr-fix__list"></div><button type="button" class="btn qr-fix__play"></button><button type="button" class="qr__opt qr-fix__all"></button><p class="qr-fix__msg" aria-live="polite"></p><p class="qr-fix__lbl qr-fix__ay"></p><p class="qr-fix__ayah" dir="rtl"></p></div>`);
    const $ = q => body.querySelector(q);
    $('.qr-fix__w').textContent = text[k][u];
    const card = (name, color, did, right, code) => {
      const c = html('<section class="qr-fix__card"><h3></h3><p class="is-did"></p><p class="is-right"></p></section>');
      c.style.setProperty('--tj', color); c.querySelector('h3').textContent = name;
      c.querySelector('.is-did').textContent = did; c.querySelector('.is-right').textContent = right;
      if (code) { const a = html(`<a href="#/quran/tajweed/${code}"></a>`); a.textContent = t.rec_learn; c.append(a); }
      $('.qr-fix__list').append(c);
    };
    if (st.s === 'miss') card(t.rec_skipped_t, '#e8a33a', t.rec_skipped, t.rec_skipped_fix);
    else if (st.s === 'err') {
      const [name, did] = mistake(st.fix);
      card(name, '#e0483a', did, t.rec_err_fix);
    }
    mine.forEach(x => { const [did, right] = fix(x); card(rules[x.c].name, rules[x.c].color, x.letter ? `${did} ${fill(t.rec_at_letter, { x: x.letter })}` : did, right, x.c); });
    $('.qr-fix__play').textContent = t.rec_listen_word; $('.qr-fix__all').textContent = t.rec_listen;
    $('.qr-fix__ay').textContent = fill(t.rec_in_ayah, { a: num(k + 1) }); $('.qr-fix__ayah').textContent = text[k].join(' ');
    const last = text[k].length - 1, to = mine.some(x => SPAN.includes(x.c)) ? Math.min(last, u + 1) : u;
    const play = (a, b) => { $('.qr-fix__msg').textContent = ''; sayWords(n, k + 1, a, b, text[k].length).catch(() => { $('.qr-fix__msg').textContent = navigator.onLine === false ? t.offline : t.no_audio; }); };
    $('.qr-fix__play').addEventListener('click', () => play(u, to));
    $('.qr-fix__all').addEventListener('click', () => play());
    ctx.sheet(body, () => { hush(); setSay(t.rec_after_listen, 4000); });
  }

  function finish() {
    if (summed) return; summed = true;
    pauseListen();
    const total = stats.ok + stats.err + stats.miss, clean = !stats.err && !stats.miss, perfect = from === 0 && top >= words.length && clean && !fixedAll;
    let star = false;
    if (perfect) { star = !(ctx.mine()[n] || {}).recited; ctx.mark(n, { recited: true }); if (star) store.set({ stars: store.state.stars + 1 }); }
    const body = html(`<div class="qr-sum"><h2></h2><p class="qr-sum__big"></p><p class="qr-sum__p"></p><div class="qr-sum__tj" hidden><h3></h3><ul></ul></div><div class="qr-sum__btns"><button type="button" class="btn qr-sum__again"></button><button type="button" class="qr__opt qr-sum__close"></button></div></div>`);
    body.querySelector('h2').textContent = !total ? t.rec_none : clean ? (fixedAll ? t.rec_fixed_all : t.rec_great) : t.rec_good;
    body.querySelector('.qr-sum__big').textContent = total ? fill(t.rec_score, { ok: num(stats.ok), all: num(total) }) : '';
    body.querySelector('.qr-sum__p').textContent = !total ? t.rec_none_p : clean && fixedAll ? t.rec_fixed_hint : star ? fill(t.rec_star, { name: ctx.plainName }) : !clean ? t.rec_fix_hint : t.rec_keep;
    const by = new Map(); allNotes().forEach(x => by.set(x.c, (by.get(x.c) || []).concat(x)));
    let close;
    if (by.size) {
      const box = body.querySelector('.qr-sum__tj'); box.hidden = false; box.querySelector('h3').textContent = t.rec_sum_tj;
      [...by].sort((a, b) => b[1].length - a[1].length).forEach(([c, list]) => {
        const li = html('<li><i></i><b></b><span></span></li>'); li.querySelector('i').style.background = rules[c].color; li.querySelector('b').textContent = rules[c].name;
        list.slice(0, 6).forEach(x => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text[words[x.w].k][words[x.w].u]; b.addEventListener('click', () => { close(); focusAyah(words[x.w].k); openFix(x.w); }); li.querySelector('span').append(b); });
        box.querySelector('ul').append(li);
      });
    } else if (strict && total) { const s = document.createElement('p'); s.className = 'qr-sum__p'; s.textContent = t.rec_sum_ok; body.querySelector('.qr-sum__btns').before(s); }
    body.querySelector('.qr-sum__again').textContent = t.rec_again;
    body.querySelector('.qr-sum__close').textContent = t.rec_review;
    close = ctx.sheet(body);
    if (clean && total) sparkle(body.querySelector('.qr-sum__big'), { count: 26, power: 6 });
    body.querySelector('.qr-sum__again').addEventListener('click', () => { const k = words[from].k; close(); reset(); open(k); });
    body.querySelector('.qr-sum__close').addEventListener('click', () => { root.classList.remove('is-blind'); close(); });
    setSay(t.rec_finished, 1);
  }

  function reset() {
    on = false; pauseListen(); engine?.end(); hush();
    root.classList.remove('is-rec', 'is-blind'); panel.hidden = true;
    root.querySelectorAll('.qr-w').forEach(x => x.classList.remove('is-ok', 'is-err', 'is-miss', 'is-said', 'is-fixed', 'is-tj', 'is-peek'));
    target?.classList.remove('is-target'); target = null;
    wst.clear(); notes.clear(); fixMode = summed = false; fixedAll = toast = 0;
  }
  panel.querySelector('.qr-rec__x').addEventListener('click', () => { sfx.tap(); reset(); ctx.flash(''); });
  panel.querySelector('.qr-rec__done').addEventListener('click', async () => {
    sfx.tap(); summed = false; pauseListen(); setSay(t.rec_check, 1);
    await engine.flush();
    if (on) finish();
  });

  return { open, active: () => on, turned: k => moveTo(k, false), close: () => { alive = false; reset(); } };
}
