// نقطة البداية: الموجّه (hash router)، الانتقالات بين الصفحات، وشريط الأعلى.
import { store, kids, content, dayPart, dayKey, wait, reducedMotion, touchDay } from './core.js';
import { signSvg } from './kids-art.js';
import { pickKid } from './kids-pick.js';
import { record as recordJourney } from './journey.js';
import { initSky, initFx, setKidStars, sparkle } from './sky.js';
import { initAlive } from './alive.js';
import { SIRAJ_SVG } from './siraj.js';
import { sfx, setSound } from './audio.js';
import home from './views/home.js';

// كل قسم يُسجَّل هنا عند بنائه؛ ما لم يُبنَ بعد يعرض صفحة «قريبًا».
// كل قسم يُحمَّل عند فتحه فقط (الرئيسية جاهزة مسبقًا) فيفتح الموقع أسرع على الجوال.
const lazy = f => () => import(f).then(m => m.default);
const routes = {
  '': async () => home, stories: lazy('./views/stories.js'), quran: lazy('./views/quran.js'), hadith: lazy('./views/hadith.js'),
  salati: lazy('./views/salati.js'), games: lazy('./views/games.js'), adhkar: lazy('./views/adhkar.js'), house: lazy('./views/house.js'),
  parents: lazy('./views/parents.js'), kids: lazy('./views/kids.js')
};

const view = document.getElementById('view');
const soundBtn = document.getElementById('soundBtn');
const nameChip = document.getElementById('nameChip');
// دعوة التثبيت يحفظها المتصفح هنا لتستعملها صفحة الأهالي بزرّها.
const install = { event: null, installed: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); install.event = e; });
addEventListener('appinstalled', () => { install.installed = true; install.event = null; });
let ctx, cleanup, rendering = Promise.resolve();

/** لون الطفل الحالي: يتوهّج به سِراج وشريط الأعلى، وعلامته بجانب اسمه. */
function refreshChip() {
  const k = kids.current, root = document.documentElement.style;
  root.setProperty('--kid', k.color); root.setProperty('--sj-glow', k.color);
  nameChip.hidden = !store.state.name && kids.list.length < 2;
  nameChip.innerHTML = signSvg(k.sign, k.color);
  nameChip.append(store.state.name || '');
}

function refreshSound() {
  const on = store.state.sound;
  soundBtn.setAttribute('aria-pressed', on);
  soundBtn.setAttribute('aria-label', on ? ctx.ui.common.sound_on : ctx.ui.common.sound_off);
}

async function render() {
  const [name, ...args] = location.hash.replace(/^#\/?/, '').split('/');
  const load = (routes[name] || routes[''])(); // يبدأ التحميل مع حركة الخروج
  document.body.dataset.route = routes[name] ? name || 'home' : 'home';
  view.classList.add('is-leaving');
  const [mount] = await Promise.all([load, wait(reducedMotion() ? 0 : 140)]);
  if (cleanup) cleanup();
  view.textContent = '';
  window.scrollTo(0, 0);
  setKidStars(store.state.stars);
  recordJourney();
  cleanup = await mount(view, { ...ctx, args });
  view.classList.remove('is-leaving');
}

const queueRender = () => (rendering = rendering.then(render).catch(console.error));

/**
 * لغة الحركة الموحّدة: الصفحة الجديدة تكبر من العنصر الملموس نفسه حتى تملأ الشاشة،
 * والصفحة القديمة تبقى صورةً تحتها حتى يكتمل الانتقال (لا وميض ولا صفحة فارغة).
 * opts.img: غلاف الحكاية، يذوب في المشهد الحي وهو يكبر.
 * opts.story: أول حكاية في اليوم يفتحها سِراج بنفسه (يطير إليها ونوره يكشفها)، وما بعدها بالتكبير.
 */
async function go(hash, origin, opts = {}) {
  if (location.hash === hash || (hash === '#/' && !location.hash)) return;
  if (!origin || reducedMotion()) { location.hash = hash; return; }
  const b = origin.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  const r = parseFloat(getComputedStyle(origin).borderTopLeftRadius) || 22;
  const lantern = opts.story && store.state.lampDay !== dayKey();
  if (lantern) { store.set({ lampDay: dayKey() }); await lanternFly(b); }

  // صورة ثابتة من الصفحة القديمة تبقى تحت الجديدة أثناء الانتقال
  const ghost = view.cloneNode(true);
  ghost.removeAttribute('id'); ghost.className = 'ghost-view'; ghost.setAttribute('aria-hidden', 'true');
  ghost.style.top = `${view.getBoundingClientRect().top}px`;
  document.body.append(ghost);
  let cover;
  if (opts.img && !lantern) {
    cover = new Image(); cover.alt = ''; cover.className = 'warp-cover'; cover.src = opts.img;
    Object.assign(cover.style, { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`, borderRadius: `${r}px` });
    document.body.append(cover);
  }
  view.classList.add('is-warping');
  location.hash = hash;
  await wait(30);
  await rendering;
  const target = view.querySelector('.film') || view;
  const t = target.getBoundingClientRect();
  target.style.clipPath = 'inset(50%)';
  // المشهد يُكشف بعد أن يُرسم (لا تظهر شاشة سوداء من خلال النافذة)
  for (let n = 0; n < 40 && view.querySelector('.stage__cut.is-on'); n++) await wait(20);
  const dur = lantern ? 820 : opts.img ? 640 : 480, ease = lantern ? 'cubic-bezier(.5,0,.2,1)' : 'cubic-bezier(.2,.85,.25,1)';
  let from, to;
  if (lantern) {
    const cx = b.left + b.width / 2 - t.left, cy = b.top + b.height / 2 - t.top;
    const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 30;
    from = `circle(0px at ${cx}px ${cy}px)`; to = `circle(${R}px at ${cx}px ${cy}px)`;
    ring(b.left + b.width / 2, b.top + b.height / 2, R, dur, ease);
  } else {
    const ins = (top, right, bottom, left, rad) => `inset(${top}px ${right}px ${bottom}px ${left}px round ${rad}px)`;
    from = ins(b.top - t.top, t.right - b.right, t.bottom - b.bottom, b.left - t.left, r); to = ins(0, 0, 0, 0, 0);
  }
  view.classList.remove('is-warping');
  const anim = target.animate([{ clipPath: from }, { clipPath: to }], { duration: dur, easing: ease });
  // الصفحات الشفافة: الصورة القديمة تذوب حتى لا تتراكب مع الجديدة
  if (target === view) ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur * 0.7, easing: 'ease-out', fill: 'forwards' });
  if (cover) cover.animate([
    { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`, opacity: 1 },
    { left: '0px', top: `${(H - W * b.height / b.width) / 2}px`, width: `${W}px`, height: `${W * b.height / b.width}px`, opacity: 0 }
  ], { duration: dur * 0.8, easing: ease, fill: 'forwards' });
  await anim.finished.catch(() => {});
  target.style.clipPath = '';
  ghost.remove(); cover?.remove();
}

/** سِراج يطير من أعلى الشاشة إلى الغلاف ويتوهّج فوقه. */
async function lanternFly(b) {
  const W = innerWidth, cx = b.left + b.width / 2, cy = b.top + b.height / 2;
  const lamp = document.createElement('div');
  lamp.className = 'warp-lamp'; lamp.innerHTML = SIRAJ_SVG;
  document.body.append(lamp);
  sfx.wind?.();
  const sx = W / 2, sy = 40, mx = (sx + cx) / 2 + (cx < sx ? 60 : -60), my = Math.min(sy, cy) + Math.abs(cy - sy) * 0.3;
  await lamp.animate([
    { transform: `translate(${sx}px,${sy}px) translate(-50%,-50%) scale(.5) rotate(12deg)`, opacity: 0 },
    { transform: `translate(${mx}px,${my}px) translate(-50%,-50%) scale(1) rotate(-8deg)`, opacity: 1, offset: .55 },
    { transform: `translate(${cx}px,${cy}px) translate(-50%,-50%) scale(1.1) rotate(0deg)`, opacity: 1 }
  ], { duration: 900, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' }).finished;
  lamp.classList.add('is-bright');
  sfx.glow?.();
  sparkle(lamp, { count: 26, power: 6 });
  await wait(280);
  sfx.door?.();
  lamp.animate([{ opacity: 1 }, { opacity: 0, scale: 2.2 }], { duration: 600, delay: 150, fill: 'forwards' }).onfinish = () => lamp.remove();
}

/** حلقة نور تتسع مع كشف الصفحة. */
function ring(x, y, R, dur, ease) {
  const el = document.createElement('div');
  el.className = 'warp-ring'; el.style.left = `${x}px`; el.style.top = `${y}px`;
  document.body.append(el);
  el.animate([{ width: '24px', height: '24px', opacity: 1 }, { width: `${R * 2}px`, height: `${R * 2}px`, opacity: 0 }], { duration: dur, easing: ease, fill: 'forwards' }).onfinish = () => el.remove();
}

async function start() {
  document.documentElement.dataset.time = dayPart();
  touchDay();
  initSky(document.getElementById('sky'));
  initFx(document.getElementById('fx'));
  initAlive();

  const [ui, lines] = await Promise.all([content('ui'), content('siraj')]);
  ctx = { ui, lines, go, refreshChip, install };

  document.getElementById('brandName').textContent = ui.brand.name;
  document.querySelector('.brand').setAttribute('aria-label', ui.common.home);
  nameChip.setAttribute('aria-label', ui.kids.chip);
  refreshChip(); refreshSound();

  soundBtn.addEventListener('click', () => { setSound(!store.state.sound); refreshSound(); });
  nameChip.addEventListener('click', () => go('#/kids', nameChip));
  document.addEventListener('siraj:kid', refreshChip);
  // نقرة خفيفة على كل زر ورابط عام
  document.addEventListener('click', e => { if (e.target.closest('.brand, .chip')) sfx.tap(); });

  window.addEventListener('hashchange', queueRender);
  await queueRender();
  document.body.classList.add('is-ready');
  pickKid(ui); // «من أنت؟» إذا كان في الجهاز أكثر من طفل
  // بعد ظهور الصفحة: تجهيز بقية الأقسام في الخلفية فيكون فتحها فوريًّا
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1500));
  idle(() => Object.values(routes).forEach(r => r().catch(() => {})));
  if (location.hostname.endsWith('.github.io') || location.hostname === 'localhost') { offline(); freshen(); }
}

/** عامل الخدمة (sw.js): يفتح الموقع بلا إنترنت بعد أول زيارة، والشبكة أولًا فلا تبقى نسخة قديمة. */
async function offline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('sw.js');
    const { active } = await navigator.serviceWorker.ready;
    // ما حُمِّل قبل أن يعمل العامل يُرسل إليه ليحفظه (أول زيارة)
    await wait(4000);
    active.postMessage({ keep: [location.href.split('#')[0], ...performance.getEntriesByType('resource').map(r => r.name)] });
  } catch { /* المتصفح لا يسمح: الموقع يعمل عاديًّا */ }
}

/** التطبيق المفتوح في الخلفية: إذا عاد إليه الطفل وقد نُشر تعديل، يُعاد تحميل الرئيسية وحدها (لا يقطع حكاية ولا لعبة). */
async function freshen() {
  const stamp = () => fetch('index.html', { method: 'HEAD', cache: 'no-store' }).then(r => r.ok && r.headers.get('last-modified')).catch(() => null);
  const first = await stamp();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !first) return;
    const now = await stamp();
    if (now && now !== first && document.body.dataset.route === 'home') location.reload();
  });
}

start().catch(err => {
  console.error(err);
  document.body.classList.add('is-ready');
});
