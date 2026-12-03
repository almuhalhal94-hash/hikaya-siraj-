// نقطة البداية: الموجّه (hash router)، الانتقالات بين الصفحات، وشريط الأعلى.
import { store, kids, content, dayPart, wait, reducedMotion, touchDay } from './core.js';
import { signSvg } from './kids-art.js';
import { initSky, initFx, setKidStars } from './sky.js';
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
const veil = document.getElementById('veil');
const soundBtn = document.getElementById('soundBtn');
const nameChip = document.getElementById('nameChip');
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
  cleanup = await mount(view, { ...ctx, args });
  view.classList.remove('is-leaving');
}

const queueRender = () => (rendering = rendering.then(render).catch(console.error));

/** انتقال «دخول الباب»: نور يتسع من العنصر ثم تظهر الصفحة الجديدة. */
async function go(hash, origin) {
  if (location.hash === hash || (hash === '#/' && !location.hash)) return;
  if (!origin || reducedMotion()) { location.hash = hash; return; }
  const b = origin.getBoundingClientRect();
  veil.style.setProperty('--x', `${b.left + b.width / 2}px`);
  veil.style.setProperty('--y', `${b.top + b.height / 2}px`);
  veil.className = 'is-on';
  await wait(360);
  location.hash = hash;
  await wait(60);
  await rendering;
  veil.className = 'is-on is-off';
  await wait(320);
  veil.className = '';
}

async function start() {
  document.documentElement.dataset.time = dayPart();
  touchDay();
  initSky(document.getElementById('sky'));
  initFx(document.getElementById('fx'));

  const [ui, lines] = await Promise.all([content('ui'), content('siraj')]);
  ctx = { ui, lines, go, refreshChip };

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
  // بعد ظهور الصفحة: تجهيز بقية الأقسام في الخلفية فيكون فتحها فوريًّا
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1500));
  idle(() => Object.values(routes).forEach(r => r().catch(() => {})));
}

start().catch(err => {
  console.error(err);
  document.body.classList.add('is-ready');
});
