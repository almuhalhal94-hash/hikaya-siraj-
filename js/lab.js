// نسخة تجريبية (12 ديسمبر 2026، طلب أ. طلال): الإحساس عند اللمس، أجواء صوتية لكل مكان وموسيقى هادئة،
// صوت سِراج يمدح الطفل، وسجلّ يرصد أين يتردد الطفل أو يتوقف ليراه وليّ الأمر.
// تنبيه: الموسيقى تخالف قاعدة المشروع «لا موسيقى»؛ أُضيفت في هذه النسخة التجريبية وحدها بطلبه الصريح.
import { store } from './core.js';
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

// ——— أجواء كل مكان: أصوات طبيعة مولّدة، وفوقها موسيقى هادئة إن اختيرت ———
const PLACES = {
  home: { wind: 0.55, birds: 0.3, chord: [[261.6, 329.6, 392], [220, 261.6, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6]] },
  adhkar: { wind: 0.25, birds: 1, chord: [[293.7, 370, 440], [246.9, 293.7, 370], [220, 277.2, 329.6], [196, 246.9, 293.7]] },
  games: { wind: 0.3, birds: 0.5, chord: [[349.2, 440, 523.3], [293.7, 349.2, 440], [261.6, 329.6, 392], [233.1, 293.7, 349.2]] },
  salati: { water: 0.8, chord: [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 207.7, 246.9]] },
  hadith: { wind: 0.4, chord: [[196, 246.9, 293.7], [164.8, 196, 246.9], [174.6, 220, 261.6], [146.8, 185, 220]] },
  house: { crickets: 0.8, chord: [[329.6, 415.3, 493.9], [277.2, 329.6, 415.3], [246.9, 311.1, 370], [220, 277.2, 329.6]] }
};
const SILENT = new Set(['stories', 'quran', 'parents', 'kids', 'lab']); // لا شيء فوق الحكاية المروية ولا فوق القرآن
let amb = null;
export const ambMode = () => { try { return localStorage.getItem(AMB_KEY) || 'music'; } catch { return 'music'; } };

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
  if (amb && amb.route === route && amb.mode === mode) return;
  stopAmb();
  if (!p || mode === 'off' || SILENT.has(route)) return;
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
  if (mode === 'music') { // وسادة هادئة: ثلاث نغمات جيبية بطيئة، تتبدل كل ٧ ثوانٍ، بلا إيقاع
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200; lp.connect(bus);
    let k = 0;
    const play = () => {
      const t = a.currentTime;
      p.chord[k++ % p.chord.length].forEach((fr, i) => {
        const o = a.createOscillator(), g = a.createGain(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = fr / (i ? 1 : 2);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.022, t + 2.5); g.gain.setValueAtTime(0.022, t + 5.5); g.gain.linearRampToValueAtTime(0.0001, t + 8.5);
        o.connect(g).connect(lp); o.start(t); o.stop(t + 8.6);
      });
      timers.push(setTimeout(play, 7000));
    };
    play();
  }
  ambBus.gain.cancelScheduledValues(a.currentTime);
  ambBus.gain.setTargetAtTime(1, a.currentTime, 1.2);
  amb = { route, mode, stop() { timers.forEach(clearTimeout); nodes.forEach(n => { try { n.stop(); } catch {} }); bus.disconnect(); } };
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
  new MutationObserver(() => { onRoute(); startAmb(document.body.dataset.route || 'home'); paintLabBtn(); })
    .observe(document.body, { attributes: true, attributeFilter: ['data-route'] });
  log('enter');

  // المديح عند النجاح، وتسجيل الخطأ (لا يُخسّر الطفل شيئًا: الألعاب تعطيه مساعدة)
  const ok = sfx.success.bind(sfx), bad = sfx.oops.bind(sfx);
  sfx.success = () => { ok(); praise(); log('win'); };
  sfx.oops = () => { bad(); log('oops'); };

  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else if (store.state.sound) ac.resume(); });
  document.getElementById('soundBtn')?.addEventListener('click', () => setTimeout(() => { if (!store.state.sound) stopAmb(); else startAmb(document.body.dataset.route || 'home'); }, 50));

  // زر الأجواء: طبيعة + موسيقى ← طبيعة فقط ← صامت
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'lab-amb';
  const label = () => { const m = ambMode(); btn.textContent = m === 'music' ? 'الأجواء: طبيعة وموسيقى' : m === 'nature' ? 'الأجواء: طبيعة فقط' : 'الأجواء: صامتة'; };
  btn.addEventListener('click', () => {
    const order = ['music', 'nature', 'off'], next = order[(order.indexOf(ambMode()) + 1) % 3];
    try { localStorage.setItem(AMB_KEY, next); } catch {}
    label(); amb && stopAmb(); started = true; setTimeout(() => startAmb(document.body.dataset.route || 'home'), 60);
  });
  label(); document.body.append(btn);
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
