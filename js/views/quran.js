// قسم «قرآني»: المصحف كاملًا (١١٤ سورة) بتلاوة ١٢ قارئًا، وتفسير السعدي عند لمس الآية، ومتابعة حفظ قصار السور.
// النص من content/mushaf (يولّده tools/mushaf_build.py من api.alquran.cloud)، والتفسير بنصه من api.quran.com (المورد 91).
// التلاوة تُبث من verses.quran.com (وملفات العفاسي المحلية لقصار السور في assets/quran)، وتوقيت الكلمات من api.quran.com.
// لا مؤثرات صوتية فوق القرآن.
import { store, content, fill, html, num, wait, dayKey } from '../core.js';
import { sparkle } from '../sky.js';
import { sfx } from '../audio.js';
import { tasmee } from './tasmee-ui.js';

const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>';
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2.200"/><circle cx="12" cy="12" r="3.200" fill="currentColor"/></svg>';
const STAR = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3l6.200 13.400 14.600 1.700-10.800 10 2.900 14.400L24 35.300 11.100 42.500 14 28.100 3.200 18.100l14.600-1.700z" fill="currentColor"/></svg>';
const EAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/></svg>';
const BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7 4.500 3.500 5v13c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>';
const FWD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6v12l8-6zM12 6v12l8-6z" fill="currentColor"/></svg>';
const ONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5.500v13l11-6.500z" fill="currentColor"/></svg>';
const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg>';

const ORDER = s => (s.n === 1 ? -1 : 200 - s.n); // سور الحفظ: الفاتحة أولًا ثم من الناس صعودًا
const short = name => name.replace(/^سُورَةُ\s*/, '');
const plain = name => short(name).replace(/ۡ/g, 'ْ'); // اسم السورة بخط الواجهة
const bare = s => s.normalize('NFKD').replace(/[ً-ٰٟۖ-ۭـ]/g, '').replace(/[ٱأإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const key3 = n => String(n).padStart(3, '0');
const mine = () => store.state.quran || {};
// صفحة المعاينة تمنع أي صوت من خارجها؛ نعرف ذلك من حدث منع السياسة فنقول السبب بوضوح بدل «تأكّد من الإنترنت»
let blocked = false;
document.addEventListener('securitypolicyviolation', e => { if (/media/.test(e.violatedDirective || e.effectiveDirective || '')) blocked = true; });
const why = t => blocked ? t.preview_block : navigator.onLine === false ? t.offline : t.no_audio;
const prefs = () => ({ rid: 7, after: 'stop', ...store.state.qset });
// qday: محطة «قرآني» في رحلة اليوم (سماع سورة كاملة أو حفظها أو تسميعها اليوم)
function mark(n, patch) { store.set({ quran: { ...mine(), [n]: { ...mine()[n], ...patch } }, qday: dayKey() }); }
let autoplay = false; // انتقال تلقائي للسورة التالية عند «متابعة المصحف»

export default async function quran(el, ctx) {
  const [index, kids] = await Promise.all([content('mushaf/index'), content('quran')]);
  const n = Number(ctx.args[0]);
  const meta = index.surahs[n - 1];
  if (!meta) return hub(el, ctx, index, kids);
  const { w: text, p: pages } = (await content(`mushaf/t${meta.b}`))[String(n)];
  return surah(el, ctx, index, kids, meta, text, pages, Number(ctx.args[1]) || 1);
}

// ——— الصفحة الأولى: تبويبان «سور الحفظ» و«المصحف كاملًا» ———
function hub(el, ctx, index, kids) {
  const { ui } = ctx, t = ui.quran, m = mine();
  const page = html(`
    <section class="page qr-hub">
      <header class="page__head">
        <a class="backlink" href="#/">${CHEVRON}<span></span></a>
        <h1></h1><p></p>
      </header>
      <div class="qr-tabs" role="tablist"><button type="button" role="tab" data-tab="kids"></button><button type="button" role="tab" data-tab="all"></button></div>
      <a class="qr-resume" href="#" hidden><span class="qr-resume__icon">${PLAY}</span><span><b></b><small></small></span></a>
      <div class="qr-pane" data-pane="kids">
        <div class="qr-hub__stats"><span class="chip"></span><span class="chip"></span></div>
        <ol class="qr-list"></ol>
      </div>
      <div class="qr-pane" data-pane="all" hidden>
        <label class="qr-search"><input id="qr-search" type="search" autocomplete="off" enterkeyhint="search"></label>
        <div class="qr-juz" role="list"></div>
        <ol class="qr-index"></ol>
        <p class="qr-empty" hidden></p>
      </div>
      <p class="qr-hub__src"></p>
    </section>`);
  const $ = q => page.querySelector(q);
  $('.backlink span').textContent = t.back;
  $('.backlink').addEventListener('click', () => sfx.tap());
  $('h1').textContent = t.title; $('.page__head p').textContent = t.sub;
  $('.qr-hub__src').textContent = t.source;
  const open = (href, from) => { sfx.door(); ctx.go(href, from); };

  // أكمل من حيث وقفت
  const last = store.state.qlast;
  if (last && index.surahs[last.n - 1]) {
    const a = $('.qr-resume');
    a.hidden = false; a.href = `#/quran/${last.n}/${last.a}`;
    a.querySelector('b').textContent = t.resume;
    a.querySelector('small').textContent = fill(t.resume_at, { name: plain(index.surahs[last.n - 1].name), a: num(last.a) });
    a.addEventListener('click', e => { e.preventDefault(); open(a.getAttribute('href'), a); });
  }

  // تبويب سور الحفظ
  const list = [...kids.surahs].sort((a, b) => ORDER(a) - ORDER(b));
  const [c1, c2] = page.querySelectorAll('.qr-hub__stats .chip');
  c1.innerHTML = STAR; c1.append(fill(t.hifz_count, { i: num(list.filter(s => m[s.n]?.hifz).length), n: num(list.length) }));
  c2.innerHTML = EAR; c2.append(fill(t.heard_count, { i: num(list.filter(s => m[s.n]?.heard).length) }));
  const next = list.find(s => !m[s.n]?.hifz);
  list.forEach((s, i) => {
    const st = m[s.n] || {};
    const li = html(`<li class="qr-item${st.hifz ? ' is-hifz' : st.heard ? ' is-heard' : ''}${s === next ? ' is-next' : ''}" style="--i:${Math.min(i, 14)}">
      <a href="#/quran/${s.n}"><span class="qr-item__no"></span><span class="qr-item__body"><b></b><small></small></span><span class="qr-item__mark">${st.hifz ? STAR : st.heard ? EAR : ''}</span></a></li>`);
    li.querySelector('.qr-item__no').textContent = num(s.n);
    li.querySelector('b').textContent = short(s.name);
    li.querySelector('small').textContent = s === next ? t.next : fill(s.ayahs.length > 10 ? t.ayahs_many : t.ayahs, { n: num(s.ayahs.length) });
    li.querySelector('a').addEventListener('click', e => { e.preventDefault(); open(`#/quran/${s.n}`, li); });
    $('.qr-list').append(li);
  });

  // تبويب المصحف كاملًا: السور بترتيب المصحف، وعنوان لكل جزء حيث يبدأ
  const ix = $('.qr-index'), rows = [];
  let juzAt = 0;
  const juzHead = () => {
    const [jn, ja] = index.juz[juzAt], j = ++juzAt;
    const h = html(`<li class="qr-jhead" id="qr-juz-${j}"><a href="#/quran/${jn}/${ja}"><b></b><small></small></a></li>`);
    h.querySelector('b').textContent = fill(t.juz, { n: num(j) });
    h.querySelector('small').textContent = ja === 1 ? plain(index.surahs[jn - 1].name) : fill(t.juz_from, { name: plain(index.surahs[jn - 1].name), a: num(ja) });
    h.querySelector('a').addEventListener('click', e => { e.preventDefault(); open(`#/quran/${jn}/${ja}`, h); });
    ix.append(h); rows.push({ el: h, juz: true });
  };
  index.surahs.forEach(s => {
    while (juzAt < 30 && index.juz[juzAt][0] === s.n && index.juz[juzAt][1] === 1) juzHead(); // جزء يبدأ بالسورة
    const st = m[s.n] || {};
    const li = html(`<li class="qr-row${st.hifz ? ' is-hifz' : ''}"><a href="#/quran/${s.n}"><span class="qr-row__no"></span><span class="qr-row__body"><b></b><small></small></span><span class="qr-row__mark">${st.hifz ? STAR : st.heard ? EAR : ''}</span></a></li>`);
    li.querySelector('.qr-row__no').textContent = num(s.n);
    li.querySelector('b').textContent = short(s.name);
    li.querySelector('small').textContent = `${s.type === 'm' ? t.makki : t.madani} · ${fill(s.c > 10 ? t.ayahs_many : t.ayahs, { n: num(s.c) })}`;
    li.querySelector('a').addEventListener('click', e => { e.preventDefault(); open(`#/quran/${s.n}`, li); });
    ix.append(li); rows.push({ el: li, s, key: `${bare(short(s.name))} ${s.n} ${s.en.toLowerCase()}` });
    while (juzAt < 30 && index.juz[juzAt][0] === s.n) juzHead(); // جزء يبدأ في وسطها
  });
  for (let j = 1; j <= 30; j++) {
    const b = html(`<button type="button" class="qr-juz__chip" role="listitem"></button>`);
    b.textContent = num(j);
    b.setAttribute('aria-label', fill(t.juz, { n: num(j) }));
    b.addEventListener('click', () => { sfx.tap(); search.value = ''; filter(); page.querySelector(`#qr-juz-${j}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('.qr-juz').append(b);
  }
  const search = $('#qr-search');
  search.placeholder = t.search;
  search.setAttribute('aria-label', t.search);
  function filter() {
    const q = bare(search.value.trim()).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase();
    let shown = 0;
    rows.forEach(r => { const ok = !q ? true : !r.juz && r.key.includes(q); r.el.hidden = !ok; shown += ok && !r.juz; });
    $('.qr-juz').hidden = !!q;
    $('.qr-empty').hidden = shown > 0; $('.qr-empty').textContent = t.no_match;
  }
  search.addEventListener('input', filter);

  // التبويبات
  const tabs = page.querySelectorAll('.qr-tabs button');
  const show = id => {
    tabs.forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
    page.querySelectorAll('.qr-pane').forEach(p => { p.hidden = p.dataset.pane !== id; });
  };
  tabs[0].textContent = t.tab_kids; tabs[1].textContent = t.tab_all;
  tabs.forEach(b => b.addEventListener('click', () => { sfx.tap(); store.set({ quranTab: b.dataset.tab }); show(b.dataset.tab); }));
  show(store.state.quranTab === 'all' ? 'all' : 'kids');
  el.append(page);
}

// ——— توقيت كلمات التلاوة: محلي للعفاسي في قصار السور، ومن api.quran.com لغيره ———
const timings = new Map();
function fetchTimes(rid, n) {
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

// ——— صفحة السورة ———
function surah(el, ctx, index, kids, meta, text, pages, startAyah) {
  const { ui, go } = ctx, t = ui.quran, n = meta.n, bism = n !== 1 && n !== 9;
  const local = kids.surahs.find(x => x.n === n); // قصار السور: ملفات العفاسي المحلية وتوقيتها
  const root = html(`
    <section class="page qr">
      <header class="page__head qr__top">
        <a class="backlink" href="#/quran">${CHEVRON}<span></span></a>
        <h1></h1>
        <p class="qr__meta"></p>
        <div class="qr__tools"><button class="qr__reciter" type="button"><span class="qr__reciter-dot"></span><span class="qr__reciter-name"></span></button><button class="qr__tasmee" type="button">${MIC}<span></span></button></div>
      </header>
      <article class="qr__mushaf" dir="rtl"><p class="qr__bism" hidden></p><div class="qr__text"></div></article>
      <nav class="qr__nav"></nav>
      <p class="qr__msg" aria-live="polite"></p>
      <div class="qr-pop" role="toolbar" hidden>
        <button type="button" data-act="one">${ONE}<span></span></button>
        <button type="button" data-act="from">${FWD}<span></span></button>
        <button type="button" data-act="tafsir">${BOOK}<span></span></button>
      </div>
      <footer class="qr__bar">
        <button class="qr__opt qr__rep" type="button"></button>
        <button class="qr__play" type="button">${PLAY}</button>
        <button class="qr__opt qr__hide" type="button" aria-pressed="false">${EYE}<span></span></button>
        <button class="qr__opt qr__tafsir" type="button">${BOOK}<span></span></button>
        <button class="btn qr__done" type="button"></button>
      </footer>
    </section>`);
  const $ = q => root.querySelector(q);
  $('.backlink span').textContent = t.title;
  $('.backlink').addEventListener('click', () => { stop(); sfx.tap(); });
  $('h1').textContent = short(meta.name);
  $('.qr__meta').textContent = `${meta.type === 'm' ? t.makki : t.madani} · ${fill(meta.c > 10 ? t.ayahs_many : t.ayahs, { n: num(meta.c) })} · ${fill(t.juz, { n: num(meta.juz) })}`;
  const textEl = $('.qr__text'), play = $('.qr__play'), msg = $('.qr__msg'), pop = $('.qr-pop');
  if (bism) { $('.qr__bism').textContent = kids.bismillah.text; $('.qr__bism').hidden = false; }
  play.setAttribute('aria-label', t.play);
  pop.querySelector('[data-act="one"] span').textContent = t.act_one;
  pop.querySelector('[data-act="from"] span').textContent = t.act_from;
  pop.querySelector('[data-act="tafsir"] span').textContent = t.act_tafsir;
  $('.qr__tafsir span').textContent = t.tafsir_surah;

  // الآيات: كل كلمة span، وفي آخر كل آية رقمها في زخرفة. كل صفحة من المصحف كتلة يتخطى المتصفح رسمها
  // ما دامت خارج الشاشة (content-visibility)، والصفحات تُبنى على دفعات لئلا يتجمد الجوال في السور الطويلة.
  const ayahEls = new Array(text.length);
  const makeAyah = k => {
    const span = document.createElement('span'); span.className = 'qr-ayah'; span.dataset.k = k;
    for (const w of text[k]) { const x = document.createElement('span'); x.className = 'qr-w'; x.textContent = w; span.append(x, ' '); }
    const end = document.createElement('span'); end.className = 'qr-end'; end.textContent = `۝${num(k + 1)}`;
    span.append(end, ' ');
    if (meta.sajda.includes(k + 1)) span.classList.add('is-sajda');
    return ayahEls[k] = span;
  };
  let built = 0; // عدد الآيات المبنية
  const buildPage = () => {
    const pg = pages[built], block = document.createElement('p'); block.className = 'qr-page';
    while (built < text.length && pages[built] === pg) block.append(makeAyah(built++));
    const no = document.createElement('span'); no.className = 'qr-page__no'; no.textContent = num(pg);
    block.append(no);
    textEl.append(block);
  };
  while (built < text.length && built < Math.max(30, startAyah + 10)) buildPage();
  let alive = true;
  (async () => { // البقية في الخلفية
    while (built < text.length && alive) {
      await new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: 300 }));
      for (let i = 0; i < 3 && built < text.length; i++) buildPage();
    }
  })();
  const ayahEl = k => { while (!ayahEls[k] && built < text.length) buildPage(); return ayahEls[k]; };

  // التنقل بين السور
  const nav = $('.qr__nav');
  [[n - 1, t.prev_surah, 'is-prev'], [n + 1, t.next_surah, 'is-next']].forEach(([m, label, cls]) => {
    const s = index.surahs[m - 1]; if (!s) return;
    const a = html(`<a class="qr__navlink ${cls}" href="#/quran/${m}"><small></small><b></b></a>`);
    a.querySelector('small').textContent = label; a.querySelector('b').textContent = short(s.name);
    a.addEventListener('click', e => { e.preventDefault(); stop(); sfx.door(); go(`#/quran/${m}`, a); });
    nav.append(a);
  });

  // التلاوة
  const audio = new Audio(); audio.preload = 'auto';
  const ahead = new Audio(); ahead.preload = 'auto'; // تجهيز الآية التالية لئلا يتوقف الصوت بين الآيات
  let k = 0, rep = 1, repLeft = 1, playing = false, raf = 0, bismNow = false, hidden = false, single = false, times = {};
  const REPS = [1, 3, 5];
  const reciter = () => index.reciters.find(r => r.id === prefs().rid) || index.reciters[0];
  const useLocal = () => reciter().id === 7 && !!local;
  const src = a => useLocal() ? `assets/quran/${key3(n)}${key3(a)}.mp3` : `${reciter().url}${key3(n)}${key3(a)}.mp3`;
  const bismSrc = () => useLocal() ? `assets/quran/${kids.bismillah.a}` : `${reciter().url}001001.mp3`;
  async function loadTimes() {
    times = {};
    if (useLocal()) { local.ayahs.forEach(a => { times[a.n] = a.t; }); return; }
    const rid = reciter().id, got = await fetchTimes(rid, n);
    if (alive && rid === reciter().id) times = got;
  }
  function paintReciter() {
    const r = reciter();
    $('.qr__reciter-name').textContent = r.style ? `${r.name} (${r.style})` : r.name;
    $('.qr__reciter').setAttribute('aria-label', fill(t.reciter_pick, { name: r.name }));
  }
  paintReciter(); loadTimes();

  const paintRep = () => { $('.qr__rep').textContent = rep === 1 ? t.rep_once : fill(t.rep, { n: num(rep) }); };
  paintRep();
  $('.qr__hide span').textContent = t.hide;
  const busy = on => play.classList.toggle('is-loading', on);
  audio.addEventListener('waiting', () => busy(true));
  audio.addEventListener('playing', () => busy(false));
  audio.addEventListener('error', () => {
    if (!playing || !audio.getAttribute('src')) return;
    pause(); busy(false); setTimeout(() => { msg.textContent = why(t); });
  });

  function clearMarks() { root.querySelectorAll('.qr-w.is-now, .qr-ayah.is-now, .qr-ayah.is-whole').forEach(x => x.classList.remove('is-now', 'is-whole')); }
  let lastWords = null;
  function tick() {
    if (!playing || bismNow) return;
    const tt = times[k + 1], ms = audio.currentTime * 1000;
    if (tt && tt.length === text[k].length) {
      const words = lastWords || (lastWords = ayahEl(k).querySelectorAll('.qr-w'));
      tt.forEach(([b, e], j) => words[j]?.classList.toggle('is-now', ms >= b && ms < e + 120));
    } else if (!ayahEl(k).classList.contains('is-whole')) { ayahEl(k).classList.add('is-whole'); ayahEl(k).querySelectorAll('.qr-w').forEach(w => w.classList.add('is-now')); }
    raf = requestAnimationFrame(tick);
  }
  function load(url) {
    audio.src = url; busy(true);
    return audio.play().catch(err => { if (err?.name === 'AbortError') return; pause(); busy(false); setTimeout(() => { msg.textContent = why(t); }); });
  }
  function playAyah() {
    clearMarks(); lastWords = null;
    const el = ayahEl(k);
    el.classList.add('is-now');
    if (hidden) el.classList.add('is-shown');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    load(src(k + 1)); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
    if (k + 1 < text.length && !single) ahead.src = src(k + 2);
    store.set({ qlast: { n, a: k + 1 } });
  }
  function start(from, only = false) {
    hidePop();
    k = from; single = only; repLeft = rep; playing = true; play.innerHTML = PAUSE; play.setAttribute('aria-label', t.pause); msg.textContent = '';
    if (bism && from === 0 && !only) { bismNow = true; $('.qr__bism').classList.add('is-now'); load(bismSrc()); }
    else playAyah();
  }
  function pause() { playing = false; audio.pause(); cancelAnimationFrame(raf); busy(false); play.innerHTML = PLAY; play.setAttribute('aria-label', t.play); }
  function stop() { pause(); audio.removeAttribute('src'); ahead.removeAttribute('src'); }
  audio.addEventListener('ended', async () => {
    if (!alive || !playing) return;
    if (bismNow) { bismNow = false; $('.qr__bism').classList.remove('is-now'); playAyah(); return; }
    if (--repLeft > 0) { await wait(500); if (playing) playAyah(); return; }
    if (!single && k < text.length - 1) { k++; repLeft = rep; await wait(120); if (playing) playAyah(); return; }
    pause(); clearMarks();
    if (single) return;
    const firstTime = !mine()[n]?.heard;
    mark(n, { heard: true });
    if (prefs().after === 'next' && n < 114) { msg.textContent = t.going_next; autoplay = true; await wait(900); if (alive) go(`#/quran/${n + 1}`); return; }
    msg.textContent = firstTime ? t.heard_done : t.heard_again;
  });

  play.addEventListener('click', () => {
    if (playing) { pause(); return; }
    if (audio.getAttribute('src') && !audio.ended && audio.currentTime > 0) { playing = true; play.innerHTML = PAUSE; audio.play().catch(() => pause()); raf = requestAnimationFrame(tick); return; }
    start(sel ?? 0);
  });
  $('.qr__rep').addEventListener('click', () => { rep = REPS[(REPS.indexOf(rep) + 1) % REPS.length]; repLeft = rep; paintRep(); msg.textContent = rep === 1 ? '' : t.rep_hint; });
  $('.qr__hide').addEventListener('click', () => {
    hidden = !hidden; root.classList.toggle('is-hiding', hidden);
    $('.qr__hide').setAttribute('aria-pressed', String(hidden));
    ayahEls.forEach(x => x?.classList.remove('is-shown'));
    msg.textContent = hidden ? t.hide_hint : '';
  });

  // لمس الآية: شريط صغير (اسمعها، اقرأ من هنا، التفسير)
  let sel = null;
  function hidePop() { pop.hidden = true; root.querySelector('.qr-ayah.is-sel')?.classList.remove('is-sel'); sel = null; }
  textEl.addEventListener('click', e => {
    const span = e.target.closest('.qr-ayah'); if (!span) return;
    if (hidden && !span.classList.contains('is-shown')) { span.classList.add('is-shown'); return; }
    const kk = Number(span.dataset.k);
    if (sel === kk) { hidePop(); return; }
    hidePop(); sel = kk; span.classList.add('is-sel'); sfx.tap();
    pop.hidden = false; pop.style.left = '0px'; pop.style.top = '0px';
    const r = span.getClientRects(), last = r[r.length - 1] || span.getBoundingClientRect(), box = root.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight, bar = $('.qr__bar').getBoundingClientRect().top;
    const below = last.bottom + 6 + h < bar - 6;
    pop.style.top = `${below ? last.bottom - box.top + 6 : r[0].top - box.top - h - 6}px`;
    pop.style.left = `${Math.max(8, Math.min(box.width - w - 8, last.left - box.left + last.width / 2 - w / 2))}px`;
  });
  pop.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || sel === null) return;
    const kk = sel;
    if (b.dataset.act === 'one') start(kk, true);
    else if (b.dataset.act === 'from') start(kk);
    else { hidePop(); openTafsir(kk + 1); }
  });
  root.addEventListener('click', e => { if (!pop.hidden && !e.target.closest('.qr-ayah, .qr-pop')) hidePop(); });

  // إعدادات التلاوة: القارئ، وما بعد نهاية السورة
  $('.qr__reciter').addEventListener('click', () => {
    sfx.tap();
    const body = html(`<div class="qr-set"><h2></h2><div class="qr-set__list" role="radiogroup"></div><h3></h3><div class="qr-set__after" role="radiogroup"></div></div>`);
    body.querySelector('h2').textContent = t.reciters; body.querySelector('h3').textContent = t.after;
    index.reciters.forEach(r => {
      const b = html(`<button type="button" role="radio" class="qr-set__r"><b></b><small></small></button>`);
      b.querySelector('b').textContent = r.name; b.querySelector('small').textContent = r.style || ' ';
      b.setAttribute('aria-checked', String(r.id === reciter().id));
      b.addEventListener('click', () => {
        store.set({ qset: { ...prefs(), rid: r.id } });
        body.querySelectorAll('.qr-set__r').forEach(x => x.setAttribute('aria-checked', String(x === b)));
        const was = playing; stop(); paintReciter(); loadTimes();
        if (was) start(k, single);
      });
      body.querySelector('.qr-set__list').append(b);
    });
    [['stop', t.after_stop], ['next', t.after_next]].forEach(([v, label]) => {
      const b = html(`<button type="button" role="radio" class="qr-set__a"></button>`);
      b.textContent = label; b.setAttribute('aria-checked', String(prefs().after === v));
      b.addEventListener('click', () => { store.set({ qset: { ...prefs(), after: v } }); body.querySelectorAll('.qr-set__a').forEach(x => x.setAttribute('aria-checked', String(x === b))); });
      body.querySelector('.qr-set__after').append(b);
    });
    sheet(root, body, t.close);
  });

  // تفسير السعدي
  let tafsirData = null;
  async function openTafsir(a) {
    const body = html(`<div class="qr-tf"><header class="qr-tf__head"><h2></h2><p class="qr-tf__book"></p></header>
      <p class="qr-tf__ayah" dir="rtl"></p><div class="qr-tf__text"></div>
      <footer class="qr-tf__nav"><button type="button" class="qr__opt" data-go="prev"></button><button type="button" class="qr__opt" data-go="listen">${ONE}<span></span></button><button type="button" class="qr__opt" data-go="next"></button></footer>
      <p class="qr-tf__src"></p></div>`);
    body.querySelector('.qr-tf__book').textContent = t.tafsir_book;
    body.querySelector('.qr-tf__src').textContent = t.tafsir_src;
    body.querySelector('[data-go="prev"]').textContent = t.tafsir_prev;
    body.querySelector('[data-go="next"]').textContent = t.tafsir_next;
    body.querySelector('[data-go="listen"] span').textContent = t.act_one;
    const box = body.querySelector('.qr-tf__text');
    box.textContent = t.loading;
    const close = sheet(root, body, t.close);
    try { tafsirData = tafsirData || (await content(`mushaf/f${meta.b}`))[String(n)]; }
    catch { box.textContent = t.tafsir_fail; return; }
    let g = 0;
    const groupOf = x => { let i = 0; tafsirData.forEach(([from], j) => { if (from <= x) i = j; }); return i; };
    const paint = () => {
      const [from, txt] = tafsirData[g], to = (tafsirData[g + 1]?.[0] ?? meta.c + 1) - 1;
      body.querySelector('h2').textContent = from === to ? fill(t.tafsir_one, { a: num(from), name: plain(meta.name) }) : fill(t.tafsir_many, { a: num(from), b: num(to), name: plain(meta.name) });
      body.querySelector('.qr-tf__ayah').textContent = text.slice(from - 1, to).map((w, i) => `${w.join(' ')} ۝${num(from + i)}`).join(' ');
      box.replaceChildren();
      txt.split('\n').forEach(par => {
        const p = document.createElement('p');
        par.split(/(\{[^{}]*\})/).forEach(part => {
          if (/^\{[^{}]*\}$/.test(part)) { const q = document.createElement('span'); q.className = 'qr-tf__q'; q.textContent = `﴿${part.slice(1, -1).trim()}﴾`; p.append(q); }
          else if (part) p.append(part);
        });
        box.append(p);
      });
      body.querySelector('[data-go="prev"]').disabled = g === 0;
      body.querySelector('[data-go="next"]').disabled = g === tafsirData.length - 1;
      body.closest('.qr-sheet__card')?.scrollTo({ top: 0 });
    };
    g = groupOf(a); paint();
    body.querySelector('.qr-tf__nav').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      sfx.tap();
      if (b.dataset.go === 'prev' && g > 0) { g--; paint(); }
      else if (b.dataset.go === 'next' && g < tafsirData.length - 1) { g++; paint(); }
      else if (b.dataset.go === 'listen') { close(); start(tafsirData[g][0] - 1, true); }
    });
  }
  $('.qr__tafsir').addEventListener('click', () => { sfx.tap(); openTafsir(1); });

  // سمّعني: يبدأ من الآية المختارة أو من أول السورة
  const rec = tasmee({ root, t, n, meta, text, ayahEl, mark, mine, plainName: plain(meta.name),
    sheet: (body, onClose) => sheet(root, body, t.close, onClose), start: (kk, only) => start(kk, only), stopAudio: stop,
    flash: s => { msg.textContent = s; } });
  $('.qr__tasmee span').textContent = t.rec_btn;
  $('.qr__tasmee').addEventListener('click', () => { sfx.tap(); const from = sel ?? 0; hidePop(); msg.textContent = ''; rec.open(from); });

  // الحفظ (نجمة أول مرة)
  const done = $('.qr__done');
  const paintDone = () => { const h = mine()[n]?.hifz; done.textContent = h ? t.hifz_yes : t.hifz_btn; done.classList.toggle('is-done', !!h); };
  paintDone();
  done.addEventListener('click', () => {
    const h = mine()[n]?.hifz;
    if (h) { mark(n, { hifz: false }); paintDone(); msg.textContent = ''; return; }
    const reward = !mine()[n]?.rewarded;
    mark(n, { hifz: true, rewarded: true });
    if (reward) store.set({ stars: store.state.stars + 1 });
    paintDone(); sparkle(done, { count: 22, power: 5 });
    msg.textContent = reward ? fill(t.hifz_star, { name: plain(meta.name) }) : fill(t.hifz_ok, { name: plain(meta.name) });
  });

  el.append(root);
  if (startAyah > 1) requestAnimationFrame(() => { const x = ayahEl(Math.min(startAyah, text.length) - 1); x.scrollIntoView({ block: 'center' }); x.classList.add('is-here'); setTimeout(() => x.classList.remove('is-here'), 2400); });
  if (autoplay) { autoplay = false; setTimeout(() => alive && start(0), 500); }
  return () => { alive = false; stop(); rec.close(); sheets.forEach(c => c()); };
}

// نافذة سفلية عامة (للقرّاء والتفسير). ترجع دالة الإغلاق.
const sheets = new Set();
function sheet(root, body, closeLabel, onClose) {
  const wrap = html(`<div class="qr-sheet" role="dialog" aria-modal="true"><div class="qr-sheet__back"></div><div class="qr-sheet__card"><button type="button" class="qr-sheet__x">${CLOSE}</button></div></div>`);
  const card = wrap.querySelector('.qr-sheet__card');
  card.append(body);
  wrap.querySelector('.qr-sheet__x').setAttribute('aria-label', closeLabel);
  const close = () => { sheets.delete(close); if (!wrap.isConnected) return; onClose?.(); wrap.classList.add('is-out'); document.removeEventListener('keydown', esc); setTimeout(() => wrap.remove(), 220); };
  const esc = e => { if (e.key === 'Escape') close(); };
  wrap.querySelector('.qr-sheet__back').addEventListener('click', close);
  wrap.querySelector('.qr-sheet__x').addEventListener('click', close);
  document.addEventListener('keydown', esc);
  document.body.append(wrap); sheets.add(close);
  wrap.querySelector('.qr-sheet__x').focus({ preventScroll: true });
  return close;
}
