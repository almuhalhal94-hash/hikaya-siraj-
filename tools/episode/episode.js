// حلقة التلفزيون: تعرض حكاية واحدة بمقاس 1920×1080 كحلقة كاملة:
// افتتاحية سِراج ← عنوان الحلقة ← المشاهد بصوت الشاهد ← وقفة العائلة (سؤال الاختيار مع عدّ) ← بقية المشاهد
// ← درس اليوم ← مهمة اليوم ← المصادر ← الخاتمة مع رمز QR للجوال.
// الوقت كله افتراضي (يقدّمه tools/episode_render.js إطارًا إطارًا)، والصوت يُركَّب بعدها من window.__audio.
// لا يُكتب هنا محتوى: النصوص من content/ (stories، scenes، voice، ui.episode).
import { Stage } from '../../js/film/engine.js';
import { createWitness } from '../../js/film/witness.js';
import { SIRAJ_SVG } from '../../js/siraj.js';

const q = new URLSearchParams(location.search);
const ID = q.get('id') || 'ghar-thawr', N = +(q.get('n') || 1);
const ROOT = '../../';
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = () => performance.now();
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const J = n => fetch(ROOT + 'content/' + n + '.json').then(r => r.json());

window.__audio = []; // {src, at, gain}
window.__amb = [];   // {kind, from, to}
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
  const [stories, scenes, voice, ui] = await Promise.all(['stories', 'scenes', 'voice', 'ui'].map(J));
  const story = stories.stories.find(s => s.id === ID), dir = scenes[ID] || scenes.stories?.[ID], v = voice[ID];
  const t = ui.episode;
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
    speaking = { clip, t0: now() }; wit?.talking(true);
    await sleep(clip.ms);
    speaking = null; wit?.talking(false);
  };

  window.__ready = true;
  await new Promise(r => (window.__go = r)); // ينتظر المصوِّر ليبدأ الساعة
  T0.t = now();

  // ——— ١) الافتتاحية: سِراج يضيء ———
  document.body.classList.add('is-open');
  await showCard('ep__card--open', `<div class="op__halo"></div><div class="op__lamp">${SIRAJ_SVG}</div>
    <h1>${esc(t.brand)}</h1><p>${esc(t.tagline)}</p>`);
  await sleep(900); sfx('earshot/pro_shimmer_m2.ogg', 0.5); card.classList.add('is-lit');
  await sleep(5600);

  // ——— ٢) عنوان الحلقة على أول مشهد ———
  window.__amb.push({ kind: 'wind', from: at(), to: null });
  await stage.show(dir.scenes[0]);
  document.body.classList.remove('is-open'); document.body.classList.add('is-film');
  await showCard('ep__card--title', `<small>${esc(fill(t.ep, { n: AR(N) }))}</small><h1>${esc(story.title)}</h1>
    <p>${esc(fill(t.told_by, { w: story.witness }))}</p>`);
  sfx('earshot/reverse_swell_breath.ogg', 0.35);
  await sleep(1400); wit?.show(true);
  await sleep(3200);
  await hideCard();

  // ——— ٣) المشاهد ———
  const scene = async n => {
    const spec = dir.scenes[n];
    if (n) await stage.show(spec);
    wit?.setMood(spec.mood);
    await sleep(n ? 700 : 300);
    const clip = v.scenes[n];
    text.parentElement.classList.add('is-on');
    renderText(text, story.scenes[n].text, clip.words, clip.ms);
    clip.ayah?.forEach(ms => setTimeout(() => wit?.setMood('wonder'), ms));
    await say(clip);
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
    sfx('earshot/reverse_swell_breath.ogg', 0.3);
    await sleep(700);
    await say(v.choice);
    card.classList.add('is-count');
    const b = card.querySelector('.pz__count b');
    for (let s = 12; s > 0; s--) { b.textContent = AR(s); await sleep(1000); }
    card.classList.remove('is-count'); card.classList.add('is-answer');
    sfx('openverse/sparkle/sparkling-star-01-wav-e464d1.mp3', 0.45);
    stage.setState(dir.choice?.state || {}); stage.flash(); wit?.setMood('happy');
    await sleep(3800);
    await hideCard();
  }

  // ——— ٥) درس اليوم ———
  wit?.setMood('happy');
  await showCard('ep__card--lesson', `<small>${esc(t.lesson)}</small><h2 class="film__text"></h2>`);
  sfx('earshot/pro_shimmer_m1.ogg', 0.35);
  await sleep(600);
  renderText(card.querySelector('h2'), story.lesson, v.lesson.words, v.lesson.ms);
  await say(v.lesson);
  await sleep(2600);

  // ——— ٦) مهمة اليوم ———
  await showCard('ep__card--mission', `<small>${esc(t.mission)}</small><h2>${esc(t.mission_text)}</h2>`);
  await sleep(6500);

  // ——— ٧) المصادر (بلا نص الحديث المقتبس) ———
  const src = story.sources.map(s => `<li>${esc(s.replace(/:?\s*«[^»]*»/g, '').trim())}</li>`).join('');
  await showCard('ep__card--src', `<small>${esc(t.sources)}</small><ul>${src}</ul>`);
  await sleep(6000);

  // ——— ٨) الخاتمة ———
  wit?.show(false);
  await showCard('ep__card--end', `<div class="end__lamp">${SIRAJ_SVG}</div><h2>${esc(t.next)}</h2>
    <div class="end__qr"><img src="qr-${ID}.png" alt=""><p>${esc(t.phone)}</p></div>`);
  card.classList.add('is-lit');
  sfx('earshot/pro_shimmer_m0.ogg', 0.35);
  await sleep(7000);
  document.body.classList.add('is-out');
  await sleep(1500);
  window.__dur = at();
  window.__done = true;
}
main().catch(e => { window.__error = String(e && e.stack || e); });
