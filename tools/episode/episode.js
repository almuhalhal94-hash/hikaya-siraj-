// حلقة التلفزيون: تعرض حكاية واحدة بمقاس 1920×1080 كحلقة كاملة:
// افتتاحية سِراج ← عنوان الحلقة ← المشاهد بصوت الشاهد ← وقفة العائلة (سؤال الاختيار مع عدّ) ← بقية المشاهد
// ← درس اليوم ← مهمة اليوم ← المصادر ← الخاتمة مع رمز QR للجوال.
// الوقت كله افتراضي (يقدّمه tools/episode_render.js إطارًا إطارًا)، والصوت يُركَّب بعدها من window.__audio.
// لا يُكتب هنا محتوى: النصوص من content/ (stories، scenes، voice، ui.episode).
import { Stage } from '../../js/film/engine.js';
import { createWitness } from '../../js/film/witness.js';
import { SIRAJ_SVG } from '../../js/siraj.js';
import { ramadanScene, lyrics } from './ramadan.js';

const q = new URLSearchParams(location.search);
const ID = q.get('id') || 'ghar-thawr', N = +(q.get('n') || 1);
const SERIES = q.get('series'); // سلسلة (مثل sahaba): مقدمة وخاتمة بالمؤثرات فقط، بلا أنشودة
const ROOT = '../../';
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = () => performance.now();
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const J = n => fetch(ROOT + 'content/' + n + '.json').then(r => r.json());

window.__audio = []; // {src, at, gain}
window.__amb = [];   // {kind, from, to}
window.__bed = [];   // مستوى أنشودة الخلفية: {at, gain}
window.__duck = [];  // مواضع التلاوة [من، إلى] بالمللي ثانية: الأنشودة تسكت قبلها وتعود بعدها
const T0 = { t: 0 };
const at = () => Math.round(now() - T0.t);
const sfx = (src, gain = 1) => window.__audio.push({ src, at: at(), gain, sfx: true });

// ——— غلاف ارتفاع الصوت لحركة فم الشاهد (نفس js/voice.js) ———
async function envelope(src) {
  const buf = await (await fetch(ROOT + src)).arrayBuffer();
  const ab = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(buf);
  const d = ab.getChannelData(0), n = Math.round(ab.sampleRate * 0.02), env = new Float32Array(Math.ceil(d.length / n));
  for (let i = 0; i < env.length; i++) {
    let s = 0; const a = i * n, b = Math.min(d.length, a + n);
    for (let j = a; j < b; j++) s += d[j] * d[j];
    env[i] = Math.min(1, Math.sqrt(s / Math.max(1, b - a)) * 4.2);
  }
  return env;
}

// ——— النص بكلماته المتزامنة (نفس renderText في js/views/stories.js) ———
function renderText(p, text, times, endMs = 0) {
  p.textContent = ''; p.classList.remove('is-all');
  let n = 0, inQ = false;
  for (const part of text.split(/(﴿[^﴾]*﴾|«[^»﴿]*»)/)) {
    const ay = part[0] === '﴿';
    for (const word of part.split(/\s+/).filter(Boolean)) {
      if (!ay && word.includes('«')) inQ = true;
      const cls = ay ? 'ayah' : inQ ? 'q' : '';
      if (!ay && word.includes('»')) inQ = false;
      const s = document.createElement('span');
      s.textContent = word + ' '; s.className = `w ${cls}`;
      const t = times ? times[n] : n * 260;
      if (times && t == null) { s.classList.add('is-after'); s.style.animationDelay = `${endMs + 500 + (n - times.indexOf(null)) * 220}ms`; }
      else if (cls === 'ayah') { s.classList.add('is-after'); s.style.animationDelay = `${Math.max(0, t - 60)}ms`; }
      else { s.style.animationDelay = `${Math.max(0, t - 60)}ms`; if (times) s.classList.add('is-voiced'); }
      n++; p.append(s);
    }
  }
}

async function main() {
  const [stories, scenes, voice, ui, lib] = await Promise.all(['stories', 'scenes', 'voice', 'ui', 'library'].map(J));
  const NS = SERIES ? null : await fetch('nasheed/ramadan.json').then(r => r.json()); // أنشودة المقدمة والخاتمة
  const story = stories.stories.find(s => s.id === ID), dir = scenes[ID] || scenes.stories?.[ID], v = voice[ID];
  const t = ui.episode;
  // اسم صاحب الحكاية من خطة المكتبة (مثل: أبو بكر الصدّيق)
  const who = lib.shelves.flatMap(sh => sh.lessons || sh.items || []).find(l => l.story === ID)?.name || '';
  const seriesName = SERIES ? t.series[SERIES] : '';
  const clips = [...v.scenes, v.choice, v.lesson];
  const envs = new Map(await Promise.all(clips.map(async c => [c.src, await envelope(c.src)])));

  // ——— الهيكل ———
  $('.ep__lamp').innerHTML = SIRAJ_SVG;
  $('.ep__brand b').textContent = t.brand;
  $('.ep__brand small').textContent = fill(t.ep, { n: AR(N) });
  const stage = new Stage($('.ep__stage'));
  const wit = createWitness(dir.witness);
  if (wit) { $('.ep__wit').append(wit.el); wit.setMood('calm'); }
  const text = $('.ep__sub .film__text');
  const card = $('.ep__card');
  // بطاقة فوق بطاقة: تتبدّل محتوياتها بخفوت دون أن يظهر المشهد بينهما
  const showCard = async (cls, markup) => {
    if (card.classList.contains('is-on')) { card.classList.add('is-swap'); await sleep(600); }
    card.className = 'ep__card ' + cls; card.innerHTML = markup; card.hidden = false; await sleep(30); card.classList.add('is-on');
  };
  const hideCard = async () => { card.classList.remove('is-on'); await sleep(800); card.hidden = true; };
  const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  // ——— موشن الأطفال: انفجار نور، نجوم تلمع، كلمات تقفز (كلها حركات CSS تُثبَّت على الوقت الافتراضي) ———
  const fxLayer = document.querySelector('.ep__fx');
  const COLORS = ['#ffd77a', '#fff4cf', '#5fd6c8', '#ff9fb8', '#b9a2ff', '#7ec8ff'];
  const burst = (el, { n = 34, power = 1, star = true } = {}) => {
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, d = (180 + Math.random() * 320) * power;
      const sp = document.createElement('i');
      sp.className = star && i % 3 === 0 ? 'fx-star' : 'fx-dot';
      sp.style.cssText = `left:${cx}px;top:${cy}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;--c:${COLORS[i % COLORS.length]};--s:${0.6 + Math.random() * 1.1};animation-delay:${Math.random() * 120}ms`;
      fxLayer.append(sp);
      setTimeout(() => sp.remove(), 1900);
    }
  };
  const twinkles = (n = 60) => Array.from({ length: n }, () =>
    `<i class="tw" style="left:${Math.random() * 100}%;top:${Math.random() * 100}%;--s:${0.5 + Math.random() * 1.3};animation-delay:-${(Math.random() * 3).toFixed(2)}s;animation-duration:${(2 + Math.random() * 2.5).toFixed(2)}s"></i>`).join('');
  const hop = s => esc(s).split(' ').map((w, i) => `<span class="hop" style="animation-delay:${0.15 + i * 0.12}s">${w}</span>`).join(' ');
  // مؤثرات رمضان (الحلقة الأولى) ومؤثرات السلسلة: لوحة مختلفة كليًّا (طلب أ. طلال: ملّ من البريق والصوت السحري المكرر)
  // السلسلة = «كتاب حكايات»: تقليب ورق، طَرقات خشب، طبشور يكتب الدرس، قطرة ماء، عصفور، وإغلاق الكتاب. كلها تسجيلات حقيقية CC0 عدا الطبشور (CC BY 4.0).
  const S = SERIES ? {
    lamp: 'openverse/whoosh/deep-whoosh-1-eab8a6.mp3', swoosh: 'openverse/page-turn/page-turn-ae81dc.mp3',
    cut: 'earshot/swipe_cloth.ogg', pop: 'earshot/fit_hit_bamboo_tok.ogg', pop2: 'earshot/knock_wood.ogg',
    win: 'openverse/birds-chirping/bird-chirp-5e6e53.mp3', twinkle: 'openverse/birds-chirping/single-bird-chirp-454822.mp3',
    swell: 'earshot/swish_cane.ogg', riser: 'earshot/knock_wood.ogg',
    drop: 'openverse/water-drop/single-water-drop-3b3af2.mp3', chalk: 'openverse/chalk-board/writing-chalk-long-01-wav-5da696.mp3',
    close: 'openverse/book-close/book-close-3ce478.mp3', page: 'openverse/page-turn/page-turn-1-cee974.mp3'
  } : {
    lamp: 'openverse/magic/magic-sound-1-wav-841f02.mp3', swoosh: 'openverse/swoosh/space-swoosh-brighter-7941e0.mp3',
    cut: 'earshot/whoosh_fast_crisp.ogg', pop: 'earshot/pro_pop_in_round.ogg', pop2: 'earshot/pro_pop_bloop.ogg',
    win: 'openverse/sparkle/sparkling-star-04-wav-a56694.mp3', twinkle: 'openverse/sparkle/sparkling-star-05-wav-04c3cf.mp3',
    swell: 'earshot/reverse_swell_breath.ogg', riser: 'earshot/riser_air.ogg'
  };

  // الشاهد يتكلم مع الصوت (ويصمت أثناء تلاوة الشيخ)
  let speaking = null;
  const lip = () => {
    if (speaking && wit) {
      const ms = now() - speaking.t0, c = speaking.clip;
      const quiet = c.recite?.some(([a, b]) => ms >= a && ms <= b);
      wit.setLevel(quiet || ms > c.ms ? 0 : envs.get(c.src)[Math.floor(ms / 20)] || 0);
    }
    requestAnimationFrame(lip);
  };
  requestAnimationFrame(lip);
  const say = async (clip, gain = 1) => {
    window.__audio.push({ src: clip.src, at: at(), gain });
    clip.recite?.forEach(([a, b]) => window.__duck.push([at() + a, at() + b]));
    speaking = { clip, t0: now() }; wit?.talking(true);
    await sleep(clip.ms);
    speaking = null; wit?.talking(false);
  };

  // ——— موشن الكلام (السلسلة): جملة الراوي كبيرة في وسط الشاشة، كل كلمة تقفز لحظة نطقها،
  // والأقوال المنقولة «…» في لوح ذهبي بارز. يحلّ محل الترجمة الصغيرة أسفل الشاشة. ———
  const kt = document.querySelector('.ep__kt');
  const KEY = /ﷺ|الله|الصدّيق|أبو|أبا|بكر|النبي/;
  const kinetic = (txt, times, endMs) => {
    const toks = []; let n = 0, inQ = false;
    for (const part of txt.split(/(﴿[^﴾]*﴾|«[^»﴿]*»)/)) {
      const ay = part[0] === '﴿';
      for (const w of part.split(/\s+/).filter(Boolean)) {
        if (!ay && w.includes('«')) inQ = true;
        toks.push({ w, t: times?.[n] ?? null, q: !ay && inQ, ay });
        if (!ay && w.includes('»')) inQ = false;
        n++;
      }
    }
    for (let j = toks.length - 1; j > 0; j--) if (/^[؟!.،:]+$/.test(toks[j].w)) { toks[j - 1].w += toks[j].w; toks.splice(j, 1); } // علامة منفصلة تلحق كلمتها
    let last = 0; toks.forEach(k => { if (k.t == null) k.t = last + 260; last = k.t; });
    const ph = []; let cur = [];
    toks.forEach(k => {
      if (cur.length && (k.q !== cur[0].q || k.ay !== cur[0].ay)) { ph.push(cur); cur = []; }
      cur.push(k);
      const stop = /[،.؟!:»]$/.test(k.w) && (!k.q || /»/.test(k.w) || cur.length >= 6);
      if (stop || cur.length >= 8) { ph.push(cur); cur = []; }
    });
    if (cur.length) ph.push(cur);
    const out = () => kt.querySelectorAll('.kt__p:not(.is-out)').forEach(e => { e.classList.add('is-out'); setTimeout(() => e.remove(), 700); });
    ph.forEach(p => setTimeout(() => {
      out();
      const el = document.createElement('div'), t0 = p[0].t;
      el.className = 'kt__p' + (p[0].q ? ' is-q' : '') + (p[0].ay ? ' is-ay' : '') + (/!$/.test(p.at(-1).w) ? ' is-bang' : '');
      el.innerHTML = p.map(k => `<span class="kt__w${KEY.test(k.w) ? ' is-key' : ''}" style="--d:${Math.max(0, k.t - t0)}ms">${esc(k.w)}</span>`).join(' ');
      kt.append(el);
      if (p[0].q) { sfx(S.pop, 0.22); setTimeout(() => burst(el, { n: 26, power: 0.9 }), 250); }
    }, Math.max(0, t0Of(p) - 90)));
    setTimeout(out, endMs + 1100);
  };
  const t0Of = p => p[0].t;
  const bed = g => SERIES && window.__bed.push({ at: at(), gain: g }); // الأنشودة: كاملة في المقدمة والخاتمة، خافتة تحت الراوي
  window.__ready = true;
  await new Promise(r => (window.__go = r)); // ينتظر المصوِّر ليبدأ الساعة
  T0.t = now();

  // ——— ١) الافتتاحية: سِراج يضيء ———
  // الأنشودة: مقطع من الملف الأصلي يوضع على الشريط كما هو، والمشهد يتبع كلماتها
  const nasheed = async (part, beats) => {
    const t0 = now(), len = part.to - part.from;
    window.__audio.push({ src: NS.audio, at: at(), gain: 1, from: part.from, len, fade: 0.6 });
    const schedule = (sec, f) => setTimeout(f, Math.max(0, t0 + sec * 1000 - now()));
    const rm = card.querySelector('.rm');
    lyrics(rm.querySelector('.rm-lyric'), part, schedule);
    for (const [sec, f] of beats) schedule(sec, () => f(rm));
    await sleep(len * 1000);
  };
  const box = (rm, on) => { rm.querySelector('.rm-box h1').textContent = NS.title; rm.querySelector('.rm-box p').textContent = NS.subtitle; rm.classList.toggle('is-box', on); };

  document.body.classList.add('is-open');
  if (SERIES) {
    // ——— الهوك (أول ٣–٥ ثوانٍ قبل المقدمة): سؤال الحكاية بصوت الشاهد وبخط ضخم فوق مشهدها ———
    // يُؤخذ من آخر سؤال في المشهد الأول (مثل: «هل تعرفون لماذا سُمّي الصدّيق؟»)، وإلا فسؤال وقفة العائلة نصًّا بلا صوت.
    {
      const c1 = v.scenes[0], words = story.scenes[0].text.split(/\s+/).filter(Boolean);
      let i = words.length - 1;
      if (/؟$/.test(words[i])) { while (i > 0 && !/[.!،]$/.test(words[i - 1])) i--; } else i = -1;
      const t0 = i >= 0 ? c1.words[i] : null;
      await stage.show(dir.scenes[Math.min(1, dir.scenes.length - 1)]);
      bed(0.3); sfx(S.lamp, 0.55); stage.flash();
      kt.classList.add('is-hook');
      if (t0 != null) {
        const from = Math.max(0, t0 - 120);
        window.__audio.push({ src: c1.src, at: at() + 250, gain: 1, from: from / 1000, len: (c1.ms - from) / 1000 + 0.15 });
        setTimeout(() => kinetic(words.slice(i).join(' '), c1.words.slice(i).map(x => x == null ? null : x - from), c1.ms - from - 300), 250);
        await sleep(250 + c1.ms - from + 1500);
      } else {
        kinetic(story.choice.question, null, 2600); await sleep(3600);
      }
      kt.classList.remove('is-hook'); sfx(S.cut, 0.4);
    }
    // افتتاحية السلسلة (نحو ١١ ثانية): صندوق العنوان ← سِراج يصعد ويضيء ← الهلال والمسجد ← اسم السلسلة
    const sb = (rm, h, p, on) => { rm.querySelector('.rm-box h1').textContent = h; rm.querySelector('.rm-box p').textContent = p; rm.classList.toggle('is-box', on); };
    bed(1); await showCard('ep__card--rm', ramadanScene({ plain: true }));
    const rm = card.querySelector('.rm');
    sfx(S.swoosh, 0.5); sb(rm, t.brand, seriesName, true);
    await sleep(2600); sfx(S.page, 0.45); sb(rm, t.brand, seriesName, false);
    await sleep(400); rm.classList.add('is-lamp'); sfx(S.cut, 0.4);
    await sleep(900); rm.classList.add('is-lit'); sfx(S.lamp, 0.5); burst(rm.querySelector('.rm-lamp'), { n: 44, power: 1.3 });
    await sleep(1400); rm.classList.add('is-moon'); sfx(S.drop, 0.45);
    await sleep(1300); rm.classList.add('is-mosque');
    for (let w = 0; w < 7; w++) setTimeout(() => sfx(w % 2 ? S.pop2 : S.pop, 0.32), w * 180); // طَرقة لكل نافذة تضيء
    await sleep(1500); burst(rm.querySelector('.rm-mosque'), { n: 30 });
    const ly = rm.querySelector('.rm-lyric'); ly.innerHTML = hop(seriesName + ' · ' + t.series_tag); sfx(S.page, 0.4);
    await sleep(2000); rm.classList.add('is-big'); sfx(S.twinkle, 0.5);
    await sleep(500); burst(rm.querySelector('.rm-lamp'), { n: 60, power: 1.6 });
    await sleep(1100);
  } else {
    await showCard('ep__card--rm', ramadanScene());
    await nasheed(NS.intro, [
      [0.1, rm => box(rm, true)],
      [3.3, rm => box(rm, false)],
      [3.65, rm => rm.classList.add('is-lamp')],
      [4.45, rm => { rm.classList.add('is-lit'); burst(rm.querySelector('.rm-lamp'), { n: 44, power: 1.3 }); }],
      [7.85, rm => rm.classList.add('is-moon')],
      [10.55, rm => rm.classList.add('is-mosque')],
      [13.3, rm => burst(rm.querySelector('.rm-mosque'), { n: 30, power: 1 })],
      [16.5, rm => rm.classList.add('is-big')],
      [17.4, rm => burst(rm.querySelector('.rm-lamp'), { n: 60, power: 1.6 })],
    ]);
  }

  // ——— ٢) عنوان الحلقة على أول مشهد ———
  window.__amb.push({ kind: 'wind', from: at(), to: null });
  bed(0.4); await stage.show(dir.scenes[0]);
  document.body.classList.remove('is-open'); document.body.classList.add('is-film');
  sfx(S.swoosh, 0.4);
  await showCard('ep__card--title', `<small>${esc((seriesName ? seriesName + ' · ' : '') + fill(t.ep, { n: AR(N) }))}</small>${who && SERIES ? `<h3>${esc(who)}</h3>` : ''}<h1>${hop(story.title)}</h1>
    <p>${esc(fill(t.told_by, { w: story.witness }))}</p>`);
  await sleep(700); burst(card.querySelector('h1'), { n: 28, power: 1.1 });
  await sleep(700); wit?.show(true); sfx(S.pop2, 0.35);
  await sleep(3200);
  await hideCard();

  // ——— ٣) المشاهد ———
  const scene = async n => {
    const spec = dir.scenes[n];
    if (n) { if (spec.set !== dir.scenes[n - 1].set) sfx(S.cut, 0.3); await stage.show(spec); }
    wit?.setMood(spec.mood);
    await sleep(n ? 700 : 300);
    const clip = v.scenes[n];
    if (SERIES) kinetic(story.scenes[n].text, clip.words, clip.ms);
    else { text.parentElement.classList.add('is-on'); renderText(text, story.scenes[n].text, clip.words, clip.ms); }
    clip.ayah?.forEach(ms => setTimeout(() => wit?.setMood('wonder'), ms));
    bed(0.12); await say(clip);
    await sleep(1700);
    text.parentElement.classList.remove('is-on');
    await sleep(500);
  };
  const after = story.choice?.after_scene ?? 99;
  for (let n = 0; n < story.scenes.length; n++) {
    await scene(n);
    if (n + 1 === after) await pause();
  }
  window.__amb.at(-1).to = at();

  // ——— ٤) وقفة العائلة ———
  async function pause() {
    const c = story.choice, right = c.options.find(o => o.correct);
    wit?.setMood('curious');
    await showCard('ep__card--pause', `<small>${esc(t.pause)}</small><h2>${esc(c.question)}</h2>
      <div class="pz__opts">${c.options.map(o => `<div class="pz__opt${o.correct ? ' is-right' : ''}">${esc(o.text)}</div>`).join('')}</div>
      <div class="pz__count"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="pz__ring" cx="50" cy="50" r="44"/></svg><b></b></div>
      <p class="pz__hint">${esc(t.pause_hint)}</p>`);
    sfx(S.swell, 0.3);
    await sleep(1100); sfx(S.pop, 0.4);
    await sleep(250); sfx(S.pop, 0.4);
    await sleep(300);
    await say(v.choice);
    card.classList.add('is-count'); bed(0.35);
    const b = card.querySelector('.pz__count b');
    for (let s = 12; s > 0; s--) { b.textContent = AR(s); if (SERIES ? s <= 3 : s === 3) sfx(S.riser, SERIES ? 0.3 : 0.22); await sleep(1000); }
    card.classList.remove('is-count'); card.classList.add('is-answer');
    sfx(S.win, 0.5); burst(card.querySelector('.is-right'), { n: 60, power: 1.6 });
    await sleep(500); burst(card.querySelector('.is-right'), { n: 30, power: 0.9 });
    stage.setState(dir.choice?.state || {}); stage.flash(); wit?.setMood('happy');
    await sleep(3800);
    await hideCard();
  }

  // ——— ٥) درس اليوم ———
  wit?.setMood('happy');
  await showCard('ep__card--lesson', `<small>${esc(t.lesson)}</small><h2 class="film__text"></h2>`);
  sfx(S.swoosh, 0.35);
  await sleep(600);
  bed(0.12); renderText(card.querySelector('h2'), story.lesson, v.lesson.words, v.lesson.ms);
  if (S.chalk) sfx(S.chalk, 0.12); // الطبشور يكتب الدرس، خافتًا تحت الصوت
  await say(v.lesson);
  burst(card.querySelector('h2'), { n: 36, power: 1.2 }); sfx(S.twinkle, 0.3);
  await sleep(2600);

  // ——— ٦) مهمة اليوم ———
  bed(0.45); sfx(S.pop2, 0.3);
  await showCard('ep__card--mission', `<small>${esc(t.mission)}</small><h2>${esc(t.mission_text)}</h2>`);
  await sleep(6500);

  // ——— ٧) المصادر (بلا نص الحديث المقتبس) ———
  const src = story.sources.map(s => `<li>${esc(s.replace(/:?\s*«[^»]*»/g, '').trim())}</li>`).join('');
  sfx(S.pop2, 0.25);
  await showCard('ep__card--src', `<small>${esc(t.sources)}</small><ul>${src}</ul>`);
  await sleep(6000);

  // ——— ٨) الخاتمة على الأنشودة: قطرة ← شجرة ← ثمرة، ثم رمز الجوال وصندوق العنوان ———
  wit?.show(false);
  if (SERIES) {
    // خاتمة السلسلة (نحو ١٣ ثانية): قطرة ← شجرة ← ثمرة ← رمز الجوال ← صندوق العنوان
    bed(1); await showCard('ep__card--rm ep__card--outro', ramadanScene({ plain: true }) + `<div class="end__qr"><img src="qr-${ID}.png" alt=""><p><b>${esc(t.next)}</b>${esc(t.phone)}</p></div>`);
    const rm = card.querySelector('.rm'); rm.classList.add('is-lamp', 'is-lit', 'is-moon', 'is-mosque', 'is-tree0');
    await sleep(1200); rm.classList.add('is-drop'); setTimeout(() => sfx(S.drop, 0.5), 950);
    await sleep(1050); rm.classList.add('is-tree'); sfx(S.cut, 0.35);
    await sleep(2100); rm.classList.add('is-fruit');
    for (let f = 0; f < 8; f++) setTimeout(() => sfx(f % 2 ? S.pop2 : S.pop, 0.28), f * 120);
    await sleep(1300); burst(rm.querySelector('.rm-crown'), { n: 50, power: 1.3 }); sfx(S.win, 0.4);
    await sleep(1000); card.classList.add('is-qr'); sfx(S.page, 0.4);
    await sleep(4200); card.classList.remove('is-qr');
    rm.querySelector('.rm-box h1').textContent = t.brand; rm.querySelector('.rm-box p').textContent = seriesName; rm.classList.add('is-box'); sfx(S.close, 0.5);
    burst(rm.querySelector('.rm-lamp'), { n: 50, power: 1.4 });
    await sleep(1800);
  } else {
    await showCard('ep__card--rm ep__card--outro', ramadanScene() + `<div class="end__qr"><img src="qr-${ID}.png" alt=""><p><b>${esc(t.next)}</b>${esc(t.phone)}</p></div>`);
    const rm0 = card.querySelector('.rm'); rm0.classList.add('is-lamp', 'is-lit', 'is-moon', 'is-mosque', 'is-tree0');
    await nasheed(NS.outro, [
      [47.5 - 44.3, rm => rm.classList.add('is-drop')],
      [48.55 - 44.3, rm => rm.classList.add('is-tree')],
      [50.7 - 44.3, rm => rm.classList.add('is-fruit')],
      [52.0 - 44.3, rm => burst(rm.querySelector('.rm-crown'), { n: 50, power: 1.3 })],
      [53.0 - 44.3, () => card.classList.add('is-qr')],
      [56.0 - 44.3, rm => burst(rm.querySelector('.rm-lamp'), { n: 50, power: 1.4 })],
      [57.2 - 44.3, rm => { card.classList.remove('is-qr'); box(rm, true); }],
      [59.0 - 44.3, () => document.body.classList.add('is-out')],
    ]);
  }
  document.body.classList.add('is-out');
  await sleep(300);
  window.__dur = at();
  window.__done = true;
}
main().catch(e => { window.__error = String(e && e.stack || e); });
