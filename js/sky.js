// السماء الحية (نجوم تتلألأ وشهب) + جزيئات الاحتفال.
import { reducedMotion } from './core.js';

const TAU = Math.PI * 2;
const STAR_COLORS = ['#ffffff', '#fff4cf', '#ffe9a8', '#bfeee8'];

let kid = []; // نجوم الطفل الذهبية: واحدة لكل نجمة جمعها (حتى ٦٠)
/** يضيء في السماء نجومًا ذهبية بعدد نجوم الطفل. */
export function setKidStars(n) {
  const m = Math.min(Math.max(n | 0, 0), 60);
  kid = Array.from({ length: m }, (_, i) => {
    const a = i * 2.39996, r = 0.12 + 0.36 * Math.sqrt((i + 0.5) / 60);
    return { x: 0.5 + Math.cos(a) * r * 1.1, y: 0.3 + Math.sin(a) * r * 0.62, d: 0.9, r: 2 + (i % 3) * 0.35, p: i * 1.7, s: 0.8 + (i % 5) * 0.2, col: '#ffd77a' };
  });
}

export function initSky(canvas) {
  const c = canvas.getContext('2d');
  const still = reducedMotion();
  let w = 0, h = 0, stars = [], shoot = null, nextShoot = 3500;
  let px = 0, py = 0, tx = 0, ty = 0, lastPx = 0, lastPy = 0;
  const root = document.documentElement.style, fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  function seed() {
    stars = Array.from({ length: 190 }, () => {
      const d = Math.random();
      return {
        x: Math.random(), y: Math.pow(Math.random(), 1.3) * 0.9, d,
        r: 0.4 + d * d * 1.7, p: Math.random() * TAU, s: 0.5 + Math.random() * 1.6,
        col: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)]
      };
    });
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (still) draw(0);
  }

  function draw(t) {
    c.clearRect(0, 0, w, h);
    px += (tx - px) * 0.04; py += (ty - py) * 0.04;
    if (fine && (Math.abs(px - lastPx) > 0.002 || Math.abs(py - lastPy) > 0.002)) { // عمق المؤشر للقمر والأرض
      lastPx = px; lastPy = py;
      root.setProperty('--px', px.toFixed(3)); root.setProperty('--py', py.toFixed(3));
    }
    const n = w < 600 ? 120 : stars.length, m = n + kid.length;
    for (let i = 0; i < m; i++) {
      const s = i < n ? stars[i] : kid[i - n];
      const a = still ? 0.8 : 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 0.001 * s.s + s.p));
      const x = s.x * w + px * s.d * 22, y = s.y * h + py * s.d * 14;
      c.globalAlpha = a; c.fillStyle = s.col;
      c.beginPath(); c.arc(x, y, s.r, 0, TAU); c.fill();
      if (s.r > 1.5) { // هالة ناعمة للنجوم الكبيرة (لا خطوط متقاطعة)
        c.globalAlpha = a * 0.22; c.beginPath(); c.arc(x, y, s.r * 2.6, 0, TAU); c.fill();
      }
    }
    if (shoot) {
      const q = (t - shoot.t0) / shoot.dur;
      if (q >= 1) shoot = null;
      else {
        const x = shoot.x + shoot.vx * q, y = shoot.y + shoot.vy * q;
        const g = c.createLinearGradient(x, y, x - shoot.vx * 0.22, y - shoot.vy * 0.22);
        g.addColorStop(0, 'rgba(255,244,207,.95)'); g.addColorStop(1, 'rgba(255,244,207,0)');
        c.globalAlpha = Math.sin(q * Math.PI); c.strokeStyle = g; c.lineWidth = 2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x, y); c.lineTo(x - shoot.vx * 0.22, y - shoot.vy * 0.22); c.stroke();
      }
    } else if (t > nextShoot) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      shoot = { t0: t, dur: 900, x: w * (0.5 - dir * (0.1 + Math.random() * 0.35)), y: h * (0.05 + Math.random() * 0.25), vx: dir * w * 0.45, vy: h * 0.22 };
      nextShoot = t + 5000 + Math.random() * 7000;
    }
    drawMotes(c, t, w, h);
    c.globalAlpha = 1;
  }

  function loop(t) { draw(t); if (!document.hidden) requestAnimationFrame(loop); }

  seed(); resize();
  window.addEventListener('resize', resize);
  if (!still) {
    window.addEventListener('pointermove', e => { tx = e.clientX / w - 0.5; ty = e.clientY / h - 0.5; touch.x = e.clientX; touch.y = e.clientY; touch.t = performance.now(); }, { passive: true });
    window.addEventListener('pointerdown', e => { touch.x = e.clientX; touch.y = e.clientY; touch.t = performance.now(); touch.kick = 1; }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) requestAnimationFrame(loop); });
    requestAnimationFrame(loop);
  }
}

// ——— ذرّات القسم: لكل قسم حركة حيّة تخصّه، تبتعد عن إصبع الطفل ———
// الحركة من ضجيج ناعم (لا عشوائية مرتعشة)، والعدد قليل ليبقى الجوال سلسًا.
const MOTES = {
  quran:  { n: 26, vy: -0.22, vx: 0,     r: [1.2, 2.6], blink: 0,   cols: ['#8ff0d2', '#effff8'] }, // نور يصعد
  adhkar: { n: 22, vy: -0.08, vx: 0.18,  r: [1, 2.4],   blink: 0,   cols: ['#ffc38a', '#fff1e4'] }, // غبار الشروق
  games:  { n: 16, vy: 0,     vx: 0,     r: [1.6, 3],   blink: 1,   cols: ['#ffd25e', '#c8ff9e'] }, // يراعات تومض
  salati: { n: 18, vy: 0.12,  vx: 0,     r: [1, 2.2],   blink: 0,   cols: ['#b5dcff', '#f1f8ff'] }, // نور ينزل بهدوء
  hadith: { n: 20, vy: -0.05, vx: -0.1,  r: [1, 2.2],   blink: 0,   cols: ['#f4c46a', '#fff6e6'] }, // ذرّات ذهب
  house:  { n: 18, vy: -0.06, vx: 0,     r: [1.2, 2.6], blink: 0.6, cols: ['#d2c0ff', '#f6f1ff'] }  // بريق بنفسجي
};
const touch = { x: -999, y: -999, t: -1e5, kick: 0 };
let motes = [], moteRoute = '';
const noise = (x, s) => Math.sin(x * 1.3 + s) * 0.6 + Math.sin(x * 0.7 + s * 2.1) * 0.4; // ضجيج ناعم رخيص

function drawMotes(c, t, w, h) {
  const route = document.body.dataset.route || '', cfg = MOTES[route];
  if (route !== moteRoute) {
    moteRoute = route;
    motes = cfg ? Array.from({ length: cfg.n }, (_, i) => ({
      x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, s: i * 7.13,
      r: cfg.r[0] + Math.random() * (cfg.r[1] - cfg.r[0]), col: cfg.cols[i % cfg.cols.length], born: t + i * 60
    })) : [];
  }
  if (!cfg) return;
  const near = t - touch.t < 1600, kick = touch.kick; touch.kick = 0;
  for (const m of motes) {
    const k = t * 0.00035;
    let ax = cfg.vx + noise(k + m.s, m.s) * 0.25, ay = cfg.vy + noise(k * 1.2 + m.s * 1.7, m.s + 3) * 0.2;
    if (near) { // تبتعد عن الإصبع بلطف، وتنفر عند اللمس
      const dx = m.x - touch.x, dy = m.y - touch.y, d2 = dx * dx + dy * dy;
      if (d2 < 14000) { const f = (kick ? 5 : 0.6) * (1 - d2 / 14000) / Math.sqrt(d2 + 1); ax += dx * f; ay += dy * f; }
    }
    m.vx += (ax - m.vx) * 0.05; m.vy += (ay - m.vy) * 0.05;
    m.x += m.vx; m.y += m.vy;
    if (m.y < -10) m.y = h + 10; else if (m.y > h + 10) m.y = -10;
    if (m.x < -10) m.x = w + 10; else if (m.x > w + 10) m.x = -10;
    const fade = Math.min(1, Math.max(0, (t - m.born) / 900));
    const a = fade * (cfg.blink ? Math.max(0, Math.sin(t * 0.0012 * (1 + cfg.blink) + m.s)) : 0.55 + 0.35 * Math.sin(t * 0.0015 + m.s));
    c.fillStyle = m.col;
    c.globalAlpha = a * 0.25; c.beginPath(); c.arc(m.x, m.y, m.r * 3, 0, TAU); c.fill();
    c.globalAlpha = a * 0.9; c.beginPath(); c.arc(m.x, m.y, m.r, 0, TAU); c.fill();
  }
}

// ——— جزيئات الاحتفال: نجوم صغيرة تتطاير من نقطة ———
let fx, fc, parts = [], running = false;

function fxResize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  fx.width = window.innerWidth * dpr; fx.height = window.innerHeight * dpr;
  fc.setTransform(dpr, 0, 0, dpr, 0, 0);
}

export function initFx(canvas) {
  fx = canvas; fc = canvas.getContext('2d');
  fxResize(); window.addEventListener('resize', fxResize);
}

function starPath(x, y, r, rot) {
  fc.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 ? r * 0.38 : r, a = rot + i * Math.PI / 4;
    fc.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  fc.closePath();
}

let rings = [], fliers = [];
/** نجمة تطير في قوس من موضع اللمس إلى سماء نجوم الطفل، وتهبط بنابض ثم تنفجر بريقًا صغيرًا. */
export function flyStar(x, y, { delay = 0, onLand } = {}) {
  if (!fx || reducedMotion()) { onLand?.(); return; }
  const w = window.innerWidth, h = window.innerHeight;
  const tx = w * (0.35 + Math.random() * 0.3), ty = h * (0.1 + Math.random() * 0.12);
  fliers.push({ x0: x, y0: y, tx, ty, cx: (x + tx) / 2 + (x < w / 2 ? -1 : 1) * w * 0.25, cy: Math.min(y, ty) - h * 0.05, t: -delay, onLand });
  if (!running) { running = true; requestAnimationFrame(fxLoop); }
}
/** حلقة نور صغيرة تتسع وتخبو في موضع اللمس. */
export function ripple(x, y, col = '#ffd77a') {
  if (!fx || reducedMotion()) return;
  rings.push({ x, y, col, life: 1 });
  if (!running) { running = true; requestAnimationFrame(fxLoop); }
}

function fxLoop() {
  fc.clearRect(0, 0, window.innerWidth, window.innerHeight);
  rings = rings.filter(r => r.life > 0);
  for (const r of rings) {
    r.life -= 0.045; const q = 1 - r.life, e = 1 - Math.pow(1 - q, 3);
    fc.globalAlpha = Math.max(r.life, 0) * 0.7; fc.strokeStyle = r.col; fc.lineWidth = 2.5 * r.life + 0.5;
    fc.beginPath(); fc.arc(r.x, r.y, 6 + e * 34, 0, TAU); fc.stroke();
  }
  fliers = fliers.filter(f => f.t < 1);
  for (const f of fliers) {
    f.t += 1 / 54; if (f.t < 0) continue;
    const q = Math.min(f.t, 1), e = q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2; // ease-in-out
    const u = 1 - e, x = u * u * f.x0 + 2 * u * e * f.cx + e * e * f.tx, y = u * u * f.y0 + 2 * u * e * f.cy + e * e * f.ty;
    const r = 7 + Math.sin(q * Math.PI) * 9;
    fc.globalAlpha = 0.35; fc.fillStyle = '#fff4cf'; fc.beginPath(); fc.arc(x, y, r * 1.8, 0, TAU); fc.fill();
    fc.globalAlpha = 1; fc.fillStyle = '#ffd77a'; starPath(x, y, r, q * 6); fc.fill();
    if (Math.random() < 0.6) parts.push({ x, y, vx: (Math.random() - .5) * 1.2, vy: (Math.random() - .5) * 1.2, r: 1.5 + Math.random() * 2, rot: 0, spin: .1, life: .7, fade: .03, col: '#fff4cf' });
    if (f.t >= 1) {
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; parts.push({ x, y, vx: Math.cos(a) * 2.6, vy: Math.sin(a) * 2.6 - .6, r: 2.5 + Math.random() * 2.5, rot: a, spin: .2, life: 1, fade: .03, col: i % 2 ? '#ffd77a' : '#fff4cf' }); }
      rings.push({ x, y, col: '#ffd77a', life: 1 });
      f.onLand?.();
    }
  }
  parts = parts.filter(p => p.life > 0);
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.vx *= 0.985; p.rot += p.spin; p.life -= p.fade;
    fc.globalAlpha = Math.max(p.life, 0); fc.fillStyle = p.col;
    starPath(p.x, p.y, p.r, p.rot); fc.fill();
  }
  fc.globalAlpha = 1;
  if (parts.length || rings.length || fliers.length) requestAnimationFrame(fxLoop);
  else { running = false; fc.clearRect(0, 0, window.innerWidth, window.innerHeight); }
}

/** يطلق نجومًا من نقطة على الشاشة، أو من مركز عنصر. */
export function sparkle(target, { count = 16, power = 4, colors = ['#ffd77a', '#fff4cf', '#5fd6c8'] } = {}) {
  if (!fx || reducedMotion()) return;
  let x, y;
  if (target instanceof Element) {
    const b = target.getBoundingClientRect(); x = b.left + b.width / 2; y = b.top + b.height / 2;
  } else ({ x, y } = target);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, v = power * (0.4 + Math.random());
    parts.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2, r: 3 + Math.random() * 5,
      rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 0.3, life: 1, fade: 0.012 + Math.random() * 0.014,
      col: colors[i % colors.length]
    });
  }
  if (!running) { running = true; requestAnimationFrame(fxLoop); }
}
