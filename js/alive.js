// تفاعلات حيّة: كل لمسة لها ردّ — ضغطة تنكمش ثم ترتدّ بنابض (back-out)، وحلقة نور صغيرة في موضع اللمس.
// مأخوذة من مبادئ الحركة في talal-extra-skills (squash & stretch، back_out، elastic) ومطبّقة بـ Web Animations
// على خاصية scale المستقلة حتى لا تمسّ transform الذي تستعمله الأقسام.
import { reducedMotion } from './core.js';
import { ripple } from './sky.js';

const PRESSABLE = 'button, a[href], [role="button"], .hm-tile, label';
const SPRING_LIN = 'linear(0, 0.36 8%, 0.9 18%, 1.08 28%, 1.1 34%, 1.04 46%, 0.99 60%, 1.005 75%, 1)'; // ارتداد مرن
const SPRING = CSS.supports('animation-timing-function', SPRING_LIN) ? SPRING_LIN : 'cubic-bezier(.34,1.56,.64,1)';

export function initAlive() {
  if (reducedMotion()) return;
  let held = null, downAt = null;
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
