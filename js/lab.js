// نسخة تجريبية (12 ديسمبر 2026، طلب أ. طلال): الإحساس عند اللمس، أجواء صوتية لكل مكان وموسيقى هادئة،
// صوت سِراج يمدح الطفل، وسجلّ يرصد أين يتردد الطفل أو يتوقف ليراه وليّ الأمر.
// (12 ديسمبر، ملاحظاته): أُلغيت الموسيقى، ولا أصوات أجواء عند الشهود، وجولة تعليمات عند أول دخول.
import { store, content } from './core.js';
import { sfx } from './audio.js';

const PRESS = 'button, a[href], [role="button"], label, .vl-place';
const LOG_KEY = 'hikaya-siraj:lab-log', AMB_KEY = 'hikaya-siraj:lab-amb';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ———————— الصوت ———————— */
let ac, master, ambBus, noiseBuf, started = false;
function audio() {
  if (!store.state.sound) return null;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  if (!ac) {
    ac = new AC(); master = ac.createGain(); master.gain.value = 1; master.connect(ac.destination);
    ambBus = ac.createGain(); ambBus.gain.value = 0; ambBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6; } // ضجيج بني ناعم
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

// نقرة خشبية قصيرة، طبقتها تتغير كل مرة فلا تتكرر الرنّة نفسها
let lastTap = 0;
function tapSound(el) {
  const a = audio(); if (!a) return;
  const now = a.currentTime; if (now - lastTap < 0.05) return; lastTap = now;
  const big = el && el.matches('.vl-place, .btn, .dock__btn--big');
  const f = (big ? 180 : 420) * (0.85 + Math.random() * 0.35);
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f * 1.6, now); o.frequency.exponentialRampToValueAtTime(f, now + 0.04);
  g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(big ? 0.16 : 0.09, now + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, now + (big ? 0.16 : 0.08));
  o.connect(g).connect(master); o.start(now); o.stop(now + 0.2);
}

// ——— أجواء كل مكان: أصوات طبيعة مولّدة (بلا موسيقى) ———
const PLACES = {
  home: { wind: 0.55, birds: 0.3 },
  adhkar: { wind: 0.25, birds: 1 },
  games: { wind: 0.3, birds: 0.5 },
  salati: { water: 0.8 },
  hadith: { wind: 0.4 },
  house: { crickets: 0.8 }
};
const SILENT = new Set(['stories', 'quran', 'parents', 'kids', 'lab']); // لا شيء فوق الحكاية المروية ولا فوق القرآن
let amb = null;
// أ. طلال (12 ديسمبر): الموسيقى لم تعجبه؛ تبقى أصوات الطبيعة فقط
export const ambMode = () => { try { return localStorage.getItem(AMB_KEY) === 'off' ? 'off' : 'nature'; } catch { return 'nature'; } };
// لا أصوات أجواء عند الشهود: خزانة الشهود ولعبة «من الشاهد؟»
const quiet = route => SILENT.has(route) || route === 'house' || /^#\/games\/witness/.test(location.hash);

function stopAmb() {
  if (!amb) return;
  const a = ac, cur = amb; amb = null;
  ambBus.gain.cancelScheduledValues(a.currentTime);
  ambBus.gain.setTargetAtTime(0, a.currentTime, 0.4);
  setTimeout(() => cur.stop(), 1800);
}
function startAmb(route) {
  const a = audio(); if (!a || !started) return;
  const mode = ambMode(), p = PLACES[route];
  const key = route + location.hash;
  if (amb && amb.key === key && amb.mode === mode) return;
  if (amb && amb.route === route && amb.mode === mode && !quiet(route)) return;
  stopAmb();
  if (!p || mode === 'off' || quiet(route)) return;
  const nodes = [], timers = [];
  const bus = a.createGain(); bus.gain.value = 1; bus.connect(ambBus);
  const loopNoise = (type, freq, q, gain, lfo) => {
    const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain(); g.gain.value = gain;
    if (lfo) { const o = a.createOscillator(), og = a.createGain(); o.frequency.value = lfo; og.gain.value = gain * 0.7; o.connect(og).connect(g.gain); o.start(); nodes.push(o); }
    s.connect(f).connect(g).connect(bus); s.start(); nodes.push(s);
  };
  if (p.wind) loopNoise('lowpass', 420, 0.7, 0.05 * p.wind, 0.07);
  if (p.water) { loopNoise('bandpass', 900, 0.9, 0.05 * p.water, 0.9); loopNoise('highpass', 2400, 0.5, 0.012 * p.water, 1.7); }
  const chirp = (base, n) => { const t = a.currentTime; for (let i = 0; i < n; i++) { const o = a.createOscillator(), g = a.createGain(), s = t + i * 0.11; o.frequency.setValueAtTime(base, s); o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.3), s + 0.06); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.025, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.08); o.connect(g).connect(bus); o.start(s); o.stop(s + 0.1); } };
  if (p.birds) { const tick = () => { if (Math.random() < p.birds) chirp(2600 + Math.random() * 1400, 2 + (Math.random() * 3 | 0)); timers.push(setTimeout(tick, 2200 + Math.random() * 4200)); }; tick(); }
  if (p.crickets) { const tick = () => { const t = a.currentTime; for (let i = 0; i < 6; i++) { const o = a.createOscillator(), g = a.createGain(), s = t + i * 0.045; o.frequency.value = 4300; g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.012 * p.crickets, s + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.03); o.connect(g).connect(bus); o.start(s); o.stop(s + 0.04); } timers.push(setTimeout(tick, 700 + Math.random() * 900)); }; tick(); }
  ambBus.gain.cancelScheduledValues(a.currentTime);
  ambBus.gain.setTargetAtTime(1, a.currentTime, 1.2);
  amb = { route, key, mode, stop() { timers.forEach(clearTimeout); nodes.forEach(n => { try { n.stop(); } catch {} }); bus.disconnect(); } };
}

// ——— صوت سِراج يمدح (مسجّل)، ويخفض الأجواء وهو يتكلم ———
const PRAISE = ['assets/lab/praise1.mp3', 'assets/lab/praise2.mp3'];
let praiseAt = 0, praiseK = 0;
function praise() {
  if (!store.state.sound || Date.now() - praiseAt < 6000) return;
  praiseAt = Date.now();
  const el = new Audio(PRAISE[praiseK++ % PRAISE.length]); el.volume = 1;
  if (ac && amb) { ambBus.gain.setTargetAtTime(0.25, ac.currentTime, 0.1); el.onended = () => ambBus.gain.setTargetAtTime(1, ac.currentTime, 0.6); }
  el.play().catch(() => {});
}

/* ———————— سجلّ التجربة ———————— */
function readLog() { try { return JSON.parse(localStorage.getItem(LOG_KEY)) || []; } catch { return []; } }
function log(k, extra = {}) {
  const list = readLog(); list.push({ at: Date.now(), r: location.hash || '#/', k, ...extra });
  try { localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(-400))); } catch {}
}
export const labLog = { read: readLog, clear: () => { try { localStorage.removeItem(LOG_KEY); } catch {} } };

let enterAt = Date.now(), firstTap = null, lastAct = Date.now(), idleLogged = false, curHash = location.hash || '#/';
const watching = () => !/^#\/(stories\/|quran\/|salati\/(wudu|salah))/.test(location.hash); // مشاهدة الفيلم أو التلاوة ليست ترددًا
function onRoute() {
  const now = Date.now(), dur = now - enterAt;
  if (curHash) {
    log('leave', { r: curHash, ms: dur, taps: firstTap === null ? 0 : 1 });
    if (dur < 6000 && firstTap === null) log('quick', { r: curHash, ms: dur });
  }
  curHash = location.hash || '#/'; enterAt = now; firstTap = null; lastAct = now; idleLogged = false;
  log('enter');
}
setInterval(() => {
  if (document.hidden || !watching()) return;
  const quiet = Date.now() - lastAct;
  if (quiet > 10000 && !idleLogged) { idleLogged = true; log('idle', { ms: quiet, first: firstTap === null }); }
}, 2000);

/* ———————— البدء ———————— */
export function initLab() {
  document.addEventListener('pointerdown', e => {
    const now = Date.now();
    if (firstTap === null) { firstTap = now - enterAt; if (firstTap > 6000 && watching()) log('slow', { ms: firstTap }); }
    if (idleLogged) log('back', { ms: now - lastAct });
    lastAct = now; idleLogged = false;
    if (!started) { started = true; startAmb(document.body.dataset.route || 'home'); }
    const el = e.target.closest(PRESS);
    if (!el || el.disabled) return;
    if (navigator.vibrate && !reduce()) navigator.vibrate(el.matches('.vl-place, .btn') ? 14 : 8);
    tapSound(el);
  }, { passive: true, capture: true });

  // كل بداية صفحة: سجلّ، وأجواء المكان
  const PLACE_IDS = new Set(['stories', 'quran', 'games', 'adhkar', 'salati', 'hadith', 'house']);
  new MutationObserver(() => { const r = document.body.dataset.route; if (PLACE_IDS.has(r)) store.set({ lastPlace: { id: r, at: Date.now() } }); onRoute(); startAmb(document.body.dataset.route || 'home'); paintLabBtn(); })
    .observe(document.body, { attributes: true, attributeFilter: ['data-route'] });
  log('enter');

  // المديح عند النجاح، وتسجيل الخطأ (لا يُخسّر الطفل شيئًا: الألعاب تعطيه مساعدة)
  const ok = sfx.success.bind(sfx), bad = sfx.oops.bind(sfx);
  sfx.success = () => { ok(); praise(); log('win'); };
  sfx.oops = () => { bad(); log('oops'); };

  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else if (store.state.sound) ac.resume(); });
  document.getElementById('soundBtn')?.addEventListener('click', () => setTimeout(() => { if (!store.state.sound) stopAmb(); else startAmb(document.body.dataset.route || 'home'); }, 50));

  // زر الأجواء: طبيعة ← صامتة
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'lab-amb';
  const label = () => { btn.textContent = ambMode() === 'off' ? 'أصوات الطبيعة: مطفأة' : 'أصوات الطبيعة: تعمل'; };
  btn.addEventListener('click', () => {
    try { localStorage.setItem(AMB_KEY, ambMode() === 'off' ? 'nature' : 'off'); } catch {}
    label(); amb && stopAmb(); started = true; setTimeout(() => startAmb(document.body.dataset.route || 'home'), 60);
  });
  addEventListener('hashchange', () => setTimeout(() => startAmb(document.body.dataset.route || 'home'), 80));
  label(); document.body.append(btn);
  const help = document.createElement('button');
  help.type = 'button'; help.className = 'lab-help'; help.textContent = '؟';
  help.addEventListener('click', () => { location.hash = '#/'; setTimeout(() => tour(true), 300); });
  document.body.append(help);
  setTimeout(() => tour(false), 1400);
  paintLabBtn();
}

// رابط «سجلّ التجربة» في صفحة الأهالي
function paintLabBtn() {
  let a = document.querySelector('.lab-link');
  const on = document.body.dataset.route === 'parents';
  if (!on) { a?.remove(); return; }
  if (a) return;
  a = document.createElement('a'); a.className = 'lab-link'; a.href = '#/lab'; a.textContent = 'سجلّ التجربة: أين توقف طفلك؟';
  document.body.append(a);
}

/* ———————— جولة «كيف ألعب؟» عند أول دخول ———————— */
const TOUR_KEY = 'hikaya-siraj:lab-intro';
async function tour(force) {
  try { if (!force && localStorage.getItem(TOUR_KEY)) return; } catch {}
  if (document.querySelector('.lab-tour')) return;
  // ننتظر الوادي (وشاشة «من أنت؟» إن ظهرت)
  for (let i = 0; i < 40 && (!document.querySelector('.vl') || document.querySelector('.kp')); i++) await new Promise(r => setTimeout(r, 300));
  if (!document.querySelector('.vl')) return;
  const ui = await content('ui'), T = ui.lab;
  const wrap = document.createElement('div'); wrap.className = 'lab-tour';
  wrap.innerHTML = `<div class="lab-tour__hole"></div><i class="lab-tour__hand">👆</i><div class="lab-tour__card"><p></p><div><button type="button" class="lab-tour__skip"></button><button type="button" class="lab-tour__next"></button></div><span class="lab-tour__dots"></span></div>`;
  document.body.append(wrap);
  const hole = wrap.querySelector('.lab-tour__hole'), hand = wrap.querySelector('.lab-tour__hand'), card = wrap.querySelector('.lab-tour__card');
  wrap.querySelector('.lab-tour__skip').textContent = T.skip;
  let k = 0;
  const end = () => { try { localStorage.setItem(TOUR_KEY, '1'); } catch {} wrap.classList.add('is-out'); setTimeout(() => wrap.remove(), 400); };
  const show = async () => {
    const st = T.intro[k], el = st.sel && document.querySelector(st.sel);
    card.querySelector('p').textContent = st.t;
    wrap.querySelector('.lab-tour__next').textContent = k === T.intro.length - 1 ? T.start : T.next;
    wrap.querySelector('.lab-tour__dots').innerHTML = T.intro.map((_, i) => `<b class="${i === k ? 'on' : ''}"></b>`).join('');
    if (el) {
      el.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'center' });
      await new Promise(r => setTimeout(r, 450));
      const r = el.getBoundingClientRect(), pad = 10;
      const w = Math.min(r.width, innerWidth - 16) + pad * 2, h = Math.min(r.height, innerHeight * .5) + pad * 2;
      const x = Math.max(4, r.left + r.width / 2 - w / 2), y = Math.max(4, r.top + Math.min(r.height, innerHeight * .5) / 2 - h / 2);
      Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', opacity: 1 });
      hand.style.left = (x + w / 2) + 'px'; hand.style.top = (y + h - 14) + 'px'; hand.hidden = false;
      card.classList.toggle('is-top', y + h / 2 > innerHeight * .55);
    } else {
      Object.assign(hole.style, { left: '50%', top: '50%', width: '0px', height: '0px' });
      hand.hidden = true; card.classList.remove('is-top');
    }
  };
  wrap.querySelector('.lab-tour__next').addEventListener('click', () => { if (++k >= T.intro.length) end(); else show(); });
  wrap.querySelector('.lab-tour__skip').addEventListener('click', end);
  show();
}
