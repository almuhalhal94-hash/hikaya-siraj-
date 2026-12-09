// تفاعلات حيّة: كل لمسة لها ردّ — ضغطة تنكمش ثم ترتدّ بنابض (back-out)، وحلقة نور صغيرة في موضع اللمس.
// مأخوذة من مبادئ الحركة في talal-extra-skills (squash & stretch، back_out، elastic) ومطبّقة بـ Web Animations
// على خاصية scale المستقلة حتى لا تمسّ transform الذي تستعمله الأقسام.
import { reducedMotion, store } from './core.js';
import { ripple, flyStar, setKidStars } from './sky.js';

const PRESSABLE = 'button, a[href], [role="button"], .hm-tile, label';
const SPRING_LIN = 'linear(0, 0.36 8%, 0.9 18%, 1.08 28%, 1.1 34%, 1.04 46%, 0.99 60%, 1.005 75%, 1)'; // ارتداد مرن
const SPRING = CSS.supports('animation-timing-function', SPRING_LIN) ? SPRING_LIN : 'cubic-bezier(.34,1.56,.64,1)';

let last = { x: innerWidth / 2, y: innerHeight * 0.6 };

/** كل نجمة يكسبها الطفل تطير من موضع لمسته إلى سمائه، ثم تضيء هناك. */
function watchStars() {
  const set = store.set.bind(store);
  store.set = patch => {
    const before = store.state.stars | 0, res = set(patch), gain = (store.state.stars | 0) - before;
    if (gain > 0 && gain < 50) {
      const n = Math.min(gain, 3);
      for (let i = 0; i < n; i++) flyStar(last.x, last.y, { delay: i * 0.18, onLand: i === n - 1 ? () => setKidStars(store.state.stars) : null });
    }
    return res;
  };
}

/** سراج يلتفت نحو الإصبع، ويزداد نوره إذا اقتربت منه. */
function lean(x, y) {
  for (const s of document.querySelectorAll('.siraj')) {
    const b = s.getBoundingClientRect(); if (!b.width) continue;
    const dx = x - (b.left + b.width / 2), dy = y - (b.top + b.height / 2), d = Math.hypot(dx, dy);
    s.style.setProperty('--lean', `${Math.max(-7, Math.min(7, dx / 30)).toFixed(1)}deg`);
    s.classList.toggle('is-near', d < 160);
  }
  clearTimeout(lean.t);
  lean.t = setTimeout(() => document.querySelectorAll('.siraj').forEach(s => { s.style.setProperty('--lean', '0deg'); s.classList.remove('is-near'); }), 1800);
}

export function initAlive() {
  addEventListener('pointerdown', e => { last = { x: e.clientX, y: e.clientY }; }, { passive: true, capture: true });
  watchStars();
  if (reducedMotion()) return;
  let held = null, downAt = null, lt = 0;
  addEventListener('pointermove', e => { const n = performance.now(); if (n - lt > 60) { lt = n; lean(e.clientX, e.clientY); } }, { passive: true });
  addEventListener('pointerdown', e => lean(e.clientX, e.clientY), { passive: true });
  const release = () => {
    if (!held) return;
    const el = held; held = null;
    el.animate([{ scale: 0.93 }, { scale: 1 }], { duration: 520, easing: SPRING });
  };
  document.addEventListener('pointerdown', e => {
    downAt = { x: e.clientX, y: e.clientY };
    const el = e.target.closest(PRESSABLE);
    if (!el || el.disabled || el.closest('[data-no-press]')) return;
    held = el;
    el.animate([{ scale: 1 }, { scale: 0.93 }], { duration: 110, easing: 'cubic-bezier(.3,0,.6,1)', fill: 'forwards' });
  }, { passive: true });
  document.addEventListener('pointerup', e => {
    if (held && downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 12) {
      const col = getComputedStyle(held).getPropertyValue('--c').trim() || getComputedStyle(document.body).getPropertyValue('--gold').trim();
      ripple(e.clientX, e.clientY, col);
    }
    release();
  }, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
  // السحب في القوائم يلغي الضغطة حتى لا يبقى الزر منكمشًا
  document.addEventListener('pointermove', e => {
    if (held && downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 12) release();
  }, { passive: true });
}
