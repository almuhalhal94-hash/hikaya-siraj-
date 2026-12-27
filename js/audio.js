// مؤثرات صوتية خفيفة مولّدة بـ Web Audio: بلا موسيقى ولا إيقاع.
import { store, reducedMotion } from './core.js';

let ac, noiseBuf, hush = false;

function ctx() {
  if (hush || !store.state.sound) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac ||= new AC();
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function tone({ from, to = from, dur = 0.15, type = 'sine', gain = 0.12, delay = 0 }) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise({ from, to, dur = 0.5, gain = 0.08, q = 1.2, delay = 0 }) {
  const a = ctx(); if (!a) return;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime + delay;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noiseBuf;
  f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t); src.stop(t + dur + 0.02);
}

const vary = () => 0.85 + Math.random() * 0.35;

export const sfx = {
  // نقرة خشبية تتغيّر طبقتها كل مرة، فلا يتكرر الصوت نفسه
  tap() { const f = 400 * vary(); tone({ from: f * 1.6, to: f, dur: 0.08, gain: 0.1 }); },
  star() { tone({ from: 1500, to: 2300, dur: 0.28, gain: 0.07 }); noise({ from: 5000, to: 8000, dur: 0.22, gain: 0.025, q: 4 }); },
  glow() { tone({ from: 300, to: 620, dur: 0.4, gain: 0.07 }); },
  wind() { noise({ from: 300, to: 900, dur: 0.9, gain: 0.06 }); },
  door() { noise({ from: 220, to: 1400, dur: 0.55, gain: 0.07 }); tone({ from: 150, to: 90, dur: 0.16, type: 'triangle', gain: 0.1, delay: 0.02 }); },
  success() { tone({ from: 700, to: 1400, dur: 0.45, gain: 0.08 }); noise({ from: 4000, to: 9000, dur: 0.5, gain: 0.03, q: 3, delay: 0.1 }); },
  steps() { [0, 0.55, 0.95, 1.7, 2.2].forEach(d => { tone({ from: 95, to: 55, dur: 0.14, type: 'triangle', gain: 0.13, delay: d }); noise({ from: 500, to: 200, dur: 0.12, gain: 0.03, delay: d }); }); },
  creak() { noise({ from: 520, to: 260, dur: 0.7, gain: 0.07, q: 9 }); noise({ from: 300, to: 420, dur: 0.6, gain: 0.05, q: 9, delay: 0.8 }); },
  wave() { noise({ from: 180, to: 520, dur: 1.5, gain: 0.07, q: 0.8 }); noise({ from: 400, to: 160, dur: 1.4, gain: 0.05, q: 0.8, delay: 1.1 }); },
  bubble() { [0, 0.16, 0.3].forEach((d, i) => tone({ from: 320 + i * 90, to: 760 + i * 120, dur: 0.12, gain: 0.05, delay: d })); },
  step() { const f = 440 * vary(); tone({ from: f, to: f * 1.18, dur: 0.06, gain: 0.05 }); },
  flip() { noise({ from: 900, to: 2600, dur: 0.16, gain: 0.05, q: 2 }); tone({ from: 380, to: 560, dur: 0.1, type: 'triangle', gain: 0.06, delay: 0.03 }); },
  oops() { tone({ from: 330, to: 220, dur: 0.22, type: 'triangle', gain: 0.08 }); }
};

/** لعبة صامتة تمامًا (لا أصوات عند الشهود، طلب أ. طلال). */
export const hushSfx = on => { hush = on; };

/** اهتزاز خفيف في الأجهزة التي تدعمه (أندرويد؛ آيفون لا يتيحه للمواقع). */
export function buzz(pattern = 10) {
  if (navigator.vibrate && !reducedMotion()) try { navigator.vibrate(pattern); } catch { /* غير متاح */ }
}

// ——— أجواء الطبيعة في الألعاب: نسيم خفيف وعصافير متباعدة (بلا موسيقى ولا إيقاع) ———
let amb = null;
export function nature(on) {
  if (amb) { amb.stop(); amb = null; }
  const a = on && ctx(); if (!a) return;
  noise({ from: 400, to: 401, dur: 0.01, gain: 0.0002 }); // يجهّز noiseBuf
  const bus = a.createGain(); bus.gain.value = 0.0001; bus.gain.setTargetAtTime(1, a.currentTime, 1.2); bus.connect(a.destination);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noiseBuf; src.loop = true; f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = 0.012;
  src.connect(f).connect(g).connect(bus); src.start();
  let timer = 0;
  const bird = () => {
    if (!document.hidden && store.state.sound) {
      const base = 2500 + Math.random() * 1500, n = 2 + (Math.random() * 3 | 0);
      for (let i = 0; i < n; i++) {
        const o = a.createOscillator(), e = a.createGain(), t = a.currentTime + i * (0.09 + Math.random() * 0.05);
        o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.3), t + 0.06);
        e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.018, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        o.connect(e).connect(bus); o.start(t); o.stop(t + 0.1);
      }
    }
    timer = setTimeout(bird, 4000 + Math.random() * 7000);
  };
  timer = setTimeout(bird, 1500);
  const hide = () => { if (document.hidden) a.suspend(); else if (store.state.sound) a.resume(); };
  document.addEventListener('visibilitychange', hide);
  amb = {
    stop() {
      clearTimeout(timer); document.removeEventListener('visibilitychange', hide);
      bus.gain.cancelScheduledValues(a.currentTime); bus.gain.setTargetAtTime(0.0001, a.currentTime, 0.2);
      setTimeout(() => { try { src.stop(); } catch { /* توقف */ } bus.disconnect(); }, 900);
    }
  };
}

// ——— سِراج يمدح بصوته (تسجيلان يتناوبان، ولا يتقاربان) ———
let praiseAt = 0, praiseK = Math.random() * 2 | 0, praiseEl = null;
export function praise() {
  if (hush || !store.state.sound || Date.now() - praiseAt < 20000) return;
  praiseAt = Date.now();
  praiseEl = new Audio(`assets/praise/${(praiseK++ % 2) + 1}.mp3`);
  praiseEl.play().catch(() => {});
}
export const stopPraise = () => { if (praiseEl) { praiseEl.pause(); praiseEl = null; } };

export function setSound(on) {
  store.set({ sound: on });
  if (!on) { nature(false); stopPraise(); }
  if (on) sfx.tap();
}
